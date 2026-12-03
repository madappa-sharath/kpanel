package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sort"
	"sync"
	"time"

	"github.com/twmb/franz-go/pkg/kadm"
	"github.com/twmb/franz-go/pkg/kerr"
	"github.com/twmb/franz-go/pkg/kgo"
	"github.com/twmb/franz-go/pkg/kmsg"
)

const (
	// Partitions looked up per request, most lagging first.
	maxTimestampLookups    = 64
	timestampLookupWorkers = 8
	// Enough for one typical batch; the broker returns a larger first batch whole.
	timestampFetchBytes = 256 << 10
	timestampCacheSize  = 10_000
)

type offsetRef struct {
	Topic     string `json:"topic"`
	Partition int32  `json:"partition"`
	Offset    int64  `json:"offset"`
}

// recordTimestamp is the timestamp of the first record at or after Offset.
type recordTimestamp struct {
	offsetRef
	// Offset of the record the timestamp belongs to; above the requested
	// offset when records there were compacted away or are control records.
	RecordOffset int64  `json:"record_offset"`
	Timestamp    *int64 `json:"timestamp"` // unix ms; nil when there is no record
	// out_of_range | not_authorized | no_record | error
	Reason string `json:"reason,omitempty"`
	Error  string `json:"error,omitempty"`
}

// timestampCache keeps lookups by exact offset, so a partition whose
// committed offset hasn't moved costs nothing on the next refresh.
type timestampCache struct {
	mu sync.Mutex
	m  map[string]recordTimestamp
}

func newTimestampCache() *timestampCache {
	return &timestampCache{m: map[string]recordTimestamp{}}
}

func tsCacheKey(clusterID string, ref offsetRef) string {
	return fmt.Sprintf("%s\x00%s\x00%d\x00%d", clusterID, ref.Topic, ref.Partition, ref.Offset)
}

func (c *timestampCache) get(k string) (recordTimestamp, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	v, ok := c.m[k]
	return v, ok
}

func (c *timestampCache) put(k string, v recordTimestamp) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if len(c.m) >= timestampCacheSize {
		c.m = map[string]recordTimestamp{}
	}
	c.m[k] = v
}

// GetRecordTimestamps returns the timestamp of the record at each given
// offset: for a group, the oldest message it has not processed. Only the
// first maxTimestampLookups refs are looked up; the client sends the most
// lagging partitions first.
//
// POST /api/connections/:id/groups/:name/lag/timestamps
func (h *Handlers) GetRecordTimestamps(w http.ResponseWriter, r *http.Request) {
	cluster, ok := h.getClusterOrError(w, r)
	if !ok {
		return
	}
	var body struct {
		Partitions []offsetRef `json:"partitions"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	refs := body.Partitions
	if len(refs) > maxTimestampLookups {
		refs = refs[:maxTimestampLookups]
	}
	adm, err := h.pool.get(cluster)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	raw, err := h.pool.getRaw(cluster)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()

	out := make([]recordTimestamp, len(refs))
	var todo []int
	for i, ref := range refs {
		if v, ok := h.tsCache.get(tsCacheKey(cluster.ID, ref)); ok {
			out[i] = v
		} else {
			todo = append(todo, i)
		}
	}
	if len(todo) > 0 {
		topicSet := map[string]struct{}{}
		for _, i := range todo {
			topicSet[refs[i].Topic] = struct{}{}
		}
		topics := make([]string, 0, len(topicSet))
		for t := range topicSet {
			topics = append(topics, t)
		}
		sort.Strings(topics)
		meta, err := adm.ListTopics(ctx, topics...)
		if err != nil {
			writeError(w, http.StatusBadGateway, "metadata: "+err.Error())
			return
		}
		jobs := make(chan int)
		var wg sync.WaitGroup
		for range timestampLookupWorkers {
			wg.Add(1)
			go func() {
				defer wg.Done()
				for i := range jobs {
					out[i] = lookupTimestamp(ctx, raw, meta, refs[i])
					if out[i].Reason != "error" {
						h.tsCache.put(tsCacheKey(cluster.ID, refs[i]), out[i])
					}
				}
			}()
		}
		for _, i := range todo {
			jobs <- i
		}
		close(jobs)
		wg.Wait()
	}
	writeJSON(w, http.StatusOK, out)
}

// lookupTimestamp fetches from the partition leader starting at ref.Offset
// and returns the first data record's timestamp. kgo decodes the batch, so
// compression, LogAppendTime and control records are handled.
func lookupTimestamp(ctx context.Context, raw *kgo.Client, meta kadm.TopicDetails, ref offsetRef) recordTimestamp {
	res := recordTimestamp{offsetRef: ref, RecordOffset: -1}
	fail := func(reason string, err error) recordTimestamp {
		res.Reason = reason
		if err != nil {
			res.Error = err.Error()
		}
		return res
	}
	td, ok := meta[ref.Topic]
	if !ok || td.Err != nil {
		if errors.Is(td.Err, kerr.TopicAuthorizationFailed) {
			return fail("not_authorized", td.Err)
		}
		return fail("error", td.Err)
	}
	pd, ok := td.Partitions[ref.Partition]
	if !ok || pd.Leader < 0 {
		return fail("error", fmt.Errorf("no leader for partition %d", ref.Partition))
	}

	req := kmsg.NewPtrFetchRequest()
	req.ReplicaID = -1
	req.MaxWaitMillis = 0
	req.MinBytes = 1
	req.MaxBytes = timestampFetchBytes
	req.SessionEpoch = -1
	rt := kmsg.NewFetchRequestTopic()
	rt.Topic = ref.Topic
	rt.TopicID = td.ID
	rp := kmsg.NewFetchRequestTopicPartition()
	rp.Partition = ref.Partition
	rp.FetchOffset = ref.Offset
	rp.PartitionMaxBytes = timestampFetchBytes
	rp.CurrentLeaderEpoch = -1
	rp.LogStartOffset = -1
	rt.Partitions = append(rt.Partitions, rp)
	req.Topics = append(req.Topics, rt)

	kr, err := raw.Broker(int(pd.Leader)).Request(ctx, req)
	if err != nil {
		return fail("error", err)
	}
	resp := kr.(*kmsg.FetchResponse)
	if err := kerr.ErrorForCode(resp.ErrorCode); err != nil {
		return fail("error", err)
	}
	for _, t := range resp.Topics {
		for i := range t.Partitions {
			p := &t.Partitions[i]
			if p.Partition != ref.Partition {
				continue
			}
			if err := kerr.ErrorForCode(p.ErrorCode); err != nil {
				switch {
				case errors.Is(err, kerr.OffsetOutOfRange):
					return fail("out_of_range", err)
				case errors.Is(err, kerr.TopicAuthorizationFailed):
					return fail("not_authorized", err)
				}
				return fail("error", err)
			}
			fp, _ := kgo.ProcessFetchPartition(kgo.ProcessFetchPartitionOpts{
				Topic:     ref.Topic,
				Partition: ref.Partition,
				Offset:    ref.Offset,
			}, p, kgo.DefaultDecompressor(), nil)
			if fp.Err != nil {
				return fail("error", fp.Err)
			}
			for _, rec := range fp.Records {
				if rec.Offset < ref.Offset {
					continue
				}
				ts := rec.Timestamp.UnixMilli()
				res.Timestamp = &ts
				res.RecordOffset = rec.Offset
				return res
			}
		}
	}
	return fail("no_record", nil)
}

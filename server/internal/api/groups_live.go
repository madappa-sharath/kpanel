package api

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/twmb/franz-go/pkg/kadm"
	"github.com/twmb/franz-go/pkg/kerr"
)

// livePartition is one partition the group reads: committed offsets or an
// assignment. Committed is -1 and Lag nil when the group has not committed.
type livePartition struct {
	Topic     string `json:"topic"`
	Partition int32  `json:"partition"`
	Committed int64  `json:"committed"`
	Start     int64  `json:"start"`
	End       int64  `json:"end"`
	Lag       *int64 `json:"lag"`
	MemberID  string `json:"member_id,omitempty"`
	ClientID  string `json:"client_id,omitempty"`
}

type liveMember struct {
	ID       string `json:"id"`
	ClientID string `json:"client_id"`
	Host     string `json:"host"`
}

// groupRead is one consistent read of a group's offsets and membership.
type groupRead struct {
	Ts         int64           `json:"ts"` // unix ms, taken before the offsets are read
	State      string          `json:"state"`
	Members    []liveMember    `json:"members"`
	Partitions []livePartition `json:"partitions"`
}

// readGroup reads committed, start and end offsets for every partition the
// group has committed on or is assigned. A partition-level error fails the
// read rather than returning a partial total.
func readGroup(ctx context.Context, adm *kadm.Client, groupID string) (groupRead, error) {
	read := groupRead{Ts: time.Now().UnixMilli(), Members: []liveMember{}, Partitions: []livePartition{}}

	type descResult struct {
		groups kadm.DescribedGroups
		err    error
	}
	descCh := make(chan descResult, 1)
	go func() {
		g, err := adm.DescribeGroups(ctx, groupID)
		descCh <- descResult{g, err}
	}()
	fetched := adm.FetchManyOffsets(ctx, groupID)[groupID]
	desc := <-descCh
	if fetched.Err != nil {
		return groupRead{}, fmt.Errorf("fetch committed offsets: %w", fetched.Err)
	}
	if desc.err != nil {
		return groupRead{}, fmt.Errorf("describe group: %w", desc.err)
	}

	owner := map[topicPartition]liveMember{}
	topics := map[string]struct{}{}
	for topic := range fetched.Fetched {
		topics[topic] = struct{}{}
	}
	if g, ok := desc.groups[groupID]; ok && g.Err == nil {
		read.State = g.State
		for _, m := range g.Members {
			lm := liveMember{ID: m.MemberID, ClientID: m.ClientID, Host: m.ClientHost}
			read.Members = append(read.Members, lm)
			if asgn, ok := m.Assigned.AsConsumer(); ok {
				for _, t := range asgn.Topics {
					topics[t.Topic] = struct{}{}
					for _, p := range t.Partitions {
						owner[topicPartition{t.Topic, p}] = lm
					}
				}
			}
		}
	}
	sort.Slice(read.Members, func(i, j int) bool { return read.Members[i].ClientID < read.Members[j].ClientID })
	if len(topics) == 0 {
		// Listing offsets with no topics lists every topic in the cluster.
		return read, nil
	}
	topicList := make([]string, 0, len(topics))
	for t := range topics {
		topicList = append(topicList, t)
	}

	var starts kadm.ListedOffsets
	var startErr error
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		starts, startErr = adm.ListStartOffsets(ctx, topicList...)
	}()
	ends, endErr := adm.ListEndOffsets(ctx, topicList...)
	wg.Wait()
	if endErr != nil {
		return groupRead{}, fmt.Errorf("list end offsets: %w", endErr)
	}
	if startErr != nil {
		return groupRead{}, fmt.Errorf("list start offsets: %w", startErr)
	}

	var failed int
	for topic, parts := range ends {
		for partID, end := range parts {
			if end.Err != nil {
				if errors.Is(end.Err, kerr.UnknownTopicOrPartition) {
					continue // deleted topic with stale commits
				}
				failed++
				continue
			}
			p := livePartition{Topic: topic, Partition: partID, Committed: -1, End: end.Offset}
			if s, ok := starts[topic][partID]; ok && s.Err == nil {
				p.Start = s.Offset
			}
			if off, ok := fetched.Fetched[topic][partID]; ok {
				if off.Err != nil {
					failed++
					continue
				}
				if off.At >= 0 {
					p.Committed = off.At
					lag := lagFromOff(off.At, end.Offset)
					p.Lag = &lag
				}
			}
			if m, ok := owner[topicPartition{topic, partID}]; ok {
				p.MemberID, p.ClientID = m.ID, m.ClientID
			} else if p.Committed < 0 {
				// Neither committed nor assigned: a topic another partition pulled in.
				continue
			}
			read.Partitions = append(read.Partitions, p)
		}
	}
	if failed > 0 {
		return groupRead{}, fmt.Errorf("offsets unavailable for %d partition(s)", failed)
	}
	sort.Slice(read.Partitions, func(i, j int) bool {
		a, b := read.Partitions[i], read.Partitions[j]
		if a.Topic != b.Topic {
			return a.Topic < b.Topic
		}
		return a.Partition < b.Partition
	})
	return read, nil
}

// GetGroupLag returns one read of the group's offsets. It keeps no state:
// the client compares successive reads to measure rates.
//
// GET /api/connections/:id/groups/:name/lag
func (h *Handlers) GetGroupLag(w http.ResponseWriter, r *http.Request) {
	cluster, ok := h.getClusterOrError(w, r)
	if !ok {
		return
	}
	adm, err := h.pool.get(cluster)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	read, err := readGroup(ctx, adm, chi.URLParam(r, "name"))
	if err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, read)
}

// incomingWindows are the look-back windows Kafka's time index answers for.
var incomingWindows = []time.Duration{time.Minute, 15 * time.Minute, time.Hour}

type incomingWindow struct {
	WindowMs int64 `json:"window_ms"`
	Messages int64 `json:"messages"`
	// AtLeast: retention deleted records that may have been produced inside
	// the window, so the count is a lower bound.
	AtLeast bool `json:"at_least"`
}

type topicContext struct {
	Topic         string           `json:"topic"`
	Compacted     bool             `json:"compacted"`
	TimestampType string           `json:"timestamp_type"` // CreateTime | LogAppendTime
	Incoming      []incomingWindow `json:"incoming"`
	Error         string           `json:"error,omitempty"`
}

// countSince counts records produced at or after a time, from the offset of
// the first record at or after it. after is the end offset when none is.
func countSince(after, start, end int64) (int64, bool) {
	if after < 0 || after > end {
		after = end
	}
	return end - after, after == start && start > 0 && end > start
}

// GetTopicsContext returns what Kafka records about each topic without any
// sampling: messages produced over the last minute, 15 minutes and hour
// (from the time index), the cleanup policy and the timestamp type.
//
// GET /api/connections/:id/groups/:name/lag/context?topic=a&topic=b
func (h *Handlers) GetTopicsContext(w http.ResponseWriter, r *http.Request) {
	cluster, ok := h.getClusterOrError(w, r)
	if !ok {
		return
	}
	topics := r.URL.Query()["topic"]
	if len(topics) == 0 {
		writeJSON(w, http.StatusOK, []topicContext{})
		return
	}
	adm, err := h.pool.get(cluster)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	defer cancel()

	now := time.Now()
	starts, err := adm.ListStartOffsets(ctx, topics...)
	if err != nil {
		writeError(w, http.StatusBadGateway, "list start offsets: "+err.Error())
		return
	}
	ends, err := adm.ListEndOffsets(ctx, topics...)
	if err != nil {
		writeError(w, http.StatusBadGateway, "list end offsets: "+err.Error())
		return
	}
	afters := make([]kadm.ListedOffsets, len(incomingWindows))
	errs := make([]error, len(incomingWindows))
	var wg sync.WaitGroup
	for i, win := range incomingWindows {
		wg.Add(1)
		go func(i int, ms int64) {
			defer wg.Done()
			afters[i], errs[i] = adm.ListOffsetsAfterMilli(ctx, ms, topics...)
		}(i, now.Add(-win).UnixMilli())
	}
	configs, cfgErr := adm.DescribeTopicConfigs(ctx, topics...)
	wg.Wait()
	for _, e := range errs {
		if e != nil {
			writeError(w, http.StatusBadGateway, "list offsets by time: "+e.Error())
			return
		}
	}

	byTopic := map[string]kadm.ResourceConfig{}
	if cfgErr == nil {
		for _, rc := range configs {
			byTopic[rc.Name] = rc
		}
	}

	out := make([]topicContext, 0, len(topics))
	for _, topic := range topics {
		tc := topicContext{Topic: topic, TimestampType: "CreateTime", Incoming: []incomingWindow{}}
		if rc, ok := byTopic[topic]; ok && rc.Err == nil {
			for _, c := range rc.Configs {
				switch c.Key {
				case "cleanup.policy":
					tc.Compacted = strings.Contains(c.MaybeValue(), "compact")
				case "message.timestamp.type":
					if v := c.MaybeValue(); v != "" {
						tc.TimestampType = v
					}
				}
			}
		}
		for i, win := range incomingWindows {
			iw := incomingWindow{WindowMs: win.Milliseconds()}
			for partID, end := range ends[topic] {
				if end.Err != nil {
					tc.Error = end.Err.Error()
					continue
				}
				after, ok := afters[i][topic][partID]
				if !ok || after.Err != nil {
					continue
				}
				n, atLeast := countSince(after.Offset, starts[topic][partID].Offset, end.Offset)
				iw.Messages += n
				iw.AtLeast = iw.AtLeast || atLeast
			}
			tc.Incoming = append(tc.Incoming, iw)
		}
		out = append(out, tc)
	}
	writeJSON(w, http.StatusOK, out)
}

package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sort"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/kpanel/kpanel/internal/config"
)

const (
	lagSampleInterval   = 5 * time.Second
	lagRateMaxGap       = 4 * lagSampleInterval
	maxTrackingDuration = 4 * time.Hour
)

// LagSnapshot is a point-in-time lag measurement for a consumer group.
// Rates are msgs/s since the previous snapshot; nil when not comparable.
type LagSnapshot struct {
	Ts          int64            `json:"ts"` // unix milliseconds
	TotalLag    int64            `json:"total_lag"`
	ByTopic     map[string]int64 `json:"by_topic"`
	ProduceRate *float64         `json:"produce_rate"`
	ConsumeRate *float64         `json:"consume_rate"`
	// Partitions whose committed offset moved since the previous snapshot.
	Commits *int `json:"commits"`
	// The same rates per topic, so one stuck topic can't hide behind a busy one.
	TopicRates map[string]TopicRate `json:"topic_rates,omitempty"`
}

type TopicRate struct {
	ProduceRate float64 `json:"produce_rate"`
	ConsumeRate float64 `json:"consume_rate"`
	Commits     int     `json:"commits"`
}

// lagEvent marks something that changed the group while it was tracked.
type lagEvent struct {
	Ts     int64  `json:"ts"`
	Kind   string `json:"kind"` // members | state | reset
	Detail string `json:"detail"`
}

type trackingView struct {
	ConnectionID string        `json:"connection_id"`
	GroupID      string        `json:"group_id"`
	IntervalMs   int64         `json:"interval_ms"`
	StartedAt    int64         `json:"started_at"`
	EndsAt       int64         `json:"ends_at"`
	StoppedAt    *int64        `json:"stopped_at"` // nil while sampling
	LastError    string        `json:"last_error,omitempty"`
	Snapshots    []LagSnapshot `json:"snapshots"`
	Events       []lagEvent    `json:"events"`
}

// trackingSummary describes a tracked group without its samples, for listing.
type trackingSummary struct {
	ConnectionID string `json:"connection_id"`
	GroupID      string `json:"group_id"`
	StartedAt    int64  `json:"started_at"`
	EndsAt       int64  `json:"ends_at"`
	StoppedAt    *int64 `json:"stopped_at"`
	Samples      int    `json:"samples"`
}

type topicPartition struct {
	topic     string
	partition int32
}

// committed is negative when the group has no commit yet.
type partitionOffsets struct {
	committed int64
	end       int64
}

type offsetDelta struct {
	produce, consume *float64
	commits          *int
	byTopic          map[string]TopicRate
}

// offsetRates counts production on every partition, since all of it adds to
// lag, and consumption only where both samples have a commit to compare.
func offsetRates(prev, cur map[topicPartition]partitionOffsets, dtMs int64) offsetDelta {
	if dtMs <= 0 {
		return offsetDelta{}
	}
	type counts struct {
		produced, consumed int64
		commits            int
	}
	topics := map[string]*counts{}
	for tp, c := range cur {
		p, ok := prev[tp]
		if !ok {
			continue
		}
		t := topics[tp.topic]
		if t == nil {
			t = &counts{}
			topics[tp.topic] = t
		}
		if dEnd := c.end - p.end; dEnd > 0 {
			t.produced += dEnd
		}
		if p.committed < 0 || c.committed < 0 {
			continue
		}
		if dCommit := c.committed - p.committed; dCommit > 0 {
			t.consumed += dCommit
			t.commits++
		}
	}
	if len(topics) == 0 {
		return offsetDelta{}
	}
	secs := float64(dtMs) / 1000
	var total counts
	byTopic := make(map[string]TopicRate, len(topics))
	for topic, t := range topics {
		total.produced += t.produced
		total.consumed += t.consumed
		total.commits += t.commits
		byTopic[topic] = TopicRate{float64(t.produced) / secs, float64(t.consumed) / secs, t.commits}
	}
	pr, cr := float64(total.produced)/secs, float64(total.consumed)/secs
	return offsetDelta{produce: &pr, consume: &cr, commits: &total.commits, byTopic: byTopic}
}

// snapshotFromRead turns a group read into a lag snapshot and the offsets
// the next snapshot's rates are measured against.
func snapshotFromRead(read groupRead) (LagSnapshot, map[topicPartition]partitionOffsets) {
	snap := LagSnapshot{Ts: read.Ts, ByTopic: map[string]int64{}}
	offsets := make(map[topicPartition]partitionOffsets, len(read.Partitions))
	for _, p := range read.Partitions {
		if p.Lag != nil {
			snap.TotalLag += *p.Lag
			snap.ByTopic[p.Topic] += *p.Lag
		}
		offsets[topicPartition{p.Topic, p.Partition}] = partitionOffsets{committed: p.Committed, end: p.End}
	}
	return snap, offsets
}

// tracking is the sampled history of one consumer group, kept from when
// the user starts it until it ends or is stopped.
type tracking struct {
	mu          sync.Mutex
	connID      string
	groupID     string
	startedAt   int64
	endsAt      int64
	stoppedAt   *int64
	snapshots   []LagSnapshot
	events      []lagEvent
	lastOffsets map[topicPartition]partitionOffsets
	lastMembers map[string]string // member ID → client ID
	lastState   string
	resetAt     int64  // unix ms of the last offset reset made through kpanel
	clusterFP   string // connection config the history was sampled with
	lastErr     string
	stop        chan struct{}
	stopOnce    sync.Once
}

func newTracking(connID, groupID string, now time.Time, d time.Duration) *tracking {
	return &tracking{
		connID:    connID,
		groupID:   groupID,
		startedAt: now.UnixMilli(),
		endsAt:    now.Add(d).UnixMilli(),
		stop:      make(chan struct{}),
	}
}

// record stores snap, filling its rates from the previous snapshot. A sample
// taken before the last reset is dropped.
func (s *tracking) record(snap LagSnapshot, offsets map[topicPartition]partitionOffsets) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastErr = ""
	if snap.Ts < s.resetAt {
		return
	}
	if n := len(s.snapshots); n > 0 {
		dt := snap.Ts - s.snapshots[n-1].Ts
		if dt <= 0 {
			return
		}
		if s.lastOffsets != nil && dt <= lagRateMaxGap.Milliseconds() {
			d := offsetRates(s.lastOffsets, offsets, dt)
			snap.ProduceRate, snap.ConsumeRate, snap.Commits, snap.TopicRates = d.produce, d.consume, d.commits, d.byTopic
		}
	}
	s.lastOffsets = offsets
	s.snapshots = append(s.snapshots, snap)
}

// observe records membership and state changes as events. The first call
// sets the baseline.
func (s *tracking) observe(ts int64, state string, members []liveMember) {
	s.mu.Lock()
	defer s.mu.Unlock()
	cur := make(map[string]string, len(members))
	for _, m := range members {
		cur[m.ID] = m.ClientID
	}
	if s.lastMembers != nil {
		var joined, left []string
		for id, client := range cur {
			if _, ok := s.lastMembers[id]; !ok {
				joined = append(joined, client)
			}
		}
		for id, client := range s.lastMembers {
			if _, ok := cur[id]; !ok {
				left = append(left, client)
			}
		}
		sort.Strings(joined)
		sort.Strings(left)
		if len(joined) > 0 || len(left) > 0 {
			s.events = append(s.events, lagEvent{Ts: ts, Kind: "members", Detail: memberChange(joined, left)})
		}
		if state != s.lastState {
			s.events = append(s.events, lagEvent{Ts: ts, Kind: "state", Detail: s.lastState + " → " + state})
		}
	}
	s.lastMembers = cur
	s.lastState = state
}

func memberChange(joined, left []string) string {
	switch {
	case len(joined) > 0 && len(left) > 0:
		return fmt.Sprintf("+%d / −%d members", len(joined), len(left))
	case len(joined) == 1:
		return "joined: " + joined[0]
	case len(joined) > 1:
		return fmt.Sprintf("%d members joined", len(joined))
	case len(left) == 1:
		return "left: " + left[0]
	default:
		return fmt.Sprintf("%d members left", len(left))
	}
}

func (s *tracking) recordError(err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastErr = err.Error()
}

// resetBaseline stops a reset's offset jump from showing up as consumption.
func (s *tracking) resetBaseline(now int64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastOffsets = nil
	s.resetAt = now
	s.events = append(s.events, lagEvent{Ts: now, Kind: "reset", Detail: "offsets reset in kpanel"})
}

// useCluster drops the history when the connection now points somewhere
// else, so offsets from two clusters are never compared.
func (s *tracking) useCluster(fp string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.clusterFP != fp {
		if s.clusterFP != "" {
			s.snapshots, s.events = nil, nil
		}
		s.clusterFP = fp
		s.lastOffsets = nil
		s.lastMembers = nil
	}
}

func (s *tracking) extend(endsAt int64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.endsAt = endsAt
}

// finish marks tracking stopped and ends its sampler.
func (s *tracking) finish(now time.Time) {
	s.stopOnce.Do(func() {
		s.mu.Lock()
		ts := now.UnixMilli()
		if ts > s.endsAt {
			ts = s.endsAt
		}
		s.stoppedAt = &ts
		s.mu.Unlock()
		close(s.stop)
	})
}

func (s *tracking) active() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.stoppedAt == nil
}

func (s *tracking) due(now time.Time) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return now.UnixMilli() >= s.endsAt
}

func (s *tracking) view() trackingView {
	s.mu.Lock()
	defer s.mu.Unlock()
	return trackingView{
		ConnectionID: s.connID,
		GroupID:      s.groupID,
		IntervalMs:   lagSampleInterval.Milliseconds(),
		StartedAt:    s.startedAt,
		EndsAt:       s.endsAt,
		StoppedAt:    s.stoppedAt,
		LastError:    s.lastErr,
		Snapshots:    append([]LagSnapshot{}, s.snapshots...),
		Events:       append([]lagEvent{}, s.events...),
	}
}

func (s *tracking) summary() trackingSummary {
	s.mu.Lock()
	defer s.mu.Unlock()
	return trackingSummary{
		ConnectionID: s.connID,
		GroupID:      s.groupID,
		StartedAt:    s.startedAt,
		EndsAt:       s.endsAt,
		StoppedAt:    s.stoppedAt,
		Samples:      len(s.snapshots),
	}
}

// LagStore holds tracked groups, active and finished, per connection and group.
// Finished tracking stays viewable until discarded or kpanel stops.
type LagStore struct {
	mu   sync.Mutex
	recs map[string]*tracking // "connectionID/groupID"
}

func NewLagStore() *LagStore {
	return &LagStore{recs: make(map[string]*tracking)}
}

func lagKey(connectionID, groupID string) string {
	return connectionID + "/" + groupID
}

func (ls *LagStore) get(connectionID, groupID string) *tracking {
	ls.mu.Lock()
	defer ls.mu.Unlock()
	return ls.recs[lagKey(connectionID, groupID)]
}

// start begins tracking the group, or extends the active tracking. It
// returns the tracking and whether a sampler needs starting.
func (ls *LagStore) start(connectionID, groupID string, now time.Time, d time.Duration) (*tracking, bool) {
	ls.mu.Lock()
	defer ls.mu.Unlock()
	k := lagKey(connectionID, groupID)
	if r, ok := ls.recs[k]; ok && r.active() {
		r.extend(now.Add(d).UnixMilli())
		return r, false
	}
	r := newTracking(connectionID, groupID, now, d)
	ls.recs[k] = r
	return r, true
}

// discard stops tracking the group and removes its samples.
func (ls *LagStore) discard(connectionID, groupID string, now time.Time) {
	ls.mu.Lock()
	r := ls.recs[lagKey(connectionID, groupID)]
	delete(ls.recs, lagKey(connectionID, groupID))
	ls.mu.Unlock()
	if r != nil {
		r.finish(now)
	}
}

// discardConnection stops tracking every group of a deleted connection.
func (ls *LagStore) discardConnection(connectionID string, now time.Time) {
	ls.mu.Lock()
	var gone []*tracking
	for k, r := range ls.recs {
		if r.connID == connectionID {
			gone = append(gone, r)
			delete(ls.recs, k)
		}
	}
	ls.mu.Unlock()
	for _, r := range gone {
		r.finish(now)
	}
}

func (ls *LagStore) list() []trackingSummary {
	ls.mu.Lock()
	recs := make([]*tracking, 0, len(ls.recs))
	for _, r := range ls.recs {
		recs = append(recs, r)
	}
	ls.mu.Unlock()
	out := make([]trackingSummary, 0, len(recs))
	for _, r := range recs {
		out = append(out, r.summary())
	}
	sort.Slice(out, func(i, j int) bool { return out[i].StartedAt > out[j].StartedAt })
	return out
}

func (ls *LagStore) resetBaseline(connectionID, groupID string) {
	if r := ls.get(connectionID, groupID); r != nil && r.active() {
		r.resetBaseline(time.Now().UnixMilli())
	}
}

// runTracking samples the group every lagSampleInterval until the
// tracking ends, is stopped, or its connection is deleted.
func (h *Handlers) runTracking(r *tracking) {
	ticker := time.NewTicker(lagSampleInterval)
	defer ticker.Stop()
	for {
		if r.due(time.Now()) {
			r.finish(time.Now())
			return
		}
		cluster, ok := h.store.Get(r.connID)
		if !ok {
			h.lagStore.discard(r.connID, r.groupID, time.Now())
			return
		}
		h.sampleTracking(r, cluster)
		select {
		case <-r.stop:
			return
		case <-ticker.C:
		}
	}
}

func (h *Handlers) sampleTracking(r *tracking, cluster *config.Cluster) {
	r.useCluster(clusterFingerprint(cluster))
	adm, err := h.pool.get(cluster)
	if err != nil {
		r.recordError(err)
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*lagSampleInterval)
	defer cancel()
	read, err := readGroup(ctx, adm, r.groupID)
	if err != nil {
		r.recordError(err)
		return
	}
	snap, offsets := snapshotFromRead(read)
	r.observe(read.Ts, read.State, read.Members)
	r.record(snap, offsets)
}

// GetTracking returns the group's tracked samples, or null when it isn't tracked.
//
// GET /api/connections/:id/groups/:name/tracking
func (h *Handlers) GetTracking(w http.ResponseWriter, r *http.Request) {
	cluster, ok := h.getClusterOrError(w, r)
	if !ok {
		return
	}
	rec := h.lagStore.get(cluster.ID, chi.URLParam(r, "name"))
	if rec == nil {
		writeJSON(w, http.StatusOK, nil)
		return
	}
	writeJSON(w, http.StatusOK, rec.view())
}

// StartTracking starts sampling the group in the background for
// duration_ms, or extends active tracking to end that long from now.
// Finished tracking is replaced.
//
// POST /api/connections/:id/groups/:name/tracking
func (h *Handlers) StartTracking(w http.ResponseWriter, r *http.Request) {
	cluster, ok := h.getClusterOrError(w, r)
	if !ok {
		return
	}
	var body struct {
		DurationMs int64 `json:"duration_ms"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	d := time.Duration(body.DurationMs) * time.Millisecond
	if d < time.Minute || d > maxTrackingDuration {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("duration must be between 1m and %s", maxTrackingDuration))
		return
	}
	rec, created := h.lagStore.start(cluster.ID, chi.URLParam(r, "name"), time.Now(), d)
	if created {
		go h.runTracking(rec)
	}
	writeJSON(w, http.StatusOK, rec.view())
}

// StopTracking stops sampling and keeps the samples taken so far.
//
// POST /api/connections/:id/groups/:name/tracking/stop
func (h *Handlers) StopTracking(w http.ResponseWriter, r *http.Request) {
	cluster, ok := h.getClusterOrError(w, r)
	if !ok {
		return
	}
	rec := h.lagStore.get(cluster.ID, chi.URLParam(r, "name"))
	if rec == nil {
		writeError(w, http.StatusNotFound, "this group is not tracked")
		return
	}
	rec.finish(time.Now())
	writeJSON(w, http.StatusOK, rec.view())
}

// DiscardTracking stops tracking the group and deletes its samples.
//
// DELETE /api/connections/:id/groups/:name/tracking
func (h *Handlers) DiscardTracking(w http.ResponseWriter, r *http.Request) {
	cluster, ok := h.getClusterOrError(w, r)
	if !ok {
		return
	}
	h.lagStore.discard(cluster.ID, chi.URLParam(r, "name"), time.Now())
	w.WriteHeader(http.StatusNoContent)
}

// ListTracked lists tracked groups across connections, newest first.
//
// GET /api/tracking
func (h *Handlers) ListTracked(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, h.lagStore.list())
}

package api

import (
	"testing"
	"time"
)

type offs = map[topicPartition]partitionOffsets

func TestOffsetRates(t *testing.T) {
	tp0 := topicPartition{"orders", 0}
	tp1 := topicPartition{"orders", 1}
	tests := []struct {
		name        string
		prev, cur   offs
		dtMs        int64
		wantProduce *float64
		wantConsume *float64
		wantCommits int
	}{
		{
			name:        "sums growth across partitions",
			prev:        offs{tp0: {committed: 100, end: 200}, tp1: {committed: 0, end: 50}},
			cur:         offs{tp0: {committed: 130, end: 300}, tp1: {committed: 20, end: 70}},
			dtMs:        10_000,
			wantProduce: ptr(12.0), // (100 + 20) / 10s
			wantConsume: ptr(5.0),  // (30 + 20) / 10s
			wantCommits: 2,
		},
		{
			name:        "skips partitions missing from either set",
			prev:        offs{tp0: {committed: 0, end: 0}},
			cur:         offs{tp0: {committed: 10, end: 10}, tp1: {committed: 900, end: 900}},
			dtMs:        1_000,
			wantProduce: ptr(10.0),
			wantConsume: ptr(10.0),
			wantCommits: 1,
		},
		{
			name:        "consumption skips first commit and backwards reset",
			prev:        offs{tp0: {committed: -1, end: 100}, tp1: {committed: 500, end: 600}},
			cur:         offs{tp0: {committed: 80, end: 110}, tp1: {committed: 0, end: 610}},
			dtMs:        1_000,
			wantProduce: ptr(20.0),
			wantConsume: ptr(0.0),
			wantCommits: 0,
		},
		{
			name:        "counts only partitions that committed",
			prev:        offs{tp0: {committed: 0, end: 0}, tp1: {committed: 5, end: 5}},
			cur:         offs{tp0: {committed: 10, end: 10}, tp1: {committed: 5, end: 9}},
			dtMs:        1_000,
			wantProduce: ptr(14.0),
			wantConsume: ptr(10.0),
			wantCommits: 1,
		},
		{
			name: "nothing to compare",
			prev: nil,
			cur:  offs{tp0: {committed: 1, end: 1}},
			dtMs: 1_000,
		},
		{
			name: "zero interval",
			prev: offs{tp0: {committed: 1, end: 1}},
			cur:  offs{tp0: {committed: 2, end: 2}},
			dtMs: 0,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			d := offsetRates(tt.prev, tt.cur, tt.dtMs)
			assertRate(t, "produce", d.produce, tt.wantProduce)
			assertRate(t, "consume", d.consume, tt.wantConsume)
			if tt.wantProduce != nil && (d.commits == nil || *d.commits != tt.wantCommits) {
				t.Errorf("commits: got %v, want %d", d.commits, tt.wantCommits)
			}
		})
	}
}

func TestOffsetRates_SplitsByTopic(t *testing.T) {
	a, b := topicPartition{"orders", 0}, topicPartition{"payments", 0}
	d := offsetRates(
		offs{a: {committed: 0, end: 0}, b: {committed: 10, end: 10}},
		offs{a: {committed: 50, end: 100}, b: {committed: 10, end: 30}},
		10_000,
	)
	want := map[string]TopicRate{
		"orders":   {ProduceRate: 10, ConsumeRate: 5, Commits: 1},
		"payments": {ProduceRate: 2, ConsumeRate: 0, Commits: 0},
	}
	if len(d.byTopic) != len(want) {
		t.Fatalf("byTopic: got %+v, want %+v", d.byTopic, want)
	}
	for topic, w := range want {
		if d.byTopic[topic] != w {
			t.Errorf("%s: got %+v, want %+v", topic, d.byTopic[topic], w)
		}
	}
	assertRate(t, "produce", d.produce, ptr(12.0))
	assertRate(t, "consume", d.consume, ptr(5.0))
}

func TestTracking_FillsRatesFromPreviousSnapshot(t *testing.T) {
	tp := topicPartition{"orders", 0}
	s := newTracking("c", "g", time.UnixMilli(0), time.Hour)

	s.record(LagSnapshot{Ts: 0}, offs{tp: {committed: 0, end: 0}})
	s.record(LagSnapshot{Ts: 5_000}, offs{tp: {committed: 25, end: 100}})

	h := s.view().Snapshots
	if h[0].ProduceRate != nil || h[0].ConsumeRate != nil {
		t.Fatalf("first snapshot must have no rates, got %+v", h[0])
	}
	assertRate(t, "produce", h[1].ProduceRate, ptr(20.0))
	assertRate(t, "consume", h[1].ConsumeRate, ptr(5.0))
}

func TestTracking_UseClusterDropsHistoryOnChange(t *testing.T) {
	tp := topicPartition{"orders", 0}
	s := newTracking("c", "g", time.UnixMilli(0), time.Hour)
	s.useCluster("a")
	s.record(LagSnapshot{Ts: 0}, offs{tp: {committed: 0, end: 0}})
	s.useCluster("a")
	if n := len(s.view().Snapshots); n != 1 {
		t.Fatalf("same cluster cleared history: %d", n)
	}
	s.useCluster("b")
	s.record(LagSnapshot{Ts: 5_000}, offs{tp: {committed: 1_000_000, end: 1_000_000}})
	h := s.view().Snapshots
	if len(h) != 1 || h[0].ConsumeRate != nil {
		t.Fatalf("history after repoint: %+v, want one snapshot with no rates", h)
	}
}

func TestTracking_ResetBaselineHidesResetAsConsumption(t *testing.T) {
	tp := topicPartition{"orders", 0}
	s := newTracking("c", "g", time.UnixMilli(0), time.Hour)
	s.record(LagSnapshot{Ts: 0}, offs{tp: {committed: 0, end: 1_000_000}})

	s.resetBaseline(7_000)

	// Sample started before the reset: dropped.
	s.record(LagSnapshot{Ts: 6_000}, offs{tp: {committed: 0, end: 1_000_000}})
	if n := len(s.view().Snapshots); n != 1 {
		t.Fatalf("pre-reset sample stored: history length %d, want 1", n)
	}
	s.record(LagSnapshot{Ts: 10_000}, offs{tp: {committed: 1_000_000, end: 1_000_000}})
	s.record(LagSnapshot{Ts: 15_000}, offs{tp: {committed: 1_000_050, end: 1_000_100}})
	h := s.view().Snapshots
	if h[1].ProduceRate != nil || h[1].ConsumeRate != nil {
		t.Fatalf("rates after reset: got %v/%v, want nil", h[1].ProduceRate, h[1].ConsumeRate)
	}
	assertRate(t, "consume", h[2].ConsumeRate, ptr(10.0))
	assertRate(t, "produce", h[2].ProduceRate, ptr(20.0))
}

func TestTracking_NoRatesAcrossLongGap(t *testing.T) {
	tp := topicPartition{"orders", 0}
	s := newTracking("c", "g", time.UnixMilli(0), time.Hour)
	s.record(LagSnapshot{Ts: 0}, offs{tp: {committed: 0, end: 0}})
	gap := lagRateMaxGap.Milliseconds() + 1
	s.record(LagSnapshot{Ts: gap}, offs{tp: {committed: 500, end: 900}})
	s.record(LagSnapshot{Ts: gap + 5_000}, offs{tp: {committed: 600, end: 1_000}})
	h := s.view().Snapshots
	if h[1].ProduceRate != nil || h[1].ConsumeRate != nil {
		t.Fatalf("rates across long gap: got %v/%v, want nil", h[1].ProduceRate, h[1].ConsumeRate)
	}
	assertRate(t, "produce", h[2].ProduceRate, ptr(20.0))
}

func TestLagStore_StartExtendsActiveTracking(t *testing.T) {
	ls := NewLagStore()
	a, created := ls.start("c", "g", time.UnixMilli(0), time.Minute)
	if !created {
		t.Fatal("first start should create")
	}
	b, created := ls.start("c", "g", time.UnixMilli(30_000), time.Minute)
	if created || a != b {
		t.Fatal("start while active should extend the same tracking")
	}
	if got := a.view().EndsAt; got != 90_000 {
		t.Fatalf("ends at: got %d, want 90000", got)
	}
	a.finish(time.UnixMilli(40_000))
	if v := a.view(); v.StoppedAt == nil || *v.StoppedAt != 40_000 {
		t.Fatalf("stopped at: got %v, want 40000", v.StoppedAt)
	}
	c, created := ls.start("c", "g", time.UnixMilli(50_000), time.Minute)
	if !created || c == a {
		t.Fatal("start after stop should replace the tracking")
	}
	ls.discardConnection("c", time.UnixMilli(60_000))
	if ls.get("c", "g") != nil || c.active() {
		t.Fatal("discarding the connection should stop and remove its tracked")
	}
}

func TestTracking_FinishIsCappedAtEnd(t *testing.T) {
	r := newTracking("c", "g", time.UnixMilli(0), time.Minute)
	r.finish(time.UnixMilli(5 * 60_000))
	r.finish(time.UnixMilli(9 * 60_000)) // second call is a no-op
	if v := r.view(); *v.StoppedAt != 60_000 {
		t.Fatalf("stopped at: got %d, want 60000", *v.StoppedAt)
	}
}

func TestTracking_ObserveEmitsMemberAndStateEvents(t *testing.T) {
	r := newTracking("c", "g", time.UnixMilli(0), time.Hour)
	a := liveMember{ID: "m-a", ClientID: "svc-0"}
	b := liveMember{ID: "m-b", ClientID: "svc-1"}
	r.observe(0, "Stable", []liveMember{a})
	r.observe(5_000, "Stable", []liveMember{a})
	r.observe(10_000, "PreparingRebalance", []liveMember{a, b})
	r.observe(15_000, "Stable", []liveMember{b})
	got := r.view().Events
	want := []lagEvent{
		{Ts: 10_000, Kind: "members", Detail: "joined: svc-1"},
		{Ts: 10_000, Kind: "state", Detail: "Stable → PreparingRebalance"},
		{Ts: 15_000, Kind: "members", Detail: "left: svc-0"},
		{Ts: 15_000, Kind: "state", Detail: "PreparingRebalance → Stable"},
	}
	if len(got) != len(want) {
		t.Fatalf("events: got %+v, want %+v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("event %d: got %+v, want %+v", i, got[i], want[i])
		}
	}
}

func TestSnapshotFromRead_CountsCommittedPartitionsOnly(t *testing.T) {
	lag := int64(40)
	snap, offsets := snapshotFromRead(groupRead{Ts: 1, Partitions: []livePartition{
		{Topic: "orders", Partition: 0, Committed: 60, End: 100, Lag: &lag},
		{Topic: "orders", Partition: 1, Committed: -1, End: 500},
	}})
	if snap.TotalLag != 40 || snap.ByTopic["orders"] != 40 {
		t.Fatalf("lag: got %d / %v, want 40", snap.TotalLag, snap.ByTopic)
	}
	if o := offsets[topicPartition{"orders", 1}]; o.committed != -1 || o.end != 500 {
		t.Fatalf("uncommitted partition offsets: got %+v", o)
	}
}

func TestCountSince(t *testing.T) {
	tests := []struct {
		name              string
		after, start, end int64
		want              int64
		wantAtLeast       bool
	}{
		{"records inside the window", 80, 0, 100, 20, false},
		{"nothing inside the window", 100, 0, 100, 0, false},
		{"no offset after the time", -1, 0, 100, 0, false},
		{"whole retained log inside the window", 50, 50, 100, 50, true},
		{"empty partition", 0, 0, 0, 0, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			n, atLeast := countSince(tt.after, tt.start, tt.end)
			if n != tt.want || atLeast != tt.wantAtLeast {
				t.Fatalf("got %d/%v, want %d/%v", n, atLeast, tt.want, tt.wantAtLeast)
			}
		})
	}
}

func ptr(v float64) *float64 { return &v }

func assertRate(t *testing.T, name string, got, want *float64) {
	t.Helper()
	switch {
	case got == nil && want == nil:
	case got == nil || want == nil:
		t.Errorf("%s: got %v, want %v", name, got, want)
	case *got != *want:
		t.Errorf("%s: got %v, want %v", name, *got, *want)
	}
}

---
title: "Consumer groups"
seoTitle: "Kafka consumer lag history and offset reset | kpanel"
description: "Kafka consumer group members, offsets and per-partition lag in kpanel, with live consumer progress, background tracking and offset reset with a preview."
---

## Group list

The **Consumer Groups** page lists every group with its state, member count, topics, total lag and coordinator broker. You can search by group ID, filter by state, and sort by lag (highest or lowest first) or by group ID.

## Group detail

A group has three tabs.

**Members** lists each member's client ID, host, assigned partitions and the lag on those partitions.

**Offsets** lists each topic partition the group has committed offsets for: the committed offset, the log end offset, the lag, and the member that owns the partition. It also shows the total lag.

**Lag** shows the group's progress, described below. For AWS MSK connections it also shows CloudWatch charts: `SumOffsetLag` (offset lag) and `EstimatedMaxTimeLag` (time lag) per topic, with the topic's bytes in and out.

## Consumer progress

While the Lag tab is open and visible, kpanel reads the group's offsets every 5 seconds. The reads are kept in the browser. Nothing runs on the server, and leaving the page stops the reads and discards them.

The tab shows:

- **Lag**: messages between each partition's committed offset and its end offset. Partitions without a committed offset are not counted.
- **Oldest waiting**: the age of the first unprocessed message, taken from its record timestamp. With `CreateTime`, the producer sets the timestamp, so producer clock skew or replayed records shift it. With `LogAppendTime`, the broker sets it. kpanel looks up the 64 most lagging partitions. When a partition is not looked up, or its lookup fails, the value shows as `≥`. Looking up a timestamp needs read access to the topic.
- **Incoming** and **Processed**: messages per second produced to the group's partitions, and committed past by the group. Both come from the same reads, averaged over the last 30 seconds. For a group that commits less often, the average covers two commit intervals. Both need a second read, about 2 seconds after the page opens.
- **Backlog change**: incoming minus processed. While it is negative, kpanel shows how long the backlog takes to clear at these rates. While it is positive and the group is still processing, kpanel says so. This covers a bulk load that arrives faster than the group processes it.
- **Kafka** rates: messages produced over the last 1 minute, 15 minutes and 1 hour, from the topic's time index. These cover time before you opened the page.

A group that reads more than one topic gets a table with one row per topic, sorted by oldest waiting. Topics with lag 0 are folded into one row. Select a topic to chart it on its own and list its partitions.

kpanel flags three conditions in red:

| Flag | Meaning |
|---|---|
| No members | The group has lag and no members are connected |
| Partitions with lag and no member | Members are connected, but no member is assigned these partitions |
| Messages deleted before they were read | The committed offset is below the log start offset. Retention removed messages the group never read. Not shown for compacted topics |

## Tracking

To keep sampling after you leave the page, click **Track** and pick 15 minutes, 1 hour or 4 hours. The kpanel server samples the group every 5 seconds until the time runs out or you click **Stop**. The header shows how many groups are tracked. Click it to go to one.

While a group is tracked, kpanel also notes when members join or leave, when the group state changes, and when offsets are reset through kpanel. These appear as dashed lines on the charts and are listed under them. Use the **Since you opened this page** / **Tracked** switch to choose which samples the tab shows.

When tracking stops, its samples stay until you click **Discard**, track the group again, or kpanel stops. Tracked samples are kept in memory only.

## Reset offsets

Resetting offsets needs [write mode](/docs/write-mode/). Click **Reset offsets** on the group.

1. **Topic**: pick one of the topics the group has offsets for. The reset applies to every partition of that topic.
2. **Strategy**:
   - **Earliest**: the start of each partition.
   - **Latest**: the end of each partition.
   - **Timestamp**: the first offset at or after a date and time, on each partition.
   - **Offset**: one offset applied to every partition. Offset 200 on partition 0 is a different message from offset 200 on partition 1. To move all partitions to the same point in time, use Timestamp.
3. **Preview**: kpanel shows each partition that will change, with its current and new offset. Nothing is written yet.
4. **Apply**: kpanel commits the new offsets.

Stop the consumers before you reset. If the group has active members, kpanel blocks the reset. Running consumers commit their own offsets within seconds and undo the reset. You can override the block with a checkbox, but the reset will probably not hold.

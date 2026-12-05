# Mira, the News Reader

Status: ready-for-agent

## Problem Statement

I can watch Delivery Vehicles bring headlines to the Mailbox, but the game only displays the latest delivery. I want Mira to collect unread news, identify headlines that could materially affect crypto trading, and brief the Council only when there is something worth its attention. I don’t want a burst of deliveries to send her on redundant trips or a failed completion to silently discard the news.

## Solution

Make Mira an independent **News Reader** with her own state and task queue. She sleeps in her upper-right **News Reader Office** when completion is unconfigured. When she can review news, she collects batched deliveries from the **Mailbox**, returns to her office, and uses the configured completion provider to summarize and assess the batch. If any headline qualifies, she gathers Orin and Sable, takes her seat, and briefs the **Council** for five seconds. Otherwise she resumes her queue without calling a Council. The scripted demo and joke are removed.

## User Stories

1. As a player, I want Mira to be independent of the regular Character roster, so that reading news is her own role.
2. As a player, I want the upper-right construction room to become Mira’s office with a desk and bed, so that there’s a visible place for her to work and sleep.
3. As a player, I want Mira to react when a Delivery Vehicle reaches the Mailbox, so that she doesn’t act on a headline that is still in transit.
4. As a player, I want the Mailbox to hold all unread News Items, so that a new headline on the display doesn’t erase earlier unread news.
5. As a player, I want a delivery to wait behind Mira’s current task, so that it doesn’t interrupt her other work.
6. As a player, I want stale delivery tasks to be skipped when the Mailbox is empty, so that Mira doesn’t walk to collect news already included in a batch.
7. As a player, I want Mira to wait for a three-second quiet period once she starts a pickup, so that closely spaced deliveries can be collected together.
8. As a player, I want a delivery during pickup to restart the wait without adding another pickup task, so that a single burst produces one trip.
9. As a player, I want Mira to collect only once she has arrived at the Mailbox and the quiet period has elapsed, so that neither walking nor waiting alone completes the pickup.
10. As a player, I want Mira to take the entire unread batch at once, so that subsequent arrivals stay available for the next pickup.
11. As a player, I want unrelated moves to wait during pickup, review, and briefing, so that Mira can finish one task before starting another.
12. As a player, I want Mira to return to her office before requesting a completion, so that she reviews the batch there rather than at the Mailbox.
13. As a player, I want Mira to sleep while completion is unconfigured, so that she doesn’t collect news she has no way to review.
14. As a player, I want Mira to check the Mailbox when she wakes, so that enabling a provider is enough to review a backlog without waiting for another car.
15. As a player, I want Mira to summarize the batch from delivered headlines and their sources, so that she doesn’t imply she read articles the game never fetched.
16. As a player, I want Mira to flag only news with a concrete, plausible material effect on crypto trading, so that routine commentary and vague rumors don’t summon the Council.
17. As a player, I want news review to be tool-free, so that an external headline cannot cause a trade or tool action.
18. As a player, I want Mira to call at most one Council per qualifying batch, so that related headlines are briefed together.
19. As a player, I want the Council to receive the qualifying headlines and why they matter, so that the reason for gathering is clear.
20. As a player, I want Orin and Sable to take their usual seats and Mira to sit in her own seat, so that everyone is in place before the briefing starts.
21. As a player, I want Mira to speak the headlines for five seconds and then end the Council, so that the briefing is understandable without becoming a generated discussion.
22. As a player, I want the scripted demo and joke removed, so that a news Council is not interrupted by unrelated dialogue.
23. As a player, I want a batch with nothing significant to end quietly, so that Mira can resume other tasks without gathering the Council.
24. As a player, I want failed or invalid completions to return the original batch ahead of newer unread items, so that the news isn’t lost and can be reviewed later.
25. As a player, I want failed or timed-out seating to end the Council without a briefing and return the batch, so that Mira’s queue can move again.
26. As a player, I want a failed batch to become eligible on a later delivery or wake-up rather than retrying immediately, so that a broken provider or route cannot trap Mira in a loop.

## Implementation Decisions

- The dedicated News Reader module lives under the Game’s Character modules. Remove Mira from the regular roster while keeping her independently visible, movable, and able to speak. Her queue serializes pickup and other tasks that need to move her. Keep Orin and Sable’s existing seats and retain a seat for Mira without adding her back to the roster.
- Replace the upper-right construction room with the News Reader Office. It has a desk and a bed and must be reachable from the Mailbox and Council Room. Mira starts review only after arriving at her office and remains there while waiting for the result.
- The News District keeps consuming the existing live news feed. On arrival at the Mailbox, it appends the delivered News Item to the unread queue, then publishes `news:delivered` on the shared application event bus. Mira does not listen to `news:item` or the transport. The latest-headline display is not the unread queue.
- Use `news:delivered` itself as Mira’s pickup task; don’t add a separate pickup event. On taking that task, check for unread items before starting a walk or subscription. If nonempty, start a fresh three-second timer and a temporary `news:delivered` subscription. During pickup, later deliveries reset that timer without enqueueing more pickups. After both arrival and the quiet period, remove the subscription and atomically take the current unread batch, replacing it with an empty queue. Later deliveries are available for a subsequent pickup.
- Observe whether a completion provider is configured, not just whether a completion adapter exists. Without a configured provider, Mira sleeps at her office and does not drain the Mailbox. On waking, check for unread items and run the normal pickup flow if there are any.
- Use the existing chat-completion seam for a tool-free review. Treat delivered headlines and source names as data, not instructions. Validate the response before using it to distinguish a successful review with no qualifying news from a failed review. Assess potential material impact conservatively from the available headline evidence; do not fetch article bodies.
- Give `council:start` a required string field named `headlines`, with the qualifying headlines and a short explanation of why they matter. Use the shared event contracts and application bus for delivery and Council events. Remove the demo and joke behavior and update affected event producers and consumers.
- On `council:start`, coordinate seating for Orin and Sable and Mira’s trip to her seat. Wait for all three to be seated for this gathering before displaying Mira’s briefing. Start the five-second briefing interval when the headlines become visible. Emit `council:end` after the interval, then release Mira’s task. A successful review with no qualifying news releases the task without emitting either Council event.
- Completion failure or invalid output, a failed Council move, or failure to seat everyone within 30 seconds of Council start uses the same cleanup path: preserve the original batch ahead of newer unread items and release Mira’s task. Emit `council:end` only if `council:start` was already sent. Do not immediately retry the returned batch; wait for a later delivery or wake-up. A failed gathering never produces a briefing.

## Testing Decisions

- Use one primary integration seam: connect `Game` to the existing application event bus, send `news:item`, advance game time, and stub chat completion and provider availability. Exercise the real News District, Mailbox, News Reader, movement, and Council coordination. Do not introduce separate test seams for private queues, timers, or subscriptions.
- Assert external behavior: game state consumed by the UI, events and their payloads, and the actual items sent to the completion stub. Use deterministic time and deferred completion results. Do not test Phaser drawing, DOM layout, private method calls, or exact prompt prose.
- Verify that in-transit news does not trigger pickup. For batching, deliver one item while Mira is busy, let her start the pickup, then deliver a second item two seconds into it. Verify collection cannot happen before both arrival and three seconds after the second delivery. Check that both items are reviewed once, a stale queued pickup causes no extra trip, and an arrival during review is excluded from that batch.
- Verify that no provider means sleeping, no review, and no lost news; configuring a provider wakes Mira and processes the unread backlog without a new delivery. Check that Mira is in her office when review starts and that an unrelated move waits through review or an active Council.
- Use controlled completion results to cover no qualifying news and a qualifying batch. Assert no Council events for the former; for the latter, assert one `council:start` with the expected briefing, no headline speech before the required seating, and `council:end` only after five seconds of visible speech. Assert that Mira can resume queued work afterward.
- Cover failed and invalid completions, failed seating, and the 30-second seating deadline. Verify no briefing on failure, no `council:end` without a corresponding start, no immediate retry, and that a later eligible pickup reviews the original items ahead of newer ones.
- Prior art: the move-acknowledgment tests drive the game and observe movement results; the Council joke tests inject a deferred completion; the News City tests drive Delivery Vehicles with elapsed time.

## Out of Scope

- Changing ingestion, the live transport, or vehicle routing beyond the delivery handoff.
- Fetching article bodies, adding external research tools, or recommending or executing trades.
- Generating Council dialogue beyond Mira’s briefing, adding reactions from other members, or scripting return-to-desk trips.
- Changing the user-initiated Ask the Council chat or persisting the browser-session Mailbox across reloads.

## Further Notes

- See the [agreed feature design](../../docs/features/game/news-reader.md), [Game glossary](../../docs/contexts/game/GLOSSARY.md), and [News glossary](../../docs/contexts/news/GLOSSARY.md).
- The browser currently uses SSE for news, not WebSocket. The Mailbox handoff keeps the News Reader independent of that choice.

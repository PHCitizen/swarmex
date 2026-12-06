# Mira, the News Reader

Status: implemented (independent News Reader office, Mailbox batching and review, and Council briefing).

Mira is an independent inhabitant, not part of the regular Character roster. Her behavior and state belong under `apps/web/src/game/character/news-reader/`. Her office replaces the upper-right construction room and contains a desk and a bed. See the [Game glossary](../../contexts/game/GLOSSARY.md).

Mira sleeps at the bed when Completion Settings are incomplete, even if the game has a completion adapter. Saving complete settings wakes her on the next game update. Explicitly queued moves and speech can take her away from the bed; when the queue empties without a configured provider, she returns to sleep.

## Delivery and review

- The News District puts a News Item in the Mailbox when its Delivery Vehicle arrives, then emits `news:delivered`. Mira uses that event as her pickup task; she does not subscribe to the live news feed. The Mailbox owns the unread items.
- Mira handles tasks serially. When a pickup reaches the front of her queue, she skips it without walking if the Mailbox is empty. Otherwise, she starts a three-second debounce and walks to the Mailbox. A temporary `news:delivered` subscription resets the timer on subsequent deliveries during pickup without adding tasks. Once Mira has arrived and the timer has elapsed, she removes the subscription and takes all unread items in one operation, leaving an empty queue. Deliveries after that belong to a later pickup.
- Mira walks back to her office before calling the configured completion provider. For the demo, the tool-free completion takes delivered headlines as accurate as stated, without fact-checking or looking up article bodies. It summarizes the batch and flags only headlines with a concrete, plausible path to materially affecting a crypto asset or the broader crypto market, including macro news with a clear link. Genuine but market-irrelevant news is ignored. It has no authority to initiate a trade.
- Without a configured provider, Mira sleeps in her office and leaves deliveries unread. Once a provider is configured, she wakes, checks the Mailbox, and picks up any waiting deliveries even if no new car arrives.

## Council briefing

- A batch with no qualifying headlines ends the pickup task without calling a Council. Otherwise, Mira emits one `council:start` with a `headlines` string containing the qualifying headlines and why they matter. This replaces the scripted Council demo and joke.
- The five Characters take their seats. Once everyone is seated, Mira displays the briefing for five seconds before the [Trade Council](trade-council.md) begins. The meeting ends with `council:end`; there is no automatic return-to-desk trip.
- Other tasks, including moves for Mira, wait until the review finishes without a Council or the Council ends. New deliveries wait in the Mailbox through the meeting and Mira's configured post-meeting sleep.
- If completion fails or returns an invalid result, or Council seating fails or takes longer than 30 seconds, put the original batch back ahead of newer unread items and release Mira’s task. Emit `council:end` only if a Council had started. Do not retry immediately; wait for a later delivery or wake-up.

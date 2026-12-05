# Swap delivery

Restored alongside the merged News District. `swapStationVisible` in `apps/web/src/game/building/world-layout.ts` controls the station artwork and guard/courier depiction together; chat swap execution is independent of that visual setting.

A read-only depiction of the live chat swap session. Animation never authorizes a swap, delays submission, or changes balances. Token items are symbolic, not additional funds or reservations.

The blue Guard stands at the lower-right of the Treasury, beside Sable on the HBAR row. Their ground positions are aligned, with visible space between the sprites. Hovering over the Guard or the temporary Courier shows their role name using the same label treatment as Mira and the council Characters.

- A quoted offer puts its input-token item in the Treasury Guard's hands. No Courier is spawned before the user confirms execution.
- Cancelling review, clearing the offer, or losing the active quote makes the Guard return the item to storage and then return to their post. Background quote refresh does not undo a cancelled review; opening review again does.
- Accepted execution spawns a Courier beside the Guard. After the handoff, the Courier leaves the Treasury through its door, exits the main building through its existing east entrance, follows the driveway and avenue, and enters the Swap Station through the road-facing doorway aligned with the second seat. They deposit the input token into the SAUCE Swap Machine and take a confirmation seat. The return trip uses those same entrance and street waypoints in reverse.
- The Courier waits for the session's actual outcome. Preparatory association/allowance transactions do not count as swap completion.
- A confirmed outcome gives the Courier the output-token item. They return to the Guard, hand it over, and disappear. A fast confirmation still depicts the complete trip and a brief seating step.
- A failed outcome sends the Courier back empty-handed. No refund or output is invented; transaction details remain in the chat panel.
- An unknown outcome leaves the Courier seated with an explicit “check HashScan” message. It does not depict either success or a refund.
- Additional executions queue visually behind the current delivery, retaining their own quote and outcome. This visual queue does not serialize real transactions.

Both construction rooms in the main building remain closed. The compact open-air Swap Station stands to the right, across the driveway. It has a SAUCE Swap Machine with a screen, input slot, output tray, and a small canopy, plus three confirmation seats nearby. Its road-facing entry is the only navigable connection to the streets; Characters cannot enter across the side border or beside the doorway. The machine itself is an obstacle. The first seat is used by the serial visual queue.

The station pad has a layered dark border and warm metal trim matching Moonberry Post, plus a small mint-lit loading-bay door marker on the road-facing edge, aligned with the second confirmation seat. Rendering and navigation share the doorway geometry, so moving the doorway also moves the route.

The [shared world layout](world-layout.md) preserves all eight news plots. The station occupies the marked area directly below the horizontal avenue, opposite the first north-row news buildings. The first two future south-row outlets sit below it, and both news and swap delivery routes avoid the other feature's footprints.

`apps/web/src/game/swap-delivery.ts` owns the headless choreography and subscribes directly to swap snapshots so a running-to-terminal transition between render frames cannot be missed. The floor renderer draws its view and advances only its animation clock.

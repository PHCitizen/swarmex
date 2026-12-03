# Building Demo

- [Spec](spec.md)
- [01 — Open the building and see the Characters at the Frontdesk](issues/01-open-building-at-frontdesk.md)
- [02 — Gather for council](issues/02-gather-for-council.md)
- [03 — Script the council conversation](issues/03-script-council-conversation.md)
- [04 — Reveal a Character’s name on hover](issues/04-hover-character-name.md)

## Decisions-so-far

- [01 resolved](issues/01-open-building-at-frontdesk.md#answer): The frontend-only floor opens with three idle Characters at the Frontdesk; browser verification lives in `apps/web`.
- [02 resolved](issues/02-gather-for-council.md#answer): One shared feed delivers the council cue; each Character walks to its assigned chair.
- [03 resolved](issues/03-script-council-conversation.md#answer): A one-shot script paces council dialogue through the shared feed; Characters remain seated after speech clears.
- [04 resolved](issues/04-hover-character-name.md#answer): Hover shows only the Character’s name; moving away hides the label and clicking does nothing.

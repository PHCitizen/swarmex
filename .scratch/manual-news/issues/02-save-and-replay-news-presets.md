# 02: Save and replay a grid of News Presets

**What to build:** Save several scenarios as a grid of News Presets on the dedicated test page. Each card holds one News Item draft and can be sent on its own, including after reload.

**Blocked by:** 01 — Send one manual News Item

**Status:** ready-for-agent

- [ ] Add and delete individual cards. Each card has its own source display name, source URL, headline, and Send button.
- [ ] Cards and edits save automatically in this browser without a separate Save step. Reload restores all remaining cards, including incomplete drafts.
- [ ] Send affects only the selected valid card. Pending state and the result are per card, and a successful or failed submission leaves the preset available for reuse.
- [ ] Adding, editing, or deleting a card never submits a News Item. Deleting a preset does not remove items already committed by the server.
- [ ] Test draft restoration, local edits and deletion, and submission of only the selected valid draft at the browser storage and request boundaries. Do not assert layout or DOM order.

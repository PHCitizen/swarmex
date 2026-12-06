# 02: Save and replay a grid of News Presets

**What to build:** Save several scenarios as a grid of News Presets on the dedicated test page. Each card holds one News Item draft and can be sent on its own, including after reload.

**Blocked by:** 01 — Send one manual News Item

**Status:** resolved

- [x] Add and delete individual cards. Each card has its own source display name, source URL, headline, and Send button.
- [x] Cards and edits save automatically in this browser without a separate Save step. Reload restores all remaining cards, including incomplete drafts.
- [x] Send affects only the selected valid card. Pending state and the result are per card, and a successful or failed submission leaves the preset available for reuse.
- [x] Adding, editing, or deleting a card never submits a News Item. Deleting a preset does not remove items already committed by the server.
- [x] Test draft restoration, local edits and deletion, and submission of only the selected valid draft at the browser storage and request boundaries. Do not assert layout or DOM order.

## Answer

The manual page now uses browser-local News Preset drafts and sends only the selected card through the existing single-item endpoint. Direct tests exercise storage and request behavior without a browser. See the [operator guide](../../../docs/features/manual-news.md#send-an-item).

# 01: Send one manual News Item

**What to build:** From a dedicated test page, send one manually authored News Item through the same backend path as a polled item. The operator can edit its attribution to exercise the normal News flow with a realistic source, without sending simulated news into a live deployment.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] A dedicated page identifies the workflow as simulated and offers one card with a source display name, source URL, headline, and Send button. Editing does not submit; invalid input and a pending request disable Send.
- [x] The card reports whether the server saved the item and leaves its fields unchanged. Success does not imply that the Council convened or reached a verdict.
- [x] The HTTP endpoint is disabled by default and explicitly enabled on an isolated test instance. It works with no polled feeds or alongside polled feeds on that instance. It validates the submitted fields, uses the URL only as attribution, and does not accept client-controlled identity, cursor, or verification status.
- [x] Manual submissions and polling use the same News transaction and notification path. Each successful send creates one row with a fresh server-generated identity and a database-assigned cursor, emits one `news:added` after commit, then emits one `news:item` with the saved attribution and headline. Existing feed deduplication is unchanged.
- [x] At the running API host, verify that the wake-up consumer can read the committed row and the existing live stream delivers that same item. Verify that resending produces a distinct identity and later cursor, and that disabled or invalid submissions produce no rows or events.

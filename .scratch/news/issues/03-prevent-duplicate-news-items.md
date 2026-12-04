# 03: Prevent duplicate News Items across polls and restarts

**What to build:** A subscriber sees previously unseen News Items, not repeats from the same News Source. This remains true after reopening SQLite and when an older article is discovered later.

**Blocked by:** 01 — Read RSS News Items on wake-up.

**Status:** ready-for-agent

- [ ] Within an RSS News Source, use the GUID when available and fall back to the article URL; skip entries with neither without dropping valid items from the poll.
- [ ] Repeated entries, including entries with edited titles, do not add rows or replace the stored item. Duplicate-only or empty batches emit no wake-up.
- [ ] Reopening the same SQLite file preserves News Items and their identities. Polling the same feed again does not add those items or emit a wake-up for them.
- [ ] A newly discovered item with an earlier publication date is still returned after the prior ingestion cursor.
- [ ] Verify through the public News module using a local RSS feed that changes between polls and a temporary SQLite file reopened across module lifecycles.

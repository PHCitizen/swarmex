# 04: Support Atom News Sources

**What to build:** An operator can configure an Atom News Source instead of RSS. Its News Items follow the same SQLite, wake-up, and subscriber read flow without a separate host or event contract.

**Blocked by:** 01 — Read RSS News Items on wake-up.

**Status:** ready-for-agent

- [ ] The feed worker reads a local Atom fixture and stored titles and the configured source display name are visible through the subscriber read interface.
- [ ] Use an Atom entry ID when present and fall back to the article URL. Skip an entry with neither while continuing to ingest valid entries in the same poll.
- [ ] An Atom batch that adds News Items produces the same payload-free notification after commit; the subscriber can read those items using the same cursor interface.
- [ ] Verify the complete flow with a local Atom feed and temporary SQLite storage, without relying on a live feed.

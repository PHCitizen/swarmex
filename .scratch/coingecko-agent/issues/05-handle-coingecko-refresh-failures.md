# 05: Keep reviews usable during CoinGecko outages

**What to build:** Continue to offer a clearly dated chat review when CoinGecko refresh fails and a recent snapshot exists. Stop giving current signals when that data is too old.

**Blocked by:** 01: Review HBAR in chat

**Status:** ready-for-agent

- [ ] After the 15-minute freshness window, refresh on demand. If the refresh fails, reuse the last successful snapshot only while its age is no more than one hour.
- [ ] Failed refreshes do not advance the observation timestamp or replace the last successful snapshot. Stale fallback data is labeled in chat with its original observation time.
- [ ] If there is no usable snapshot, or the last success is over an hour old, chat reports market data unavailable and shows no current recommendation.
- [ ] Use a controlled clock and upstream responses to test the API cache boundaries, shared refresh behavior, failure and recovery. Test both the stale-data notice and the unavailable result in the headless chat flow.

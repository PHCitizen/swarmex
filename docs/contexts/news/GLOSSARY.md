# News

News tracks items discovered from external sources and supports manually authored items for test scenarios.

## Language

**News Source**:
A configured publication feed monitored for **News Items**, with a display name for attribution. A News module may monitor several News Sources; each has its own URL, display name, and polling interval and is polled by an independent worker.

**News Item**:
An entry attributed to a publication, either discovered from a **News Source** or authored for a test scenario. A discovered entry is new if it has never been seen from that source, regardless of its publication date.

**News Preset**:
A reusable draft of one test **News Item**, with a source name, source URL, and headline.

**News Event**:
A structured `news:item` message emitted once for each newly committed **News Item**. It carries the source URL, display name, per-source identity, title, cursor, and any upstream verification status.


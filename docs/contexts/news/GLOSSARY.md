# News

News tracks items discovered from external sources.

## Language

**News Source**:
A configured publication feed monitored for **News Items**, with a display name for attribution. A News module may monitor several News Sources; each has its own URL, display name, and polling interval and is polled by an independent worker.

**News Item**:
An entry discovered from a **News Source**. It is new if it has never been stored for that source, regardless of its publication date.

**News Event**:
A structured `news:item` message emitted once for each newly committed **News Item**. It carries the source URL, display name, per-source identity, title, and cursor, so consumers can attribute and deduplicate deliveries.


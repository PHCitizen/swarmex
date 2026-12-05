# Dynamic News Outlet Buildings with Animated Delivery Vehicles

Status: ready-for-agent

## Problem Statement

The backend already ingests News from several News Sources, but the discovery is only
printed to the terminal. The frontend city never reflects which publishers are active, so
news arrival has no visible consequence and the terminal remains the only place to watch
ingestion.

## Solution

Send structured `news:item` events to the browser over Server-Sent Events. The frontend
keeps a session-only News City: the first item from a source builds a uniquely styled,
signed News Outlet Building beside the main building; later items reuse it. Every new
article spawns a Delivery Vehicle that drives to the main building's mailbox, pauses to
deliver, and returns to the exact bay it left. Duplicate `(sourceUrl, identity)` pairs
never build or deliver twice.

## User Stories

1. As a spectator, I want a building to appear the first time a News Source sends an
   article, so that I can see which publishers are feeding the city.
2. As a spectator, I want each provider to keep one building for the whole session, so
   that repeat articles do not clone buildings.
3. As a spectator, I want each building to look distinct and show its provider name, so
   that the city reads as a set of news headquarters rather than identical blocks.
4. As a spectator, I want a vehicle to drive from that provider's building to the main
   mailbox and back, so that news arrival feels like a delivery.
5. As a spectator, I want several deliveries to run at once without stacking, so that a
   first-poll batch still looks orderly.
6. As a spectator, I want buildings to survive quiet periods and reset on refresh, so
   that the session has a stable city without durable storage.
7. As a maintainer, I want retries and duplicate articles to stay silent, so that a feed
   quirk cannot duplicate buildings or deliveries.

## Implementation Decisions

- The shared contract adds `news:item` with `sourceUrl`, `sourceDisplayName`, `identity`,
  `title`, and `cursor`. The existing payload-free `news:added` stays unchanged.
- The backend dispatches one `news:item` per row above the pre-insert cursor after a
  commit, so ignored duplicate inserts and duplicate-only polls emit nothing.
- `GET /api/news/events` streams live `news:item` frames only. It does not replay stored
  rows, so refresh yields an empty city. A heartbeat comment keeps idle streams open.
- The browser opens `EventSource` after the Phaser scene and synthetic feed are ready,
  validates each frame against the shared schema, and dispatches it on the same `AppEvent`
  bus the game already consumes.
- `worldSize` (800×300) drives camera fit and pointer conversion. `floorSize` (400×284)
  still describes the building interior, navigation, and obstacle grid.
- The News District has four columns north and four south of an avenue that joins the
  existing driveway. Discoveries fill the north row first, so the first providers stay
  above the avenue and only overflow south once that row is full. Provider names hash to
  a stable width, depth, palette, and roof style; plotted buildings never overlap.
- Each vehicle follows a hand-authored loop: bay → avenue outbound lane → mailbox dwell →
  return lane → same bay. The first-poll batch staggers departures by 450 ms.
- The main building shows the latest delivered headline for eight seconds.

## Out of Scope

- Persisting buildings or deliveries across refreshes.
- Replaying historical News when a browser reconnects.
- More than eight simultaneous providers, routing around moving vehicles, or collision
  physics between vehicles.
- Paid News APIs, scraping, or new source types.

## Further Notes

- CoinGecko's news API needs an Analyst+ plan, so the keyless crypto source is CoinDesk.
- The feature reuses the existing Phaser scene, pixel-lettering glyphs, event bus, and Vite
  `/api` proxy; it adds no dependency.

# Shared world layout

The merged [News District](../news.md#live-news-events-and-the-frontend-city) now owns the active east-side layout. The earlier reserved-space proposal is superseded by the real news plots, avenue, vehicles, and mailbox.

- The main building keeps its existing coordinates and 400 × 284 floor.
- The world remains 800 × 460 for navigation and overflow news plots. The initial camera instead fits a 616 × 308 primary composition at X `0`, Y `-24`: the main building, Moonberry Post, Lantern Wire, and Swap Station are large on screen rather than shrunk to include empty plots.
- `apps/web/src/game/news/city-layout.ts` defines the shared avenue at X `393`, Y `100`, width `407`, height `32`, together with outlet plots and delivery lanes. New sources claim the north row first and spill south only after four outlets. The first two south plots are below the Swap Station at Y `310`; the other two retain their roadside position.
- The vertical driveway opens into that avenue. Both roads continue beyond their visible camera edges when panning or zooming; lane markings stay anchored in world coordinates.
- `apps/web/src/game/building/world-layout.ts` separates `initialViewBounds` from the full `worldBounds` and derives road geometry from the merged layout rather than drawing a second competing road. Pan and zoom can reach all other plots; **0** returns to the primary composition.

## Restored swap station

The [swap station](swap-delivery.md) is enabled through `swapStationVisible = true`. Its compact 164 × 100 open-air pad sits at X `410`, Y `140`, just eight units below the horizontal avenue. The 66 × 63 machine body stands on the right at X `490`, Y `162`, with equal top and bottom clearance inside the trim when including its canopy and shadow. Three confirmation seats are arranged horizontally on the left. The courier interacts with the machine from its left side.

The north-row buildings, avenue, and mailbox remain unchanged. To reserve the marked roadside area for the station, only the first two future south-row outlets move to Y `310`. Their vehicles use the vertical driveway to approach their bays from below the station rather than driving through it. All eight news plots and their routes remain available; the 800 × 460 world fits the lower overflow outlets too.

Swap couriers use explicit street and entrance waypoints in both directions, not an unconstrained shortest path across the outdoor area. The station connects to the avenue only through the doorway aligned with the second seat. The main entrance and station doorway coordinates are shared by the renderer and navigation.

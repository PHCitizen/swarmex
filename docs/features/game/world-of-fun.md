# SWARMEX World of Fun

SWARMEX is laid out as a crypto-themed entertainment park, not a plain city.
The existing main building, News District, Swap Station, Coin Park, and GPU
Farm keep their footprints and art direction; the park is added in the open
ground the city already leaves free. No new buildings were introduced.

## Attractions

| Attraction | Where | What is there |
| --- | --- | --- |
| Coin Park | North of the driveway, inside the main building plot | Existing circular coin park with the top-3 statues, ring promenade, corner benches, and planters |
| Token Garden | West end of the park boulevard | Hedged garden beds with specimen trees, coin planters, and a garden walk |
| Trading Arcade | East of Token Garden | Two arcade halls with lit cabinet fronts on the central walk |
| NFT Gallery | South of Token Garden | Two gallery wings with framed art panels and a lit portal over the walk |
| Mining Zone | South of Trading Arcade | Two rig halls with conveyor runs, cooling vents, and amber work lights |
| Crypto Plaza | Between the main building and the south lane | Fountain courtyard, market kiosks (`SHOP`, `CAFE`, `SWAP`, `MINT`), benches, stage, and planters |
| Playground | West promenade, south end | Climbing frames, swing, sand pit, and a painted hopscotch run |
| Break Plaza / Transit Lot | Filler areas south of the avenue | Existing civic courtyard fountain and courier apron, now stitched to the walkway network |

Every attraction carries a pixel-lettered plaque, so the park reads as a
destination with named areas rather than anonymous blocks.

## Pedestrian infrastructure

`building/sidewalks.ts` is the single source of truth for pavement. The art
renderer (`building/sidewalks-art.ts`) and the walker graph
(`pedestrians/pedestrian-network.ts`) both read the same rectangles, so a
sidewalk cannot drift away from the route that uses it.

- **Sidewalk segments** run alongside the avenue, the driveway shoulders, the
  north promenade, Coin Park's south walk, the east promenade, and both sides
  of the south lane. Each is drawn as a curb, a paver slab, and a seam grid so
  it is visually distinct from the asphalt.
- **Crossings** are painted zebra pads on the roadway. They are the only road
  surface a pedestrian may occupy. Crossers pause at the curb before stepping
  off and wait on the far curb before continuing.
- **Street furniture**: streetlights on alternating mint/amber circuits,
  benches, sidewalk trees, planters at the park gateways, and pixel-lettered
  direction signs.
- **Signs stand beside the walk, never on it.** A `DirectionSign` stores the
  top-left corner of its board plus which side its post hangs from, and
  `signArea()` returns the board-plus-post footprint. The painter and the tests
  both use it, so a sign is guaranteed to sit on open ground clear of the
  pavement, the crossings, the roads, and every building footprint, and still
  within 24 px of the walk it points along.
- **Park promenades**: the boulevard, garden walk, the arcade walk, the kart
  apron, and the connector into the Playground are paved in the same paver
  vocabulary, so park paths look like an extension of the sidewalk.
- **Gateway**: the park entrance on the boulevard, where the west promenade
  arrives, is inlaid with an `SWARMEX / PARK` wordmark. It is paving plus
  bollards and planters, so it marks the entrance without adding a building or
  narrowing the path.

## Walking behaviour

- The graph is authored, not derived from a second whole-world nav grid. Nodes
  are `path`, `plaza`, `park`, or `bench`, and every edge runs over pavement the
  art actually draws.
- A fixed pool of walkers (20 by default, capped at 24) spawns once from
  distinct nodes and keeps its identity for the session.
- Destinations are weighted: Coin Park, Crypto Plaza, the avenue promenade, the
  north and west walks, Break Plaza, Token Garden, Trading Arcade, the NFT
  Gallery, the Mining Zone, the Playground, the Transit Lot, and the nine
  fairground stops.
- Walkers never enter the avenue, the driveway, or the delivery lanes except on
  a painted crossing, and never cross a building or empty map ground. Tests in
  `apps/web/tests/pedestrians.spec.ts` assert each of these properties against
  the same rectangles the art uses.

## Traffic

`traffic/` adds ambient cars to the streets the city already draws. Like the
pedestrians they are pure state plus a painter, with no scene or timers.

- Two routes, each starting and ending at the map edge: up the driveway and
  away east along the avenue, and in from the avenue then down the driveway.
  A finished run re-enters from the far side of the frame, and cars fade in and
  out over the last 26 px so a wrap is never a visible pop.
- Lane centres (`avenueEastLaneY`, `avenueWestLaneY`, `drivewayNorthLaneX`,
  `drivewaySouthLaneX`) sit inside the painted roadway and clear of the courier
  lanes the News District already uses (avenue `y = 110` / `122`, driveway
  `x = 372`).
- Cars brake for a walker standing on a crossing ahead of the bonnet and pull
  away once the crossing clears. They also keep a gap from the car in front on
  the same route instead of stacking.
- Appearance (body colour, hatch/taxi/van/truck stencil) is randomised once per
  car, and the pool is fixed for the session.


## World of SWARMEX fairground

The newest slice of the park fills the empty north-east quadrant: 392 x 266 px
of ground that no building, road, or outlet plot used, arced behind the
avenue's north row (`fair/fair-layout.ts`, `fair/fair-art.ts`,
`fair/fair-rides-art.ts`). The zone owns its own lawn pad, so no part of the
map inside it is bare canvas.

- **Entrance:** a banner arch reads `WORLD OF / SWARMEX` over the gate apron,
  reached by walking the driveway shoulder north from the avenue crossing. It
  adds no building footprint: the arch is a structure on the apron, the rest is
  rides.
- **Layout:** a midway along the outlet row, a cross walk through the middle,
  three spokes, an upper walk, and the two ride aprons. All of it is the same
  paver vocabulary as the city sidewalks.
- **Rides:** `TOKEN WHEEL` (Ferris wheel, 100 px across), `STABLECOIN SWIRL`
  (carousel), `COIN COASTER` (oval track with a three-car train),
  `BLOCK BUMPERS` (dodgem arena), `GAS FEE DROP` (drop tower), `AIRDROP SWINGS`
  (chair swing), `TOKEN CUPS` (teacups), `WHALE HUNT` (strength-test booth), and
  `GASLESS KARTS` (oval kart circuit on the fair's west apron). Each has a
  pixel-lettered plaque.
- **Motion:** the wheel's gondolas orbit, the carousel's lights chase, the drop
  carriage slides, the dodgems drift, the coaster train laps the track, the
  swings and teacups turn, the karts race, and the whale spouts. These are drawn
  in the per-frame graphics pass, like the walkers and cars.
- **Life:** the midway has lamps, benches, trees, planters, pennants, a token
  booth, and a snack stand.
- **Karts:** `GASLESS KARTS` sits on the fair's west apron with one entrance
  apron joining the gate plaza, so the circuit is not wedged between two
  walkways.
- **Destinations:** nine pedestrian destinations (`world-of-swarmex`,
  `token-wheel`, `swirl`, `swings`, `tea-cups`, `whale-hunt`, `go-karts`,
  `coin-coaster`, `block-bumpers`) are weighted so a good share of all trips
  head for the fair. The walker population is 20 (cap 24).

## The frame: one screen, one city

The fitted overview is the whole city (`initialViewBounds` equals the drawn
extent plus a hairline margin), so a laptop screen holds every district at once
with no panning. `worldBounds` is that view plus a 10 px padding ring, and
`minFloorZoom` is 0.9: zooming out reveals a thin border around the city and
nothing more, while panning clamps the visible window inside the world so the
city can never be shoved half off the screen. That border is painted too: the
padding ring is a carpet of rooftops (`drawEdgeCarpet`), so the frame is
built-up city edge to edge instead of bare canvas.

Nothing draws past that frame. The avenue and the driveway used to stretch to
whatever the camera could see, so a zoomed-out view showed asphalt running off
into the padding ring. `newsRoadInView` now stops the avenue at the city's east
border and `drawFloorApproach` clamps the driveway to the frame's top and
bottom, so roads end where the city ends.

## Backdrop city blocks

Zoomed all the way out, the map still had bare land: the eight reserved News
District plots are invisible until a provider publishes, and a few parcels
between the park, the farms, and the lanes were never claimed. `districts/`
fills them with dense city massing (`district-blocks.ts`, `district-art.ts`).

- Every reserved outlet plot carries two neighbouring backdrop buildings with
  a back alley, except three plots that a real outlet claims first: the two
  under World of SWARMEX (where BBC and CoinDesk land) and the one beside the
  SaucerSwap station, which stay bare ground, sized inside the same 85 px reserve the news system allocates,
  and set back far enough to leave the loading bay and the lower-south delivery
  corridor clear. When a real outlet appears, the news layer paints over its
  plot, so the outlet reads as one building in a dense block.
- Every remaining reserve carries three narrower buildings instead of two, and
  five free parcels are filled outright: a west shop row, a south band under
  the lower plots, an east pocket beside the transit lot, and two shop rows
  along the southern edge (x 16..136 and x 600..796). Bare ground left on the
  map is limited to the plots reserved for live news outlets.
- Each block has a plot pad, wall slab, roof plant (condensers, water tank,
  penthouse, dish), a lit-window grid, and a short label from the city
  vocabulary (`VAULT`, `RELAY`, `BRIDGE`, ...).
- The blocks are static art only: they add no layout, no walkable ground, and
  no reserved footprints, so the News District, the park, the fairground, and
  the walker/traffic systems behave exactly as before.

## Gaps this deliberately leaves

- No player-controlled walking, dialogue, quests, or economy hooks for the
  park; it is atmosphere, not a new game loop.
- The News District, delivery routes, Council, and News Reader are untouched.

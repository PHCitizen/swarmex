import { expect, test } from "@playwright/test";
import {
  type Area,
  areaContains,
  buildingBounds,
  type Position,
  swapStation,
} from "../src/game/building/building";
import { coinParkRoad } from "../src/game/building/coin-park";
import {
  areasOverlap,
  defaultFillerSpecs,
  drivewayRoad,
  lowerSouthDeliveryCorridor,
  placeFillerAreas,
} from "../src/game/building/filler-layout";
import { gpuFarmBounds, solarFarmBounds } from "../src/game/building/gpu-farm";
import {
  crossings,
  directionSigns,
  sidewalkSegments,
  signArea,
} from "../src/game/building/sidewalks";
import {
  fairBounds,
  fairWalkAreas,
  isFairGround,
  rides,
} from "../src/game/fair/fair-layout";
import { avenue, outletSlots } from "../src/game/news/city-layout";
import { outletArea } from "../src/game/news/news-city";
import { outletAppearance } from "../src/game/news/outlet-appearance";
import { parkAttractions, parkSolids } from "../src/game/park/park-layout";
import {
  facingFromHeading,
  pedestrianSpriteBounds,
} from "../src/game/pedestrians/pedestrian-art";
import {
  defaultPedestrianCount,
  maxPedestrians,
  PedestrianCrowd,
} from "../src/game/pedestrians/pedestrian-crowd";
import {
  crossingEdges,
  destinations,
  isCrossingEdge,
  pedestrianGroundAreas,
  routeBetween,
  spawnNodes,
  walkEdges,
  walkNode,
  walkNodePosition,
  walkNodes,
} from "../src/game/pedestrians/pedestrian-network";

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let result = state;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function insideAny(areas: readonly Area[], point: Position) {
  return areas.some((area) => areaContains(area, point));
}

function roadAreas() {
  return [
    avenue,
    drivewayRoad,
    coinParkRoad,
    ...placeFillerAreas(defaultFillerSpecs).roads.map((road) => road.area),
    lowerSouthDeliveryCorridor,
  ];
}

function crossingAt(point: Position) {
  return crossings.some(({ area }) => areaContains(area, point));
}

const maxOutletPlots = outletSlots.map((slot) =>
  outletArea(
    {
      ...outletAppearance("Pedestrian clearance", slot.side),
      width: 85,
      depth: slot.side === "north" ? 74 : 120,
    },
    slot,
  ),
);

const buildingBlockers: readonly Area[] = [
  buildingBounds,
  gpuFarmBounds,
  solarFarmBounds,
  swapStation,
  ...maxOutletPlots,
  ...parkSolids,
];

test("every spawn node is a real walkable place outside roads and buildings", () => {
  const roads = roadAreas();
  expect(spawnNodes.length).toBeGreaterThanOrEqual(defaultPedestrianCount);
  for (const node of spawnNodes) {
    const point = { x: node.x, y: node.y };
    expect(insideAny(roads, point), `${node.id} is on a road`).toBe(false);
    expect(
      insideAny(buildingBlockers, point),
      `${node.id} is in a building`,
    ).toBe(false);
    expect(
      pedestrianGroundAreas.some((area) => areaContains(area, point)),
      `${node.id} is outside the authored walkways`,
    ).toBe(true);
  }
});

test("every walk node and edge lies on pavement the city actually draws", () => {
  for (const node of walkNodes) {
    expect(
      insideAny(pedestrianGroundAreas, node),
      `${node.id} is outside paved ground`,
    ).toBe(true);
  }
  for (const [from, to] of walkEdges) {
    const start = walkNodePosition(from);
    const end = walkNodePosition(to);
    const steps = Math.ceil(Math.hypot(end.x - start.x, end.y - start.y));
    for (let step = 0; step <= steps; step++) {
      const ratio = steps === 0 ? 0 : step / steps;
      const point = {
        x: start.x + (end.x - start.x) * ratio,
        y: start.y + (end.y - start.y) * ratio,
      };
      expect(
        insideAny(pedestrianGroundAreas, point),
        `${from} → ${to} leaves pavement at ${point.x},${point.y}`,
      ).toBe(true);
    }
  }
});

test("every destination is reachable from every spawn node", () => {
  for (const node of spawnNodes) {
    for (const destination of destinations) {
      for (const target of destination.nodes) {
        const route = routeBetween(node.id, target);
        expect(route, `${node.id} cannot reach ${target}`).not.toBeNull();
        expect(route?.[0]).toBe(node.id);
        expect(route?.at(-1)).toBe(target);
      }
    }
  }
});

test("walk edges avoid buildings and only enter roads at painted crossings", () => {
  const roads = roadAreas();
  for (const [from, to] of walkEdges) {
    const crossingEdge = isCrossingEdge(from, to);
    const start = walkNodePosition(from);
    const end = walkNodePosition(to);
    const steps = Math.ceil(Math.hypot(end.x - start.x, end.y - start.y));
    for (let step = 0; step <= steps; step++) {
      const ratio = steps === 0 ? 0 : step / steps;
      const point = {
        x: start.x + (end.x - start.x) * ratio,
        y: start.y + (end.y - start.y) * ratio,
      };
      expect(
        insideAny(buildingBlockers, point),
        `${from} → ${to} crosses a solid at ${point.x},${point.y}`,
      ).toBe(false);
      if (insideAny(roads, point)) {
        expect(
          crossingEdge && crossingAt(point),
          `${from} → ${to} enters a road at ${point.x},${point.y}`,
        ).toBe(true);
      }
    }
  }
});

test("every painted crossing carries a crossing edge", () => {
  for (const crossing of crossings) {
    const used = crossingEdges.some(([from, to]) => {
      const start = walkNodePosition(from);
      const end = walkNodePosition(to);
      const steps = Math.ceil(Math.hypot(end.x - start.x, end.y - start.y));
      for (let step = 0; step <= steps; step++) {
        const ratio = steps === 0 ? 0 : step / steps;
        const point = {
          x: start.x + (end.x - start.x) * ratio,
          y: start.y + (end.y - start.y) * ratio,
        };
        if (areaContains(crossing.area, point)) return true;
      }
      return false;
    });
    expect(used, `${crossing.id} is not used by the walk graph`).toBe(true);
  }
});

test("park attractions sit in open ground and expose a destination", () => {
  const reserved = [
    buildingBounds,
    gpuFarmBounds,
    solarFarmBounds,
    swapStation,
    coinParkRoad,
    avenue,
    drivewayRoad,
    ...maxOutletPlots,
  ];
  for (const attraction of parkAttractions) {
    for (const area of reserved) {
      expect(
        areasOverlap(attraction.area, area),
        `${attraction.id} overlaps reserved ground`,
      ).toBe(false);
    }
    expect(
      destinations.some((destination) => destination.id === attraction.id),
      `${attraction.id} has no destination`,
    ).toBe(true);
    for (const path of attraction.paths) {
      // Entrance aprons may reach a few pixels onto the connecting sidewalk.
      const margin = 8;
      expect(
        path.x >= attraction.area.x - margin &&
          path.y >= attraction.area.y - margin &&
          path.x + path.width <=
            attraction.area.x + attraction.area.width + margin &&
          path.y + path.height <=
            attraction.area.y + attraction.area.height + margin,
        `${attraction.id} has a path outside its plot`,
      ).toBe(true);
    }
  }
});

test("the population is capped, spawned apart, and never recreated", () => {
  const random = seeded(11);
  const crowd = new PedestrianCrowd({ count: 100, random });
  expect(crowd.population).toBe(maxPedestrians);
  const people = crowd.snapshot;
  expect(new Set(people.map((person) => person.id)).size).toBe(maxPedestrians);
  for (let a = 0; a < people.length; a++) {
    for (let b = a + 1; b < people.length; b++) {
      expect(
        Math.hypot(
          people[a].position.x - people[b].position.x,
          people[a].position.y - people[b].position.y,
        ),
      ).toBeGreaterThan(8);
    }
  }

  for (let elapsed = 0; elapsed < 120_000; elapsed += 16) crowd.advance(16);
  expect(crowd.snapshot.map((person) => person.id)).toEqual(
    people.map((person) => person.id),
  );
});

test("pedestrians vary their look and behaviour, and stay off live roads", () => {
  const random = seeded(29);
  const crowd = new PedestrianCrowd({ random });
  expect(crowd.population).toBe(defaultPedestrianCount);
  expect(
    new Set(crowd.snapshot.map((person) => person.appearance.top)).size,
  ).toBeGreaterThan(4);

  const roads = roadAreas();
  const visited = new Map<number, Set<string>>();
  const roadViolations: string[] = [];
  let sawWalking = false;
  let sawSitting = false;
  let sawStanding = false;

  for (let elapsed = 0; elapsed < 240_000; elapsed += 16) {
    crowd.advance(16);
    for (const person of crowd.snapshot) {
      if (person.activity === "walking") sawWalking = true;
      if (person.activity === "sitting") sawSitting = true;
      if (person.activity === "standing") sawStanding = true;
      if (person.destination) {
        const seen = visited.get(person.id) ?? new Set<string>();
        seen.add(person.destination);
        visited.set(person.id, seen);
      }

      if (insideAny(roads, person.position) && !crossingAt(person.position)) {
        roadViolations.push(
          `pedestrian ${person.id} on a road at ${person.position.x},${person.position.y}`,
        );
      }
      const onGround = pedestrianGroundAreas.some((area) =>
        areaContains(
          {
            x: area.x - 4,
            y: area.y - 4,
            width: area.width + 8,
            height: area.height + 8,
          },
          person.position,
        ),
      );
      if (!onGround) {
        roadViolations.push(
          `pedestrian ${person.id} left the walkways at ${person.position.x},${person.position.y}`,
        );
      }
    }
  }

  expect(roadViolations).toEqual([]);
  expect(sawWalking && sawSitting && sawStanding).toBe(true);
  for (const person of crowd.snapshot) {
    expect(visited.get(person.id)?.size ?? 0).toBeGreaterThan(1);
  }

  // Personal space keeps the crowd from collapsing onto a single spot.
  for (let a = 0; a < crowd.snapshot.length; a++) {
    for (let b = a + 1; b < crowd.snapshot.length; b++) {
      expect(
        Math.hypot(
          crowd.snapshot[a].position.x - crowd.snapshot[b].position.x,
          crowd.snapshot[a].position.y - crowd.snapshot[b].position.y,
        ),
      ).toBeGreaterThan(4);
    }
  }
});

test("walkers face the direction they travel and follow the city pixel scale", () => {
  expect(facingFromHeading({ x: -1, y: 0 })).toBe("left");
  expect(facingFromHeading({ x: 1, y: 0 })).toBe("right");
  expect(facingFromHeading({ x: 0, y: -1 })).toBe("back");
  expect(facingFromHeading({ x: 0, y: 1 })).toBe("front");

  const bounds = pedestrianSpriteBounds(
    { x: 100, y: 50 },
    {
      stencil: "jacket",
    },
  );
  expect(bounds.x).toBe(88);
  expect(bounds.y).toBe(32);
  expect(bounds.width).toBe(24);
  expect(bounds.height).toBe(28);
});

test("the authored network covers every declared walk node", () => {
  expect(walkNodes.length).toBe(new Set(walkNodes.map((node) => node.id)).size);
  expect(walkNodes.length).toBe(
    new Set(walkNodes.map((node) => `${node.x},${node.y}`)).size,
  );
  for (const node of walkNodes) {
    expect(walkNode(node.id)).toBe(node);
    expect(Number.isFinite(node.x) && Number.isFinite(node.y)).toBe(true);
  }
});

test("direction signs stand on open ground, never on a walk or a road", () => {
  const pavement = [
    ...sidewalkSegments.map((segment) => segment.area),
    ...crossings.map((crossing) => crossing.area),
  ];
  const roads = roadAreas();
  const blockers: readonly Area[] = [
    buildingBounds,
    gpuFarmBounds,
    solarFarmBounds,
    swapStation,
    coinParkRoad,
  ];

  expect(directionSigns.length).toBeGreaterThanOrEqual(3);
  for (const sign of directionSigns) {
    const footprint = signArea(sign);
    for (const area of [...pavement, ...roads, ...blockers]) {
      expect(
        areasOverlap(footprint, area),
        `${sign.lines.join(" ")} overlaps ${JSON.stringify(area)}`,
      ).toBe(false);
    }
    // A sign still has to be close enough to the path it points along.
    const gap = (area: Area) =>
      Math.max(
        0,
        Math.max(
          area.x - (footprint.x + footprint.width),
          footprint.x - (area.x + area.width),
        ),
        Math.max(
          area.y - (footprint.y + footprint.height),
          footprint.y - (area.y + area.height),
        ),
      );
    const nearest = Math.min(...pavement.map(gap));
    expect(
      nearest,
      `${sign.lines.join(" ")} is far from any pavement`,
    ).toBeLessThan(24);
  }
});

test("every ride stands in the fairground's own open ground", () => {
  const blockers: readonly Area[] = [
    ...roadAreas(),
    buildingBounds,
    gpuFarmBounds,
    solarFarmBounds,
    swapStation,
    coinParkRoad,
    ...maxOutletPlots,
    ...parkSolids,
  ];
  for (const ride of rides) {
    const area = ride.area;
    // Inside the fairground pad, so nothing is drawn outside the zone.
    expect(area.x).toBeGreaterThanOrEqual(fairBounds.x);
    expect(area.y).toBeGreaterThanOrEqual(fairBounds.y);
    expect(area.x + area.width).toBeLessThanOrEqual(
      fairBounds.x + fairBounds.width,
    );
    expect(area.y + area.height).toBeLessThanOrEqual(
      fairBounds.y + fairBounds.height,
    );
    for (const blocker of blockers) {
      expect(
        areasOverlap(area, blocker),
        `${ride.label} overlaps ${JSON.stringify(blocker)}`,
      ).toBe(false);
    }
    // Rides never pave over a walkway: walkers go around them.
    for (const walkArea of fairWalkAreas) {
      expect(
        areasOverlap(area, walkArea),
        `${ride.label} covers a walkway`,
      ).toBe(false);
    }
  }
});

test("the fairground is reachable from the city and every area is a destination", () => {
  // The fair is entered from the driveway shoulder, which the city already walks.
  expect(routeBetween("shoulder-north", "fair-gate")).not.toBeNull();
  const fairDestinations = destinations.filter((destination) =>
    destination.nodes.some((node) => walkNode(node).x >= fairBounds.x),
  );
  expect(fairDestinations.length).toBeGreaterThanOrEqual(5);
  const rideLabels = rides.map((ride) => ride.label);
  for (const destination of fairDestinations) {
    expect(destination.weight).toBeGreaterThan(0);
    for (const node of destination.nodes) {
      expect(
        isFairGround(walkNode(node).x, walkNode(node).y) ||
          pedestrianGroundAreas.some((area) =>
            areaContains(area, walkNode(node)),
          ),
        `${node} is not on fair pavement`,
      ).toBe(true);
    }
  }
  expect(rideLabels.length).toBeGreaterThanOrEqual(5);
});

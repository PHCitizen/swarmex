import { expect, test } from "@playwright/test";
import type { Position } from "../src/game/building/building";
import { Car } from "../src/game/traffic/car";
import { Traffic } from "../src/game/traffic/traffic";
import {
  avenueEastLaneY,
  avenueWestLaneY,
  carRoutes,
  drivewayNorthLaneX,
  drivewaySouthLaneX,
  isTrafficRoad,
  pointAlongRoute,
  routeLength,
} from "../src/game/traffic/traffic-routes";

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

function run(traffic: Traffic, seconds: number, walkers: Position[] = []) {
  const frames = Math.round((seconds * 1000) / 16);
  for (let frame = 0; frame < frames; frame++) traffic.advance(16, walkers);
}

test("every lane centre sits on painted roadway", () => {
  for (const route of carRoutes) {
    for (let distance = 0; distance <= routeLength(route); distance += 4) {
      const point = pointAlongRoute(route, distance);
      expect(
        isTrafficRoad(point),
        `${route.id} leaves the road at ${JSON.stringify(point)}`,
      ).toBe(true);
    }
  }
});

test("lanes stay clear of the courier lanes", () => {
  // News couriers own avenue y = 110 / 122 and driveway x = 372.
  for (const y of [avenueEastLaneY, avenueWestLaneY]) {
    expect(Math.abs(y - 110)).toBeGreaterThanOrEqual(6);
    expect(Math.abs(y - 122)).toBeGreaterThanOrEqual(6);
  }
  for (const x of [drivewayNorthLaneX, drivewaySouthLaneX]) {
    expect(Math.abs(x - 372)).toBeGreaterThan(6);
  }
});

test("cars always move forward along a road, never backwards", () => {
  const traffic = new Traffic({ count: 5, random: seeded(7) });
  const lengths = new Map(
    traffic.debugCars.map((car) => [car.id, routeLength(car.route)]),
  );
  for (let second = 0; second < 60; second++) {
    const before = new Map(
      traffic.debugCars.map((car) => [car.id, car.distance]),
    );
    run(traffic, 1);
    for (const car of traffic.debugCars) {
      const { heading, position } = car.state;
      expect(
        isTrafficRoad(position),
        `car ${car.id} left the road at ${JSON.stringify(position)}`,
      ).toBe(true);
      // Every leg is axis-aligned, so exactly one heading axis is zero.
      expect(Math.min(Math.abs(heading.x), Math.abs(heading.y))).toBeLessThan(
        0.001,
      );
      const length = lengths.get(car.id) ?? 1;
      const travelled =
        (car.distance - (before.get(car.id) ?? 0) + length) % length;
      expect(travelled).toBeGreaterThanOrEqual(0);
    }
  }
});

test("the pool is fixed and identities are stable", () => {
  const traffic = new Traffic({ count: 6, random: seeded(3) });
  const ids = traffic.debugCars.map((car) => car.id);
  run(traffic, 60);
  expect(traffic.debugCars.map((car) => car.id)).toEqual(ids);
  expect(traffic.population).toBe(6);
  expect(new Traffic({ count: 0 }).population).toBe(0);
});

test("a walker on the crossing stops approaching cars, which pull away after", () => {
  const traffic = new Traffic({ count: 1, random: seeded(11) });
  const car = traffic.debugCars[0];
  const crossing = { x: drivewayNorthLaneX, y: 136 };
  const length = routeLength(car.route);

  // Bring the car up the driveway to just south of the avenue crossing.
  let guard = 0;
  while (!(car.position.y < 200 && car.position.y > 150) && guard++ < 4_000) {
    traffic.advance(16, []);
  }
  expect(car.state.speed).toBeGreaterThan(10);

  // A walker standing on the driveway crossing pads the brakes.
  run(traffic, 2.5, [crossing]);
  expect(car.state.speed).toBeLessThan(4);
  expect(car.position.y).toBeGreaterThan(136);

  // Once the crossing clears, the car accelerates again.
  run(traffic, 2, []);
  expect(car.state.speed).toBeGreaterThan(6);
  expect(car.distance).toBeLessThan(length);
});

test("cars on the same route keep their distance", () => {
  const route = carRoutes[0];
  const length = routeLength(route);
  const random = seeded(5);
  const cars = [new Car(0, route, 0, random), new Car(1, route, 60, random)];
  for (let frame = 0; frame < 6_000; frame++) {
    for (const car of cars) car.advance(16, [], cars);
    const [first, second] = cars;
    const ahead = (second.distance - first.distance + length) % length;
    const behind = (first.distance - second.distance + length) % length;
    expect(Math.min(ahead, behind)).toBeGreaterThan(24);
  }
});

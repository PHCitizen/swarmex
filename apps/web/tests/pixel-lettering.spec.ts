import { expect, test } from "@playwright/test";
import { pixelLettering } from "../src/game/building/pixel-lettering";

test("the A glyph includes its complete top, crossbar, and bottom strokes", () => {
  expect(pixelLettering("A", 1)).toEqual([
    { x: 1, y: 0, size: 1 },
    { x: 0, y: 1, size: 1 },
    { x: 2, y: 1, size: 1 },
    { x: 0, y: 2, size: 1 },
    { x: 1, y: 2, size: 1 },
    { x: 2, y: 2, size: 1 },
    { x: 0, y: 3, size: 1 },
    { x: 2, y: 3, size: 1 },
    { x: 0, y: 4, size: 1 },
    { x: 2, y: 4, size: 1 },
  ]);
});

test("every current sign has glyphs and fits its available width", () => {
  for (const [value, pixelSize, width] of [
    ["01  /  COUNCIL", 1.5, 120],
    ["02  /  TREASURY", 1.5, 120],
    ["CONSTRUCTION", 1.5, 75],
    ["SITE 01 / NO ENTRY", 1, 75],
    ["SITE 02 / NO ENTRY", 1, 75],
    ["VAULT", 1, 28],
    ["BTC", 1, 16],
    ["ETH", 1, 16],
    ["HBAR", 1, 16],
  ] as const) {
    const pixels = pixelLettering(value, pixelSize);
    expect(pixels.length).toBeGreaterThan(0);
    expect(
      Math.max(...pixels.map((pixel) => pixel.x + pixel.size)),
    ).toBeLessThanOrEqual(width);
    expect(Math.max(...pixels.map((pixel) => pixel.y + pixel.size))).toBe(
      5 * pixelSize,
    );
  }
});

test("unsupported characters fail explicitly instead of leaving missing letters", () => {
  expect(() => pixelLettering("?", 1)).toThrow("Unsupported sign character");
});

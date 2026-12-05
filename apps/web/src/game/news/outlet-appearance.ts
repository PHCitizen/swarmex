import type { OutletSide } from "./city-layout";

export type OutletStyle = "tower" | "warehouse" | "studio";

export type OutletAppearance = Readonly<{
  width: number;
  depth: number;
  style: OutletStyle;
  accent: number;
  wall: number;
  roof: number;
  trim: number;
}>;

const accents = [
  0x74ead8, 0xffbf53, 0xf47b68, 0xa8adff, 0x79dec8, 0xe88446, 0x8ed1ff,
] as const;
const styles = ["tower", "warehouse", "studio"] as const;
const palettes = {
  tower: { wall: 0x3a4d63, roof: 0x2b3b4f, trim: 0x9db9c9 },
  warehouse: { wall: 0x4a4a3f, roof: 0x373a2f, trim: 0xbcb492 },
  studio: { wall: 0x3f4a55, roof: 0x2e3f47, trim: 0xa3d3ca },
} as const;

function hash(value: string): number {
  let result = 2166136261;
  for (const character of value) {
    result ^= character.charCodeAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

/**
 * A provider's building keeps the same footprint and palette for the whole
 * session, but different names hash to different widths, depths, and styles.
 */
export function outletAppearance(
  displayName: string,
  side: OutletSide,
): OutletAppearance {
  const seed = hash(displayName);
  const style = styles[seed % styles.length];
  return {
    width: 68 + (seed % 18),
    depth:
      side === "north" ? 44 + ((seed >>> 4) % 31) : 60 + ((seed >>> 4) % 61),
    style,
    accent: accents[(seed >>> 9) % accents.length],
    ...palettes[style],
  };
}

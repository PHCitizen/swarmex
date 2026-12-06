export type PedestrianStencil = "jacket" | "coat" | "dress";

export type PedestrianAppearance = Readonly<{
  stencil: PedestrianStencil;
  hair: number;
  skin: number;
  top: number;
  accent: number;
  bottom: number;
  dark: number;
}>;

type Palette = readonly number[];

const hairColors: Palette = [
  0x5a3825, 0x2e2a3b, 0xc97a3d, 0x9b5b34, 0x3d3a36, 0x6f4a2f, 0xd9b06a,
  0x24202a,
];
const skinColors: Palette = [0xf2c29b, 0xd99b72, 0xad7654, 0x7d5138, 0xefd0b0];
const topColors: Palette = [
  0x5985ad, 0xa85364, 0x3a8060, 0xd88c45, 0x8e6fae, 0xb34f5e, 0x4f7d8c,
  0xc9a35b, 0x6f8f4a, 0x9c5a3c,
];
const accentColors: Palette = [
  0xf7ad42, 0xe6d39a, 0x6be0a4, 0x74ead8, 0xffce65, 0xf47b68, 0xa8adff,
];
const bottomColors: Palette = [
  0x1f242d, 0x2b3240, 0x3a3f4a, 0x4b3a2f, 0x262f3a,
];
const stencils: readonly PedestrianStencil[] = ["jacket", "coat", "dress"];

function pick<T>(values: readonly T[], random: () => number): T {
  return values[
    Math.min(values.length - 1, Math.floor(random() * values.length))
  ];
}

/**
 * Builds one stable look from the shared city palette. Different looks share
 * colours deliberately: the variety should read as a crowd, not a paint store.
 */
export function pedestrianAppearance(
  random: () => number,
): PedestrianAppearance {
  return {
    stencil: pick(stencils, random),
    hair: pick(hairColors, random),
    skin: pick(skinColors, random),
    top: pick(topColors, random),
    accent: pick(accentColors, random),
    bottom: pick(bottomColors, random),
    dark: 0x1f242d,
  };
}

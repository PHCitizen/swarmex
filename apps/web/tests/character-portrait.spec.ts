import { expect, test } from "@playwright/test";
import { characterPortrait } from "../src/game/character/character-art";

for (const name of ["Mira", "Orin", "Sable", "Tess", "Ward"]) {
  test(`${name}'s dialogue ID resolves to the same sprite used in the game`, () => {
    const gamePortrait = characterPortrait(name);
    expect(gamePortrait).toBeDefined();
    expect(characterPortrait(name.toLowerCase())).toEqual(gamePortrait);
  });
}

test("unknown speakers do not receive another character's sprite", () => {
  expect(characterPortrait("orchestrator")).toBeUndefined();
  expect(characterPortrait("__proto__")).toBeUndefined();
});

import type { Position } from "../building";

export const characterNames = ["Mira", "Orin", "Sable"] as const;
export type CharacterName = (typeof characterNames)[number];

type CharacterState = Readonly<{
  name: CharacterName;
  position: Position;
  activity: "idle";
}>;

export class Character {
  readonly state: CharacterState;

  constructor(name: CharacterName, position: Position) {
    this.state = { name, position, activity: "idle" };
  }
}

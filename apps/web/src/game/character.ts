import type { Position } from "./building";

export type CharacterName = "Mira" | "Orin" | "Sable";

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

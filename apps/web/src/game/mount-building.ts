import Phaser from "phaser";
import { floorSize } from "./building";
import { drawCharacter } from "./character/character-art";
import { drawFloor } from "./floor-art";
import type { Game } from "./game";

// Render at higher density without changing logical floor coordinates.
const renderScale = 3;

export function mountBuilding(parent: HTMLElement, game: Game): () => void {
  const renderer = new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    width: floorSize.width * renderScale,
    height: floorSize.height * renderScale,
    pixelArt: true,
    scene: {
      create(this: Phaser.Scene) {
        this.cameras.main.setOrigin(0, 0).setZoom(renderScale);
        drawFloor(this, renderScale);

        const characters = this.add.graphics();
        for (const { state } of game.characters) {
          drawCharacter(characters, state.position, state.name);
        }
      },
    },
  });

  return () => renderer.destroy(true);
}

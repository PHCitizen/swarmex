import Phaser from "phaser";
import { floorSize } from "./building";
import { drawCharacter } from "./character/character-art";
import { drawFloor } from "./floor-art";
import type { Game } from "./game";

// Render at higher density without changing logical floor coordinates.
const renderScale = 3;

export function mountBuilding(
  parent: HTMLElement,
  game: Game,
  onReady: () => void,
): () => void {
  let graphics: Phaser.GameObjects.Graphics;
  let elapsedMs = 0;
  function render() {
    const stride = Math.floor(elapsedMs / 110) % 2 === 0 ? 1 : -1;
    graphics.clear();
    for (const { state } of game.characters) {
      drawCharacter(
        graphics,
        state.position,
        state.name,
        state.activity === "walking" ? stride : 0,
      );
    }
  }

  const renderer = new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    width: floorSize.width * renderScale,
    height: floorSize.height * renderScale,
    pixelArt: true,
    fps: { smoothStep: false },
    scene: {
      create(this: Phaser.Scene) {
        this.cameras.main.setOrigin(0, 0).setZoom(renderScale);
        drawFloor(this, renderScale);

        graphics = this.add.graphics();
        render();
        onReady();
      },
      update(_time: number, delta: number) {
        elapsedMs += delta;
        game.advance(delta);
        render();
      },
    },
  });

  return () => renderer.destroy(true);
}

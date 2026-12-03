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
  let bubbles: Phaser.GameObjects.Text[];
  let elapsedMs = 0;
  function render() {
    const stride = Math.floor(elapsedMs / 110) % 2 === 0 ? 1 : -1;
    graphics.clear();
    game.characters.forEach(({ state }, index) => {
      drawCharacter(
        graphics,
        state.position,
        state.name,
        state.activity === "walking" ? stride : 0,
      );
      const bubble = bubbles[index];
      bubble.setVisible(state.speech !== null);
      if (state.speech === null) return;
      if (bubble.text !== state.speech) bubble.setText(state.speech);

      const x = Math.round(state.position.x);
      const y = Math.round(state.position.y) - 23;
      const halfWidth = bubble.width / 2;
      bubble.setPosition(
        Phaser.Math.Clamp(x, halfWidth, floorSize.width - halfWidth),
        y,
      );
      graphics
        .fillStyle(0xfff2cf)
        .fillTriangle(x - 3, y - 1, x + 3, y - 1, x, y + 3);
    });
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
        bubbles = game.characters.map(() =>
          this.add
            .text(0, 0, "", {
              fontFamily: "monospace",
              fontSize: "9px",
              resolution: renderScale,
              color: "#241b25",
              backgroundColor: "#fff2cf",
              padding: { x: 4, y: 3 },
              wordWrap: { width: 104, useAdvancedWrap: true },
            })
            .setOrigin(0.5, 1),
        );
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

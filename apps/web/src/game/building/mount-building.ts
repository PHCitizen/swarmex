import Phaser from "phaser";
import {
  characterSpriteBounds,
  drawCharacter,
} from "../character/character-art";
import type { Game } from "../game";
import { areaContains, floorSize } from "./building";
import { blockedFloorAreas } from "./building-navigation";
import { drawFloor } from "./floor-art";

// Render at higher density without changing logical floor coordinates.
const renderScale = 3;

export function mountBuilding(
  parent: HTMLElement,
  game: Game,
  onReady: () => void,
  showObstacles?: () => boolean,
): () => void {
  let graphics: Phaser.GameObjects.Graphics;
  let obstacleOverlay: Phaser.GameObjects.Graphics | undefined;
  let bubbles: Phaser.GameObjects.Text[];
  let nameLabel: Phaser.GameObjects.Text;
  let elapsedMs = 0;
  const worldPointer = new Phaser.Math.Vector2();

  function render(scene: Phaser.Scene) {
    const showOverlay = showObstacles?.() ?? false;
    if (showOverlay && !obstacleOverlay) {
      obstacleOverlay = scene.add
        .graphics()
        .setDepth(1)
        .fillStyle(0xff4b62, 0.32);
      for (const { x, y, width, height } of blockedFloorAreas()) {
        obstacleOverlay.fillRect(x, y, width, height);
      }
    }
    obstacleOverlay?.setVisible(showOverlay);

    const mouse = scene.input.mousePointer;
    const mouseOverCanvas = scene.input.manager.isOver;
    if (mouseOverCanvas) {
      scene.cameras.main.getWorldPoint(mouse.x, mouse.y, worldPointer);
    }
    nameLabel.setVisible(false);
    const stride = Math.floor(elapsedMs / 110) % 2 === 0 ? 1 : -1;
    graphics.clear();
    game.characters.forEach(({ state }, index) => {
      drawCharacter(
        graphics,
        state.position,
        state.name,
        state.activity === "walking" ? stride : 0,
      );
      if (mouseOverCanvas) {
        const bounds = characterSpriteBounds(state.position, state.name);
        if (areaContains(bounds, worldPointer)) {
          // Place the label beside the sprite so it doesn't cover the next desk's Character.
          nameLabel
            .setText(state.name)
            .setPosition(
              bounds.x + bounds.width + 2,
              bounds.y + bounds.height / 2,
            )
            .setVisible(true);
        }
      }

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

        graphics = this.add.graphics().setDepth(2);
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
            .setOrigin(0.5, 1)
            .setDepth(3),
        );
        nameLabel = this.add
          .text(0, 0, "", {
            fontFamily: "monospace",
            fontSize: "10px",
            resolution: renderScale,
            color: "#fff2cf",
            backgroundColor: "#241b25",
            padding: { x: 4, y: 2 },
          })
          .setOrigin(0, 0.5)
          .setDepth(4);
        render(this);
        onReady();
      },
      update(this: Phaser.Scene, _time: number, delta: number) {
        elapsedMs += delta;
        game.advance(delta);
        render(this);
      },
    },
  });

  return () => renderer.destroy(true);
}

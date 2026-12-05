import Phaser from "phaser";
import type { PortfolioView } from "../../treasury/portfolio-session";
import { vaultTooltip } from "../../treasury/vault-tooltip";
import {
  characterSpriteBounds,
  drawCharacter,
} from "../character/character-art";
import type { Game } from "../game";
import { mailbox } from "../news/city-layout";
import { drawCityGround, drawNewsCity } from "../news/news-art";
import { deliveryVisibleMs } from "../news/news-city";
import { areaContains, type Position, vault, worldSize } from "./building";
import { blockedFloorAreas } from "./building-navigation";
import { drawFloor, drawFloorApproach } from "./floor-art";
import { type FloorView, fitFloor, floorPointAt } from "./floor-view";

const textResolution = 3;

function canvasSize(parent: HTMLElement) {
  const density = Math.min(window.devicePixelRatio, 2);
  return {
    width: Math.max(1, Math.round(parent.clientWidth * density)),
    height: Math.max(1, Math.round(parent.clientHeight * density)),
  };
}

export function mountBuilding(
  parent: HTMLElement,
  game: Game,
  onReady: () => void,
  readView: () => FloorView,
  showObstacles?: () => boolean,
  treasury?: () => PortfolioView,
): () => void {
  let graphics: Phaser.GameObjects.Graphics;
  let obstacleOverlay: Phaser.GameObjects.Graphics | undefined;
  let bubbles: Phaser.GameObjects.Text[];
  let nameLabel: Phaser.GameObjects.Text;
  let vaultLabel: Phaser.GameObjects.Text;
  let deliveryLabel: Phaser.GameObjects.Text;
  let elapsedMs = 0;
  let extendApproach: ReturnType<typeof drawFloorApproach>;
  let resizeObserver: ResizeObserver | undefined;
  const pointerListeners = new AbortController();
  let mouse: Position | undefined;
  let disposed = false;

  function trackMouse(event: PointerEvent) {
    mouse =
      event.pointerType === "mouse" && event.buttons === 0
        ? { x: event.clientX, y: event.clientY }
        : undefined;
  }

  function render(scene: Phaser.Scene) {
    const view = readView();
    const camera = scene.cameras.main;
    const fit = fitFloor(camera);
    const zoom = fit.scale * view.zoom;
    const origin = floorPointAt(view, { x: 0, y: 0 });
    const x = origin.x - fit.x / zoom;
    const y = origin.y - fit.y / zoom;
    const worldWidth = camera.width / zoom;
    const worldHeight = camera.height / zoom;
    camera.setZoom(zoom).setScroll(x, y);
    extendApproach({ x, y, width: worldWidth, height: worldHeight });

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

    let worldPointer: Position | undefined;
    if (mouse) {
      const { left, top, width, height } =
        scene.game.canvas.getBoundingClientRect();
      if (width && height) {
        worldPointer = {
          x: x + ((mouse.x - left) / width) * worldWidth,
          y: y + ((mouse.y - top) / height) * worldHeight,
        };
      }
    }
    nameLabel.setVisible(false);
    const stride = Math.floor(elapsedMs / 110) % 2 === 0 ? 1 : -1;
    graphics.clear();
    const treasuryView = treasury?.();
    const portfolio = treasuryView?.portfolio;
    vaultLabel.setVisible(false);
    if (treasuryView && worldPointer && areaContains(vault, worldPointer)) {
      const text = vaultTooltip(treasuryView);
      if (vaultLabel.text !== text) vaultLabel.setText(text);
      vaultLabel.setVisible(true);
    }
    // Bound the artwork for large balances.
    if (portfolio) {
      for (
        let i = 0;
        i < Number(portfolio.diamonds > 6n ? 6n : portfolio.diamonds);
        i++
      ) {
        const x = vault.x + 10 + (i % 3) * 7;
        const y = vault.y + 20 + Math.floor(i / 3) * 8;
        graphics
          .fillStyle(0x8eeafa)
          .fillTriangle(x - 3, y, x + 3, y, x, y + 5)
          .fillStyle(0xe0fbff)
          .fillTriangle(x - 3, y, x + 3, y, x, y - 3);
      }
      for (let i = 0; i < Number(portfolio.goldBars); i++) {
        const x = vault.x + 7 + (i % 3) * 7;
        const y = vault.y + 40 + Math.floor(i / 3) * 6;
        graphics
          .fillStyle(0xb57531)
          .fillRect(x, y, 6, 4)
          .fillStyle(0xffce65)
          .fillRect(x + 1, y - 1, 5, 3);
      }
    }
    game.characters.forEach(({ state }, index) => {
      drawCharacter(
        graphics,
        state.position,
        state.name,
        state.activity === "walking" ? stride : 0,
      );
      if (worldPointer) {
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
        Phaser.Math.Clamp(x, halfWidth, worldSize.width - halfWidth),
        y,
      );
      graphics
        .fillStyle(0xfff2cf)
        .fillTriangle(x - 3, y - 1, x + 3, y - 1, x, y + 3);
    });

    drawNewsCity(graphics, game.news.snapshot, elapsedMs);
    const delivered = game.news.delivered;
    if (delivered) {
      const title =
        delivered.title.length > 72
          ? `${delivered.title.slice(0, 69)}...`
          : delivered.title;
      const text = `${delivered.displayName}: ${title}`;
      if (deliveryLabel.text !== text) deliveryLabel.setText(text);
      const fade = Math.max(
        0,
        Math.min(1, (deliveryVisibleMs - delivered.ageMs) / 1_200),
      );
      deliveryLabel.setAlpha(fade).setVisible(fade > 0);
    } else {
      deliveryLabel.setVisible(false);
    }
  }

  const renderer = new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    ...canvasSize(parent),
    pixelArt: true,
    transparent: true,
    input: { mouse: false, touch: false, keyboard: false },
    fps: { smoothStep: false },
    scene: {
      create(this: Phaser.Scene) {
        const canvas = this.game.canvas;
        const options = { signal: pointerListeners.signal };
        canvas.addEventListener("pointerenter", trackMouse, options);
        canvas.addEventListener("pointermove", trackMouse, options);
        canvas.addEventListener("pointerdown", trackMouse, options);
        canvas.addEventListener(
          "pointerleave",
          () => {
            mouse = undefined;
          },
          options,
        );
        resizeObserver = new ResizeObserver(() => {
          // A queued callback can arrive after the scene is torn down.
          if (disposed) return;
          const { width, height } = canvasSize(parent);
          if (canvas.width !== width || canvas.height !== height) {
            this.scale.resize(width, height);
          }
        });
        resizeObserver.observe(parent);
        this.cameras.main.setOrigin(0, 0);
        extendApproach = drawFloorApproach(this);
        drawFloor(this);
        drawCityGround(this);

        graphics = this.add.graphics().setDepth(2);
        bubbles = game.characters.map(() =>
          this.add
            .text(0, 0, "", {
              fontFamily: "monospace",
              fontSize: "9px",
              resolution: textResolution,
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
            resolution: textResolution,
            color: "#fff2cf",
            backgroundColor: "#241b25",
            padding: { x: 4, y: 2 },
          })
          .setOrigin(0, 0.5)
          .setDepth(4);
        vaultLabel = this.add
          .text(vault.x + vault.width + 4, vault.y + vault.height / 2, "", {
            fontFamily: "monospace",
            fontSize: "9px",
            resolution: textResolution,
            color: "#fff2cf",
            backgroundColor: "#241b25",
            padding: { x: 5, y: 4 },
            wordWrap: { width: 180, useAdvancedWrap: true },
          })
          .setOrigin(0, 0.5)
          .setDepth(5);
        deliveryLabel = this.add
          .text(mailbox.x - 6, mailbox.y - 2, "", {
            fontFamily: "monospace",
            fontSize: "10px",
            resolution: textResolution,
            color: "#f4e6c9",
            backgroundColor: "#172530",
            padding: { x: 5, y: 4 },
            wordWrap: { width: 168, useAdvancedWrap: true },
          })
          .setOrigin(1, 1)
          .setDepth(5)
          .setVisible(false);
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

  return () => {
    disposed = true;
    resizeObserver?.disconnect();
    pointerListeners.abort();
    // Phaser defers destruction until the next frame. Detach before a remount.
    renderer.canvas?.remove();
    renderer.destroy(true);
  };
}

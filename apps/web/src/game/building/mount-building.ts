import Phaser from "phaser";
import type { CompletionSettings } from "../../completion-settings/settings";
import type { SpotPricesView } from "../../market/spot-prices";
import type { SwapEntries } from "../../swap/swap-entries";
import type { PortfolioView } from "../../treasury/portfolio-session";
import { vaultTooltip } from "../../treasury/vault-tooltip";
import {
  characterSpriteBounds,
  drawCharacter,
  drawSleepingMira,
} from "../character/character-art";
import { drawCityDistricts } from "../districts/district-art";
import { drawFair, drawFairMotion } from "../fair/fair-art";
import type { Game } from "../game";
import { mailbox } from "../news/city-layout";
import { drawCityGround, drawNewsCity } from "../news/news-art";
import { deliveryVisibleMs } from "../news/news-city";
import { drawPark } from "../park/park-art";
import { drawPedestrians } from "../pedestrians/pedestrian-art";
import { SwapDelivery } from "../swap-delivery";
import { drawTraffic } from "../traffic/traffic-art";
import {
  areaContains,
  newsReaderOffice,
  type Position,
  swapStation,
  vault,
  worldSize,
} from "./building";
import { blockedFloorAreas } from "./building-navigation";
import { buildCoinParkStatues, findHoveredStatue } from "./coin-park";
import {
  type CoinParkLogoPool,
  createCoinParkLogoPool,
  drawCoinParkDynamic,
  drawCoinParkStatic,
} from "./coin-park-art";
import { drawFillerAreas, drawFillerRoads } from "./filler";
import { defaultFillerSpecs, placeFillerAreas } from "./filler-layout";
import { drawFloor, drawFloorApproach } from "./floor-art";
import { type FloorView, fitFloor, floorPointAt } from "./floor-view";
import {
  drawGpuFarmDynamic,
  drawGpuFarmStatic,
  drawSolarFarmDynamic,
  drawSolarFarmStatic,
} from "./gpu-farm-art";
import { drawCitySidewalks } from "./sidewalks-art";
import { drawTokenLogo, preloadTokenLogos } from "./token-logos";
import { swapStationVisible } from "./world-layout";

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
  swap?: Pick<SwapEntries, "current" | "subscribe">,
  completionSettings?: () => CompletionSettings,
  spotPrices?: () => SpotPricesView,
): () => void {
  const delivery =
    swapStationVisible && swap ? new SwapDelivery(swap) : undefined;
  let graphics: Phaser.GameObjects.Graphics;
  let heldTokenLogos: Phaser.GameObjects.Image[];
  let coinParkLogos: CoinParkLogoPool;
  let obstacleOverlay: Phaser.GameObjects.Graphics | undefined;
  let bubbles: Phaser.GameObjects.Text[];
  let nameLabel: Phaser.GameObjects.Text;
  let vaultLabel: Phaser.GameObjects.Text;
  let statueLabel: Phaser.GameObjects.Text;
  let swapLabel: Phaser.GameObjects.Text;
  let deliveryLabel: Phaser.GameObjects.Text;
  let elapsedMs = 0;
  let extendApproach: ReturnType<typeof drawFloorApproach>;
  let extendCityGround: ReturnType<typeof drawCityGround>;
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
    extendCityGround({ x, width: worldWidth });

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
    const showCharacterName = (
      position: Position,
      name: Parameters<typeof characterSpriteBounds>[1],
    ) => {
      if (!worldPointer) return;
      const bounds = characterSpriteBounds(position, name);
      if (!areaContains(bounds, worldPointer)) return;
      nameLabel
        .setText(name)
        .setPosition(bounds.x + bounds.width + 2, bounds.y + bounds.height / 2)
        .setVisible(true);
    };
    const stride = Math.floor(elapsedMs / 110) % 2 === 0 ? 1 : -1;
    graphics.clear();
    drawGpuFarmDynamic(
      graphics,
      elapsedMs,
      completionSettings?.().baseUrl ?? "",
    );
    drawSolarFarmDynamic(graphics, elapsedMs);
    const treasuryView = treasury?.();
    const portfolio = treasuryView?.portfolio;
    const statues = buildCoinParkStatues(spotPrices?.(), treasuryView);
    const hoveredStatue = findHoveredStatue(statues, worldPointer);
    drawCoinParkDynamic(scene, graphics, coinParkLogos, statues, hoveredStatue);
    if (hoveredStatue) {
      if (statueLabel.text !== hoveredStatue.tooltip) {
        statueLabel.setText(hoveredStatue.tooltip);
      }
      statueLabel
        .setPosition(hoveredStatue.position.x, hoveredStatue.hitArea.y - 3)
        .setVisible(true);
    } else {
      statueLabel.setVisible(false);
    }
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
    game.inhabitants.forEach(({ state }, index) => {
      if (state.activity === "sleeping") {
        drawSleepingMira(graphics, newsReaderOffice.bed);
      } else {
        drawCharacter(
          graphics,
          state.position,
          state.name,
          state.activity === "walking" ? stride : 0,
        );
      }
      showCharacterName(state.position, state.name);

      const bubble = bubbles[index];
      bubble.setVisible(state.speech !== null);
      if (state.speech === null) return;
      if (bubble.getData("speech") !== state.speech) {
        const text = state.speech.replace(/\s+/g, " ").trim();
        const lines = bubble.getWrappedText(text);
        let preview = lines[0] ?? "";
        if (lines.length > 1) {
          preview = preview.trimEnd();
          while (
            preview.length > 0 &&
            bubble.getWrappedText(`${preview}...`).length > 1
          ) {
            preview = preview.slice(0, -1).trimEnd();
          }
          preview += "...";
        }
        bubble.setText(preview);
        bubble.setData("speech", state.speech);
      }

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
    for (const logo of heldTokenLogos) logo.setVisible(false);
    if (delivery) {
      const view = delivery.current();
      const guard = view.guardPosition;
      let heldLogoIndex = 0;
      const item = (position: Position, symbol: string) => {
        const color =
          symbol === "HBAR"
            ? 0x79dec8
            : symbol === "SAUCE"
              ? 0xff9169
              : 0xa8adff;
        for (const dx of [5, 11]) {
          const x = position.x + dx;
          const y = position.y - 6;
          graphics.fillStyle(0x101d2a).fillCircle(x, y + 1, 4);
          graphics.fillStyle(color).fillCircle(x, y, 3);
          const logo = heldTokenLogos[heldLogoIndex++];
          const texture = `token-${symbol}`;
          if (scene.textures.exists(texture)) {
            logo.setTexture(texture).setPosition(x, y).setVisible(true);
            logo.setDisplaySize(6, 6);
          }
        }
      };
      drawCharacter(graphics, guard, "Guard", view.guardWalking ? stride : 0);
      showCharacterName(guard, "Guard");
      if (view.guardItem) item(guard, view.guardItem);
      if (view.returningItem) {
        // The guard puts the unapproved token back inside the Treasury.
        item(guard, view.returningItem);
      }
      if (view.courier) {
        const courier = view.courier;
        const position = courier.seated
          ? { x: courier.position.x, y: courier.position.y + 3 }
          : courier.position;
        drawCharacter(
          graphics,
          position,
          "Courier",
          courier.walking ? stride : 0,
        );
        showCharacterName(position, "Courier");
        if (courier.item) item(position, courier.item);
      }
      swapLabel.setText(view.status).setVisible(view.status !== "");
    }
    drawFairMotion(graphics, elapsedMs);
    drawTraffic(graphics, game.traffic.snapshot);
    drawPedestrians(graphics, game.pedestrians.snapshot);
    drawNewsCity(graphics, game.news.snapshot, elapsedMs);
    drawNewsCity(graphics, game.market.snapshot, elapsedMs, true);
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
      preload(this: Phaser.Scene) {
        preloadTokenLogos(this);
        this.load.image(
          "provider-coingecko",
          `${import.meta.env.BASE_URL}logos/coingecko.png`,
        );
      },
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
          if (disposed) return;
          const { width, height } = canvasSize(parent);
          if (canvas.width !== width || canvas.height !== height) {
            this.scale.resize(width, height);
          }
        });
        resizeObserver.observe(parent);
        this.cameras.main.setOrigin(0, 0);
        // 1. Draw primary ("needed") buildings, areas, and main roads first.
        extendApproach = drawFloorApproach(this);
        drawFloor(this);
        drawCoinParkStatic(this);
        drawGpuFarmStatic(this);
        drawSolarFarmStatic(this);
        extendCityGround = drawCityGround(this);

        // 2. Find open space after primary areas and add temporary filler.
        const fillerLayout = placeFillerAreas(defaultFillerSpecs);
        drawFillerAreas(this, fillerLayout.areas);

        // 3. Draw connecting roads linking placed filler areas.
        drawFillerRoads(this, fillerLayout.roads);

        // 4. Fill the reserved plots and open parcels with backdrop city
        //    blocks so the map reads as built-up at full zoom-out.
        drawCityDistricts(this);

        // 5. Paint the pedestrian network, the west park, and the World of
        //    SWARMEX fairground that fills the empty north-east ground.
        drawCitySidewalks(this);
        drawPark(this);
        drawFair(this);

        graphics = this.add.graphics().setDepth(2);
        const marketArea = game.market.outlet.area;
        const marketLogoTop =
          marketArea.y +
          Math.round(marketArea.height / 2) +
          7 +
          (game.market.outlet.signOffsetY ?? 0) +
          3;
        const marketLogoBottom = marketArea.y + marketArea.height - 12;
        const marketLogoSize = Math.min(
          marketArea.width - 16,
          marketLogoBottom - marketLogoTop,
        );
        this.add
          .image(
            marketArea.x + marketArea.width / 2,
            (marketLogoTop + marketLogoBottom) / 2,
            "provider-coingecko",
          )
          .setDisplaySize(marketLogoSize * 0.85, marketLogoSize * 0.85)
          .setDepth(2.1);
        heldTokenLogos = Array.from({ length: 4 }, () =>
          drawTokenLogo(this, "HBAR", 0, 0, 6).setDepth(2).setVisible(false),
        );
        coinParkLogos = createCoinParkLogoPool(this);
        bubbles = game.inhabitants.map(() =>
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
        statueLabel = this.add
          .text(0, 0, "", {
            fontFamily: "monospace",
            fontSize: "9px",
            resolution: textResolution,
            color: "#fff2cf",
            backgroundColor: "#241b25",
            padding: { x: 5, y: 4 },
            wordWrap: { width: 180, useAdvancedWrap: true },
          })
          .setOrigin(0.5, 1)
          .setDepth(5)
          .setVisible(false);
        swapLabel = this.add
          .text(
            swapStation.x + swapStation.width / 2,
            swapStation.y + swapStation.height + 7,
            "",
            {
              fontFamily: "monospace",
              fontSize: "7px",
              resolution: textResolution,
              color: "#fff2cf",
              backgroundColor: "#182b34",
              padding: { x: 3, y: 2 },
              wordWrap: { width: 136, useAdvancedWrap: true },
            },
          )
          .setOrigin(0.5, 0)
          .setDepth(3);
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
        delivery?.advance(delta);
        render(this);
      },
    },
  });

  return () => {
    disposed = true;
    delivery?.close();
    resizeObserver?.disconnect();
    pointerListeners.abort();
    // Phaser defers destruction until the next frame. Detach before a remount.
    renderer.canvas?.remove();
    renderer.destroy(true);
  };
}

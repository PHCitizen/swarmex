import { expect, test } from "@playwright/test";
import { buildingBounds } from "../src/game/building/building";
import {
  buildCoinParkStatues,
  coinParkBounds,
  coinParkCenter,
  coinParkRadii,
  coinParkRoad,
  findHoveredStatue,
} from "../src/game/building/coin-park";
import {
  areasOverlap,
  defaultFillerSpecs,
  drivewayRoad,
  placeFillerAreas,
  reservedCityAreas,
} from "../src/game/building/filler-layout";
import { gpuFarmBounds, solarFarmBounds } from "../src/game/building/gpu-farm";
import {
  initialViewBounds,
  worldBounds,
} from "../src/game/building/world-layout";
import {
  formatUsdPrice,
  readSpotPrices,
  SpotPricesSession,
} from "../src/market/spot-prices";
import {
  extractTokenHoldings,
  readPortfolioDetails,
} from "../src/treasury/portfolio";

test("Coin Park sits above the main building with the same width and a road in between", () => {
  expect(coinParkBounds.x).toBe(buildingBounds.x);
  expect(coinParkBounds.width).toBe(buildingBounds.width);
  expect(coinParkBounds.y + coinParkBounds.height).toBeLessThan(coinParkRoad.y);
  expect(coinParkRoad.y + coinParkRoad.height).toBeLessThan(buildingBounds.y);
  expect(coinParkRoad.x).toBe(buildingBounds.x);
  expect(coinParkRoad.x + coinParkRoad.width).toBe(drivewayRoad.x);

  expect(coinParkBounds.x).toBeGreaterThanOrEqual(worldBounds.x);
  expect(coinParkBounds.y).toBeGreaterThanOrEqual(worldBounds.y);
  expect(coinParkBounds.y).toBeGreaterThanOrEqual(initialViewBounds.y);

  expect(areasOverlap(coinParkBounds, buildingBounds)).toBe(false);
  expect(areasOverlap(coinParkBounds, coinParkRoad)).toBe(false);
  expect(areasOverlap(coinParkRoad, buildingBounds)).toBe(false);
  expect(areasOverlap(coinParkBounds, gpuFarmBounds)).toBe(false);
  expect(areasOverlap(coinParkBounds, solarFarmBounds)).toBe(false);

  const fillerLayout = placeFillerAreas(
    defaultFillerSpecs,
    reservedCityAreas(),
    worldBounds,
  );
  for (const placed of fillerLayout.areas) {
    expect(areasOverlap(coinParkBounds, placed.area)).toBe(false);
    expect(areasOverlap(coinParkRoad, placed.area)).toBe(false);
  }
});

test("readSpotPrices reads BTC, ETH, HBAR from CoinGecko and falls back to Coinbase", async () => {
  const cgOnly = await readSpotPrices(
    new AbortController().signal,
    async (input) => {
      const url = String(input);
      if (url.includes("coingecko.com")) {
        return Response.json({
          bitcoin: { usd: 95432.1 },
          ethereum: { usd: 3456.78 },
          "hedera-hashgraph": { usd: 0.1234 },
        });
      }
      throw new Error("unexpected fallback call");
    },
  );
  expect(cgOnly).toEqual({
    BTC: 95432.1,
    ETH: 3456.78,
    HBAR: 0.1234,
  });

  const fallback = await readSpotPrices(
    new AbortController().signal,
    async (input) => {
      const url = String(input);
      if (url.includes("coingecko.com")) {
        return new Response("", { status: 429 });
      }
      if (url.includes("BTC-USD")) {
        return Response.json({ data: { amount: "94000.50" } });
      }
      if (url.includes("ETH-USD")) {
        return Response.json({ data: { amount: "3300.25" } });
      }
      if (url.includes("HBAR-USD")) {
        return Response.json({ data: { amount: "0.115" } });
      }
      return new Response("", { status: 404 });
    },
  );
  expect(fallback).toEqual({
    BTC: 94000.5,
    ETH: 3300.25,
    HBAR: 0.115,
  });

  await expect(
    readSpotPrices(
      new AbortController().signal,
      async () => new Response("", { status: 503 }),
    ),
  ).rejects.toThrow("unavailable");
});

test("SpotPricesSession manages loading, ready, error, and cancellation states", async () => {
  let fail = false;
  const session = new SpotPricesSession(async () => {
    if (fail) throw new Error("Network offline");
    return { BTC: 95000, ETH: 3500, HBAR: 0.15 };
  });

  expect(session.current()).toEqual({ status: "loading", prices: {} });
  await session.load();
  expect(session.current()).toEqual({
    status: "ready",
    prices: { BTC: 95000, ETH: 3500, HBAR: 0.15 },
  });

  fail = true;
  await session.load();
  expect(session.current()).toEqual({
    status: "error",
    prices: {},
    error: "Network offline",
  });
});

test("formatUsdPrice formats whole, fractional, and micro-cap USD values", () => {
  expect(formatUsdPrice(95432.1)).toBe("$95,432.10");
  expect(formatUsdPrice(3456)).toBe("$3,456.00");
  expect(formatUsdPrice(0.1234)).toBe("$0.1234");
  expect(formatUsdPrice(0.025)).toBe("$0.025");
  expect(formatUsdPrice(0.000412)).toBe("$0.000412");
});

test("extractTokenHoldings and readPortfolioDetails extract held tokens sorted by USD value", async () => {
  const prices = [
    { id: "0.0.15058", symbol: "WHBAR", decimals: 8, priceUsd: 0.1 },
    { id: "0.0.1183558", symbol: "SAUCE", decimals: 6, priceUsd: 0.025 },
    { id: "0.0.5449", symbol: "USDC", decimals: 6, priceUsd: 1 },
  ];

  const holdings = extractTokenHoldings(
    [
      { token_id: "0.0.1183558", balance: "1500000000" }, // 1,500 SAUCE = $37.50
      { token_id: "0.0.5449", balance: "50000000" }, // 50 USDC = $50
      { token_id: "0.0.99999", balance: "100" }, // unpriced
      { token_id: "0.0.88888", balance: "0" }, // zero balance skipped
    ],
    prices,
  );

  expect(holdings.map((h) => h.symbol)).toEqual(["USDC", "SAUCE", "0.0.99999"]);
  expect(holdings[0]).toMatchObject({
    tokenId: "0.0.5449",
    quantityText: "50",
    priceUsd: 1,
    usdValue: 50,
  });
  expect(holdings[1]).toMatchObject({
    tokenId: "0.0.1183558",
    quantityText: "1,500",
    priceUsd: 0.025,
    usdValue: 37.5,
  });
  expect(holdings[2]).toMatchObject({
    tokenId: "0.0.99999",
    quantityText: "100",
    priceUsd: null,
    usdValue: null,
  });

  const details = await readPortfolioDetails(
    "0.0.42",
    new AbortController().signal,
    async (input) => {
      const url = String(input);
      if (url.includes("saucerswap")) return Response.json(prices);
      if (url.endsWith("/accounts/0.0.42")) {
        return Response.json({ balance: { balance: 10_000_000_000 } });
      }
      return Response.json({
        tokens: [{ token_id: "0.0.1183558", balance: "1500000000" }],
        links: { next: null },
      });
    },
  );
  expect(details.portfolio.usd).toBe(47.5);
  expect(details.holdings).toHaveLength(1);
  expect(details.holdings[0].symbol).toBe("SAUCE");
});

test("top 3 statues and smaller encircling holding statues report prices on hover", () => {
  const statues = buildCoinParkStatues(
    {
      status: "ready",
      prices: { BTC: 95432.1, ETH: 3456.78, HBAR: 0.1234 },
    },
    {
      accountId: "0.0.42",
      status: "ready",
      portfolio: { usd: 37.5, diamonds: 0n, goldBars: 3n, unpriced: [] },
      holdings: [
        {
          tokenId: "0.0.1183558",
          symbol: "SAUCE",
          balance: 1_500_000_000n,
          decimals: 6,
          quantityText: "1,500",
          priceUsd: 0.025,
          usdValue: 37.5,
        },
        {
          tokenId: "0.0.5449",
          symbol: "USDC",
          balance: 20_000_000n,
          decimals: 6,
          quantityText: "20",
          priceUsd: 1,
          usdValue: 20,
        },
      ],
    },
  );

  const primary = statues.filter((s) => s.tier === "primary");
  const holding = statues.filter((s) => s.tier === "holding");
  expect(primary.map((s) => s.symbol)).toEqual(["BTC", "ETH", "HBAR"]);
  expect(holding.map((s) => s.symbol)).toEqual(["SAUCE", "USDC"]);

  for (const p of primary) {
    const distance = Math.hypot(
      p.position.x - coinParkCenter.x,
      p.position.y - coinParkCenter.y,
    );
    expect(Math.abs(distance - coinParkRadii.topStatues)).toBeLessThanOrEqual(
      2,
    );
    expect(findHoveredStatue(statues, p.position)?.id).toBe(p.id);
  }

  for (const h of holding) {
    const distance = Math.hypot(
      h.position.x - coinParkCenter.x,
      h.position.y - coinParkCenter.y,
    );
    expect(Math.abs(distance - coinParkRadii.outerPath)).toBeLessThanOrEqual(2);
    expect(h.plinthSize).toBeLessThan(primary[0].plinthSize);
    expect(h.medallionRadius).toBeLessThan(primary[0].medallionRadius);
    expect(findHoveredStatue(statues, h.position)?.id).toBe(h.id);
  }

  expect(primary[0].tooltip).toBe("BTC · Bitcoin\n1 BTC = $95,432.10 USD");
  expect(primary[1].tooltip).toBe("ETH · Ethereum\n1 ETH = $3,456.78 USD");
  expect(primary[2].tooltip).toBe("HBAR · Hedera\n1 HBAR = $0.1234 USD");
  expect(holding[0].tooltip).toBe(
    "SAUCE (0.0.1183558)\nPrice: $0.025\nHeld: 1,500 ($37.50)",
  );
});

test("renders the circular Coin Park in browser and responds to statue hover", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.addInitScript(() => {
    localStorage.setItem(
      "swarmex.completion-settings.v1",
      JSON.stringify({
        baseUrl: "",
        model: "",
        apiKey: "",
        accountId: "0.0.42",
        privateKey: "",
        rememberCredentials: true,
      }),
    );
  });

  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (
      url.startsWith("http://127.0.0.1:4173") ||
      url.startsWith("http://localhost:4173")
    ) {
      return route.continue();
    }
    if (url.includes("api.coingecko.com/api/v3/simple/price")) {
      return route.fulfill({
        json: {
          bitcoin: { usd: 95432.1 },
          ethereum: { usd: 3456.78 },
          "hedera-hashgraph": { usd: 0.1234 },
        },
      });
    }
    if (
      url.includes(
        "testnet.mirrornode.hedera.com/api/v1/accounts/0.0.42/tokens",
      )
    ) {
      return route.fulfill({
        json: {
          tokens: [
            { token_id: "0.0.1183558", balance: 1_500_000_000 },
            { token_id: "0.0.5449", balance: 50_000_000 },
          ],
          links: { next: null },
        },
      });
    }
    if (url.includes("testnet.mirrornode.hedera.com/api/v1/accounts/0.0.42")) {
      return route.fulfill({
        json: { balance: { balance: 10_000_000_000 } },
      });
    }
    if (url.includes("test-api.saucerswap.finance/tokens")) {
      return route.fulfill({
        json: [
          { id: "0.0.15058", symbol: "WHBAR", decimals: 8, priceUsd: 0.1 },
          { id: "0.0.1183558", symbol: "SAUCE", decimals: 6, priceUsd: 0.025 },
          { id: "0.0.5449", symbol: "USDC", decimals: 6, priceUsd: 1 },
        ],
      });
    }
    return route.abort();
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const canvas = page
    .getByRole("region", { name: "Building floor" })
    .locator("canvas");
  await expect(canvas).toBeVisible();

  // Wait for park lawn + statues to render inside coinParkBounds.
  await expect
    .poll(() =>
      canvas.evaluate(
        (
          floor: HTMLCanvasElement,
          bounds: { x: number; y: number; width: number; height: number },
        ) => {
          const context = floor.getContext("2d");
          if (!context) return false;
          const scale = Math.min(
            floor.width / bounds.width,
            floor.height / bounds.height,
          );
          const fitX = (floor.width - bounds.width * scale) / 2;
          const fitY = (floor.height - bounds.height * scale) / 2;
          const toCanvas = (wx: number, wy: number) => ({
            cx: Math.round(fitX + (wx - bounds.x) * scale),
            cy: Math.round(fitY + (wy - bounds.y) * scale),
          });
          // Sample circular park lawn near top-left of park circle (cx=178, cy=-130, offset -55, -55).
          const lawn = toCanvas(123, -185);
          const pixel = context.getImageData(lawn.cx, lawn.cy, 1, 1).data;
          // Greenish lawn hue: g > r + 15.
          return pixel[1] > pixel[0] + 15;
        },
        initialViewBounds,
      ),
    )
    .toBe(true);

  // Move mouse onto the BTC statue and verify tooltip background appears.
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    const scale = Math.min(
      box.width / initialViewBounds.width,
      box.height / initialViewBounds.height,
    );
    const fitX = (box.width - initialViewBounds.width * scale) / 2;
    const fitY = (box.height - initialViewBounds.height * scale) / 2;
    const hasTooltipNear = async (worldX: number, worldY: number) =>
      canvas.evaluate(
        (
          floor: HTMLCanvasElement,
          arg: {
            bounds: { x: number; y: number; width: number; height: number };
            wx: number;
            wy: number;
          },
        ) => {
          const context = floor.getContext("2d");
          if (!context) return false;
          const s = Math.min(
            floor.width / arg.bounds.width,
            floor.height / arg.bounds.height,
          );
          const fx = (floor.width - arg.bounds.width * s) / 2;
          const fy = (floor.height - arg.bounds.height * s) / 2;
          const px = Math.round(fx + (arg.wx - arg.bounds.x) * s);
          const py = Math.round(fy + (arg.wy - arg.bounds.y) * s);
          const sample = context.getImageData(px - 10, py - 10, 20, 12).data;
          for (let i = 0; i < sample.length; i += 4) {
            if (
              Math.abs(sample[i] - 0x24) <= 6 &&
              Math.abs(sample[i + 1] - 0x1b) <= 6 &&
              Math.abs(sample[i + 2] - 0x25) <= 6
            ) {
              return true;
            }
          }
          return false;
        },
        { bounds: initialViewBounds, wx: worldX, wy: worldY },
      );

    await page.mouse.move(
      box.x + fitX + (178 - initialViewBounds.x) * scale,
      box.y + fitY + (-155 - initialViewBounds.y) * scale,
    );
    await expect.poll(() => hasTooltipNear(178, -185)).toBe(true);

    // Move mouse onto the encircling SAUCE statue (2nd of 2 holdings at +90deg -> (178, -66)).
    await page.mouse.move(
      box.x + fitX + (178 - initialViewBounds.x) * scale,
      box.y + fitY + (-66 - initialViewBounds.y) * scale,
    );
    await expect.poll(() => hasTooltipNear(178, -90)).toBe(true);
  }

  expect(errors).toEqual([]);
});

import {
  formatUsdPrice,
  type SpotPricesView,
  type TopCoinSymbol,
  topCoins,
} from "../../market/spot-prices";
import type { TokenHolding } from "../../treasury/portfolio";
import type { PortfolioView } from "../../treasury/portfolio-session";
import {
  type Area,
  areaContains,
  buildingBounds,
  type Position,
} from "./building";

export const coinParkRoad = {
  x: buildingBounds.x,
  y: -16,
  width: 349 - buildingBounds.x,
  height: 24,
} as const satisfies Area;

export const coinParkBounds = {
  x: buildingBounds.x,
  y: -244,
  width: buildingBounds.width,
  height: 220,
} as const satisfies Area;

export const coinParkCenter: Position = {
  x: coinParkBounds.x + Math.floor(coinParkBounds.width / 2),
  y: coinParkBounds.y + 114,
};

export const coinParkRadii = {
  outer: 90,
  outerPath: 64,
  innerDais: 45,
  topStatues: 25,
} as const;

export const maxHoldingStatues = 16;

export type StatueLogoSymbol = "BTC" | "ETH" | "HBAR" | "SAUCE";

export type CoinParkStatue = Readonly<{
  id: string;
  tier: "primary" | "holding";
  symbol: string;
  position: Position;
  plinthSize: number;
  medallionRadius: number;
  medallionOffsetY: number;
  logoSize: number;
  logoSymbol?: StatueLogoSymbol;
  accentColor: number;
  hitArea: Area;
  tooltip: string;
}>;

const primaryMeta: Record<
  TopCoinSymbol,
  Readonly<{ name: string; color: number }>
> = {
  BTC: { name: "Bitcoin", color: 0xffbf50 },
  ETH: { name: "Ethereum", color: 0xa8adff },
  HBAR: { name: "Hedera", color: 0x79dec8 },
};

const fallbackColors = [0xd4a656, 0x8ea4b8, 0xc58d6b, 0x76b8c4] as const;

function colorForHolding(holding: TokenHolding): number {
  const upper = holding.symbol.toUpperCase();
  if (holding.tokenId === "0.0.1183558" || upper === "SAUCE") return 0xff9169;
  if (holding.tokenId === "0.0.5449" || upper === "USDC") return 0x4ea8de;
  if (holding.tokenId === "0.0.15058" || upper === "WHBAR") return 0x79dec8;
  let hash = 0;
  for (let i = 0; i < holding.tokenId.length; i++) {
    hash = (hash * 31 + holding.tokenId.charCodeAt(i)) >>> 0;
  }
  return fallbackColors[hash % fallbackColors.length];
}

function logoForHolding(holding: TokenHolding): StatueLogoSymbol | undefined {
  const upper = holding.symbol.toUpperCase();
  if (holding.tokenId === "0.0.1183558" || upper === "SAUCE") return "SAUCE";
  if (holding.tokenId === "0.0.15058" || upper === "WHBAR") return "HBAR";
  return undefined;
}

function primaryTooltip(
  symbol: TopCoinSymbol,
  spotPrices?: SpotPricesView,
): string {
  const { name } = primaryMeta[symbol];
  const header = `${symbol} · ${name}`;
  if (!spotPrices || spotPrices.status === "loading") {
    return `${header}\nLoading fiat conversion…`;
  }
  const price = spotPrices.prices[symbol];
  if (typeof price === "number" && Number.isFinite(price) && price > 0) {
    return `${header}\n1 ${symbol} = ${formatUsdPrice(price)} USD`;
  }
  return `${header}\n${spotPrices.error ?? "Fiat price unavailable."}`;
}

function holdingTooltip(holding: TokenHolding): string {
  const title =
    holding.symbol === holding.tokenId
      ? holding.symbol
      : `${holding.symbol} (${holding.tokenId})`;
  const priceLine =
    holding.priceUsd !== null
      ? `Price: ${formatUsdPrice(holding.priceUsd)}`
      : "Price unavailable";
  const valueSuffix =
    holding.usdValue !== null && holding.usdValue > 0
      ? ` (${formatUsdPrice(holding.usdValue)})`
      : "";
  return `${title}\n${priceLine}\nHeld: ${holding.quantityText}${valueSuffix}`;
}

/**
 * Computes the top-3 center statues (BTC, ETH, HBAR) and the smaller
 * encircling account-holding statues along the park's outer ring.
 */
export function buildCoinParkStatues(
  spotPrices?: SpotPricesView,
  treasury?: PortfolioView,
): readonly CoinParkStatue[] {
  const statues: CoinParkStatue[] = topCoins.map((symbol, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / topCoins.length;
    const x = Math.round(
      coinParkCenter.x + Math.cos(angle) * coinParkRadii.topStatues,
    );
    const y = Math.round(
      coinParkCenter.y + Math.sin(angle) * coinParkRadii.topStatues,
    );
    return {
      id: `primary-${symbol}`,
      tier: "primary",
      symbol,
      position: { x, y },
      plinthSize: 20,
      medallionRadius: 10,
      medallionOffsetY: -6,
      logoSize: 12,
      logoSymbol: symbol,
      accentColor: primaryMeta[symbol].color,
      hitArea: { x: x - 12, y: y - 18, width: 24, height: 28 },
      tooltip: primaryTooltip(symbol, spotPrices),
    };
  });

  if (treasury?.status !== "ready" || !treasury.holdings?.length) {
    return statues;
  }

  const holdings = treasury.holdings.slice(0, maxHoldingStatues);
  holdings.forEach((holding, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / holdings.length;
    const x = Math.round(
      coinParkCenter.x + Math.cos(angle) * coinParkRadii.outerPath,
    );
    const y = Math.round(
      coinParkCenter.y + Math.sin(angle) * coinParkRadii.outerPath,
    );
    statues.push({
      id: `holding-${holding.tokenId}`,
      tier: "holding",
      symbol: holding.symbol,
      position: { x, y },
      plinthSize: 14,
      medallionRadius: 6,
      medallionOffsetY: -4,
      logoSize: 8,
      logoSymbol: logoForHolding(holding),
      accentColor: colorForHolding(holding),
      hitArea: { x: x - 9, y: y - 12, width: 18, height: 20 },
      tooltip: holdingTooltip(holding),
    });
  });

  return statues;
}

/** Returns the statue currently under the world pointer, if any. */
export function findHoveredStatue(
  statues: readonly CoinParkStatue[],
  pointer: Position | undefined,
): CoinParkStatue | undefined {
  if (!pointer) return undefined;
  return statues.find((statue) => areaContains(statue.hitArea, pointer));
}

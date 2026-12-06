import * as t from "@sinclair/typebox";

export const councilWatchlist = ["BTC", "ETH", "HBAR"] as const;
export const councilMarketPath = "/api/council/market";
export const councilMarketSchema = t.Object({
  observedAt: t.Number(),
  assets: t.Array(
    t.Object({
      ticker: t.String(),
      bid: t.Number({ exclusiveMinimum: 0 }),
      ask: t.Number({ exclusiveMinimum: 0 }),
      observedAt: t.Number(),
      quantityStep: t.Number({ exclusiveMinimum: 0 }),
      volume24h: t.Number({ minimum: 0 }),
      open24h: t.Number({ exclusiveMinimum: 0 }),
      price: t.Number({ exclusiveMinimum: 0 }),
      closes: t.Array(
        t.Object({ at: t.Number(), price: t.Number({ exclusiveMinimum: 0 }) }),
      ),
      fundamentals: t.Union([
        t.Null(),
        t.Object({
          marketCapUsd: t.Number({ exclusiveMinimum: 0 }),
          circulatingSupply: t.Number({ minimum: 0 }),
          totalSupply: t.Union([t.Number({ minimum: 0 }), t.Null()]),
          observedAt: t.Number(),
          source: t.Literal("coingecko"),
        }),
      ]),
    }),
  ),
});
export type CouncilMarket = t.Static<typeof councilMarketSchema>;

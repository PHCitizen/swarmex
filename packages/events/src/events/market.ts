import * as t from "@sinclair/typebox";

/** A browser request for CoinGecko prices or a shared market snapshot. */
export const eventValidation = t.Object({
  type: t.Literal("market:requested"),
  provider: t.Literal("coingecko"),
});
export type Events = t.Static<typeof eventValidation>;

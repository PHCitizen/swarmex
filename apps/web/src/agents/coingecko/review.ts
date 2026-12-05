import {
  type MarketSnapshot,
  marketSnapshotMaxAgeMs,
  marketSnapshotPath,
} from "@swarmex/market-data";
import { readTestnetBalances } from "../../wallet/testnet-balances";
import { decideWallet } from "./decision-report";

export const reviewDisclosure =
  "CoinGecko review: your configured model provider may receive token names or IDs, quantities, calculated decisions, and market references, but not your selected account ID, signing key, or raw price history.";

type SelectedAccount = Readonly<{
  current: () => { accountId: string };
  subscribe: (listener: () => void) => () => void;
}>;

const unavailable = "CoinGecko market data is unavailable.";

export function createCoinGeckoReview(
  selected: SelectedAccount,
  {
    request = fetch,
    now = Date.now,
  }: { request?: typeof fetch; now?: () => number } = {},
) {
  return {
    open() {
      const { accountId } = selected.current();
      if (!accountId)
        throw new Error(
          "Select a Hedera testnet account before reviewing your wallet.",
        );
      const cancel = new AbortController();
      const stop = selected.subscribe(() => {
        if (selected.current().accountId !== accountId) {
          cancel.abort(
            new Error(
              "The selected account changed during the CoinGecko review. Request a new review.",
            ),
          );
        }
      });
      const assertCurrent = () => cancel.signal.throwIfAborted();
      let result: ReturnType<typeof run> | undefined;
      async function readMarket(): Promise<MarketSnapshot> {
        try {
          const response = await request(marketSnapshotPath, {
            signal: AbortSignal.any([
              cancel.signal,
              AbortSignal.timeout(35_000),
            ]),
          });
          if (!response.ok) throw new Error(unavailable);
          const snapshot = (await response.json()) as MarketSnapshot;
          const at = Date.parse(snapshot.observedAt);
          const age = now() - at;
          if (
            !Number.isFinite(age) ||
            age > marketSnapshotMaxAgeMs ||
            age < -60_000 ||
            new Date(at).toISOString() !== snapshot.observedAt
          )
            throw new Error(unavailable);
          return snapshot;
        } catch {
          throw new Error(unavailable);
        }
      }
      async function run() {
        try {
          assertCurrent();
          const [wallet, market] = await Promise.all([
            readTestnetBalances(accountId, cancel.signal, request).catch(() => {
              throw new Error(
                "Could not read balances for the selected Hedera testnet account.",
              );
            }),
            readMarket(),
          ]);
          assertCurrent();
          return {
            ...decideWallet(market, wallet),
            stale: market.stale,
          };
        } catch (error) {
          assertCurrent();
          throw error;
        }
      }
      return {
        assertCurrent,
        run() {
          result ??= run();
          return result;
        },
        close() {
          stop();
          cancel.abort();
        },
      };
    },
  };
}

export type CoinGeckoReview = ReturnType<typeof createCoinGeckoReview>;
export type CoinGeckoReviewRun = ReturnType<CoinGeckoReview["open"]>;

export function createChatCoinGeckoReviewHandler(review: CoinGeckoReviewRun) {
  return async () => {
    const report = await review.run();
    review.assertCurrent();
    return JSON.stringify(report);
  };
}

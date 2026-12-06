import {
  type MarketSnapshot,
  marketSnapshotMaxAgeMs,
  marketSnapshotPath,
} from "@swarmex/market-data";
import { readTestnetBalances } from "../../wallet/testnet-balances";
import { decideWallet } from "./decision-report";
import { openReviewMemory } from "./review-memory";

export const reviewDisclosure =
  "Your model provider may receive token names or IDs, quantities, calculated decisions, market references, and review notes read from this browser. The reviewer can save short notes locally for the selected account even when credential storage is off. The review does not send the account ID from Settings, the signing key, the note namespace, or raw price history to your model provider.";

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
    storage,
    onMarketRequest,
  }: {
    request?: typeof fetch;
    now?: () => number;
    storage?: Parameters<typeof openReviewMemory>[3];
    onMarketRequest?: () => void;
  } = {},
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
      let observedAt: string | undefined;
      function assertMarketAge(timestamp: string) {
        const at = Date.parse(timestamp);
        const age = now() - at;
        if (
          !Number.isFinite(age) ||
          age > marketSnapshotMaxAgeMs ||
          age < -60_000 ||
          new Date(at).toISOString() !== timestamp
        )
          throw new Error(unavailable);
      }
      function assertPublishable() {
        assertCurrent();
        if (!observedAt) throw new Error(unavailable);
        assertMarketAge(observedAt);
      }
      async function readMarket(): Promise<MarketSnapshot> {
        try {
          assertCurrent();
          onMarketRequest?.();
          const response = await request(marketSnapshotPath, {
            signal: AbortSignal.any([
              cancel.signal,
              AbortSignal.timeout(35_000),
            ]),
          });
          if (!response.ok) throw new Error(unavailable);
          const snapshot = (await response.json()) as MarketSnapshot;
          assertMarketAge(snapshot.observedAt);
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
          observedAt = market.observedAt;
          assertPublishable();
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
        assertPublishable,
        signal: cancel.signal,
        memory: openReviewMemory(
          "coingecko",
          accountId,
          assertCurrent,
          storage,
        ),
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

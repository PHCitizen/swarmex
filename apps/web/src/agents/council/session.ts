import {
  type CouncilMarket,
  councilWatchlist,
} from "@swarmex/market-data/council";
import type { AppEvent } from "../../app-event";
import type { ChatCompletion } from "../../game/completion/chat-completion";
import { AiCouncil } from "./council";
import { type CouncilJournal, openCouncilJournal } from "./journal";
import { readCouncilMarket } from "./market";
import { PaperBroker } from "./paper-broker";
import {
  type CouncilPreferences,
  CouncilPreferencesStore,
} from "./preferences";
import { PaperStudy } from "./study";

export type PaperCouncilSession = Awaited<
  ReturnType<typeof createPaperCouncilSession>
>;

/** Composition seam: network facts and persistence are injected, not model tools. */
export async function createPaperCouncilSession({
  events,
  completion,
  journal,
  preferences,
  readMarket,
  now = Date.now,
}: {
  events: Pick<AppEvent, "addEventListener" | "dispatchEvent">;
  completion: ChatCompletion;
  journal: CouncilJournal;
  preferences: CouncilPreferencesStore;
  readMarket: () => Promise<CouncilMarket>;
  now?: () => number;
}) {
  const broker = new PaperBroker(journal, now);
  const study = new PaperStudy(journal, now);
  let closed = false;
  let pending: Promise<CouncilMarket> | undefined;
  let council: AiCouncil;
  const refresh = (): Promise<CouncilMarket> => {
    if (closed) return Promise.reject(new Error("Paper council is closed."));
    pending ??= (async () => {
      try {
        const snapshot = await readMarket();
        if (closed) throw new Error("Paper council is closed.");
        if (
          snapshot.assets.length !== councilWatchlist.length ||
          !councilWatchlist.every((ticker) =>
            snapshot.assets.some((a) => a.ticker === ticker),
          )
        )
          throw new Error("Incomplete market watchlist.");
        council.markPaperQuotes(snapshot.assets);
        study.mark(snapshot.assets);
        await journal.flush?.();
        return snapshot;
      } catch {
        if (!closed) council.marketUnavailable();
        throw new Error("Council market update failed.");
      } finally {
        pending = undefined;
      }
    })();
    return pending;
  };
  council = new AiCouncil({
    completion,
    journal,
    broker,
    now,
    preferences: preferences.current,
    requireNewsConfirmation: true,
    requireApproval: true,
    readContext: async (signal) => {
      const market = await refresh();
      const dates =
        signal.newsItems?.map((item) => Date.parse(item.publishedAt ?? "")) ??
        [];
      const publishedAt =
        dates.length && dates.every(Number.isFinite)
          ? Math.min(...dates)
          : null;
      const costs = preferences.current();
      return {
        watchlist: councilWatchlist,
        publishedAt,
        newsStatus: "UNCONFIRMED",
        market,
        account: broker.account(),
        quotes: market.assets,
        costs: { feeBps: costs.feeBps, slippageBps: costs.slippageBps },
      };
    },
    onAnalyst: (signal, analyst, context) =>
      study.consider(
        signal,
        analyst,
        context,
        preferences.current().modelCostPerCallUsd,
      ),
  });
  const configure = (value: CouncilPreferences) => {
    const prior = preferences.current();
    const costChange =
      value.feeBps !== prior.feeBps || value.slippageBps !== prior.slippageBps;
    const accounts = [broker, study.single, study.hold];
    if (
      costChange &&
      accounts.some((account) => {
        const s = account.current();
        return s.positions.length || s.orders.length;
      })
    )
      throw new Error(
        "Execution costs cannot change while any strategy has open exposure.",
      );
    preferences.save(value);
    journal.append({
      at: now(),
      signalId: "settings",
      kind: "settings",
      data: value,
    });
    if (costChange)
      for (const account of accounts)
        account.configureCosts(value.feeBps, value.slippageBps);
  };
  // Cost settings are session assumptions; restored accounts retain the same
  // assumptions. Never silently change an open position's execution model.
  for (const account of [broker, study.single, study.hold]) {
    const s = account.current();
    const p = preferences.current();
    if (s.feeBps !== p.feeBps || s.slippageBps !== p.slippageBps) {
      if (s.positions.length || s.orders.length)
        throw new Error("Paper cost assumptions do not match saved positions.");
      account.configureCosts(p.feeBps, p.slippageBps);
    }
  }
  await journal.flush?.();
  const disconnect = council.connect(events);
  return {
    council,
    preferences,
    configure,
    refresh,
    report: () => ({
      mode: "paper",
      assumptions: preferences.current(),
      warning:
        "Quote-touch full fills, estimated model costs, no funding/borrow costs. Open equity is marked to bid/ask; future exit fees are not deducted. Analyst-only baseline shares Scout-selected news and uses fixed 5% stop, 10% target, 24h hold. This is not proof of an edge.",
      strategies: study.report(broker),
    }),
    async close() {
      if (closed) return;
      closed = true;
      disconnect();
      await journal.flush?.();
    },
  };
}

/** One account writer across tabs, with a durable IndexedDB journal. */
export function openPaperCouncilSession({
  events,
  completion,
  signal,
}: {
  events: Pick<AppEvent, "addEventListener" | "dispatchEvent">;
  completion: ChatCompletion;
  signal: AbortSignal;
}): Promise<PaperCouncilSession> {
  return new Promise((resolve, reject) => {
    if (!navigator.locks) {
      reject(
        new Error("Paper trading requires localhost or HTTPS and Web Locks."),
      );
      return;
    }
    void navigator.locks
      .request(
        "swarmex:paper-council:v2",
        {
          mode: "exclusive",
          signal: AbortSignal.any([signal, AbortSignal.timeout(5_000)]),
        },
        async () => {
          let journal: CouncilJournal | undefined;
          let session: PaperCouncilSession | undefined;
          const released = new Promise<void>((done) => {
            if (signal.aborted) done();
            else signal.addEventListener("abort", () => done(), { once: true });
          });
          try {
            signal.throwIfAborted();
            journal = await openCouncilJournal();
            signal.throwIfAborted();
            session = await createPaperCouncilSession({
              events,
              completion,
              journal,
              preferences: new CouncilPreferencesStore(localStorage),
              readMarket: () => readCouncilMarket(signal),
            });
            signal.throwIfAborted();
            void navigator.storage.persist().catch(() => false);
            resolve(session);
            await released;
          } catch (error) {
            reject(error);
          } finally {
            try {
              await session?.close();
            } finally {
              journal?.close?.();
            }
          }
        },
      )
      .catch(reject);
  });
}

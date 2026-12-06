import { createSaucerSwap } from "@swarmex/saucerswap";
import { lazy, StrictMode, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createCoinGeckoReview } from "./agents/coingecko/review";
import { startBrowserCompletionRuntime } from "./chat/browser-completion-runtime";
import { CouncilChat } from "./chat/council-chat";
import { CouncilChatSession } from "./chat/council-chat-session";
import { isCompleteSettings } from "./completion-settings/settings";
import { BuildingViewport } from "./game/building/building-viewport";
import { fittedFloorView } from "./game/building/floor-view";
import { mountBuilding } from "./game/building/mount-building";
import { EventChatCompletion } from "./game/completion/event-chat-completion";
import { SyntheticEventFeed } from "./game/events/event-feed";
import { startNewsStream } from "./game/news/news-stream";
import { mountGame } from "./game-session";
import { readMarketSnapshot } from "./market/read-market-snapshot";
import { readSpotPrices, SpotPricesSession } from "./market/spot-prices";
import { AppSettings } from "./settings/app-settings";
import { SettingsControl } from "./settings/settings-control";
import { SwapEntries } from "./swap/swap-entries";
import { PortfolioSession } from "./treasury/portfolio-session";
import { readTestnetBalances } from "./wallet/testnet-balances";
import { rememberEntry, shouldShowWelcome } from "./welcome/welcome-gate";
import { WelcomeScreen } from "./welcome/welcome-screen";
import "./style.css";

const DevDebugger = import.meta.env.DEV
  ? lazy(async () => {
      await import("./debugger/style.css");
      const { EventDebugger } = await import("./debugger/event-debugger");
      return { default: EventDebugger };
    })
  : null;

const ManualNewsPage = lazy(() => import("./manual-news/manual-news-page"));

function App() {
  const host = useRef<HTMLElement>(null);
  const floorView = useRef(fittedFloorView);
  const showObstacles = useRef(false);
  const [feed] = useState(() => new SyntheticEventFeed());
  const [settings] = useState(() => new AppSettings());
  const {
    completion: completionSettings,
    signing,
    council: councilSettings,
    tessMemoryReader,
    wardMemoryReader,
  } = settings;
  const [swap] = useState(
    () =>
      new SwapEntries({
        signing,
        autoSpend: settings.autoSpendPolicy,
      }),
  );
  const [councilQuoter] = useState(() =>
    createSaucerSwap({ network: "testnet" }),
  );
  const [treasury] = useState(() => new PortfolioSession());
  const [spotPrices] = useState(
    () =>
      new SpotPricesSession((signal) =>
        readSpotPrices(signal, fetch, () =>
          feed.dispatchEvent({
            type: "market:requested",
            provider: "coingecko",
          }),
        ),
      ),
  );
  const [ready, setReady] = useState(false);
  const [chat, setChat] = useState<CouncilChatSession | null>(null);
  // The front door is an overlay only: the city mounts exactly as before.
  const [welcome, setWelcome] = useState(() =>
    shouldShowWelcome(localStorage, window.location.search),
  );
  const [leavingWelcome, setLeavingWelcome] = useState(false);

  useEffect(() => {
    const restorePage = (event: PageTransitionEvent) => {
      if (event.persisted) {
        settings.restoreSigningKey();
        swap.resume();
      }
    };
    window.addEventListener("pagehide", swap.leavePage);
    window.addEventListener("pageshow", restorePage);
    return () => {
      window.removeEventListener("pagehide", swap.leavePage);
      window.removeEventListener("pageshow", restorePage);
      swap.dispose();
    };
  }, [settings, swap]);

  useEffect(() => {
    let accountId: string | undefined;
    const sync = () => {
      const next = signing.current().accountId;
      if (next === accountId) return;
      accountId = next;
      void treasury.load(next);
    };
    const unsubscribe = signing.subscribe(sync);
    sync();
    const refresh = window.setInterval(() => {
      if (accountId) void treasury.load(accountId);
    }, 60_000);
    return () => {
      unsubscribe();
      window.clearInterval(refresh);
      treasury.cancel();
    };
  }, [signing, treasury]);

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;

    const completion = new EventChatCompletion(feed);
    const chatSession = new CouncilChatSession(feed, completion);
    setChat(chatSession);
    const stopRuntime = startBrowserCompletionRuntime({
      events: feed,
      settings: () => completionSettings.current(),
      swap,
      councilMemory: settings,
      coingeckoReview: createCoinGeckoReview(signing, {
        onMarketRequest: () =>
          feed.dispatchEvent({
            type: "market:requested",
            provider: "coingecko",
          }),
      }),
    });
    let disposed = false;
    let stopNewsStream: (() => void) | undefined;
    const disposeGame = mountGame(
      feed,
      (game, onReady) =>
        mountBuilding(
          parent,
          game,
          onReady,
          () => floorView.current,
          import.meta.env.DEV ? () => showObstacles.current : undefined,
          treasury.current,
          swap,
          completionSettings.current,
          spotPrices.current,
        ),
      () => {
        if (disposed) return;
        stopNewsStream = startNewsStream(feed);
        void spotPrices.load();
        if (import.meta.env.DEV) setReady(true);
      },
      {
        completion,
        readMarketSnapshot,
        selectedWallet: {
          current: () => ({ accountId: signing.current().accountId }),
          subscribe: signing.subscribe,
        },
        readWalletBalances: readTestnetBalances,
        quoteSwap: (request) => councilQuoter.quoteSwap(request),
        tessMemory: tessMemoryReader,
        wardMemory: wardMemoryReader,
        onWardReview: (review) => {
          swap.addWardReview(review);
        },
        isCompletionConfigured: () =>
          isCompleteSettings(completionSettings.current()),
        newsReaderCooldownMs: () =>
          councilSettings.current().sleepSeconds * 1_000,
      },
    );

    return () => {
      disposed = true;
      stopNewsStream?.();
      chatSession.close();
      disposeGame();
      stopRuntime();
      completion.close();
      setReady(false);
    };
  }, [
    feed,
    completionSettings,
    councilSettings,
    tessMemoryReader,
    wardMemoryReader,
    councilQuoter,
    signing,
    treasury,
    swap,
    spotPrices,
    settings,
  ]);

  // The first load runs when the scene and event feed are ready.
  useEffect(() => {
    const refresh = window.setInterval(() => {
      void spotPrices.load();
    }, 60_000);
    return () => {
      window.clearInterval(refresh);
      spotPrices.cancel();
    };
  }, [spotPrices]);

  const exploreCity = () => {
    rememberEntry(localStorage, window.location.search);
    setLeavingWelcome(true);
  };

  useEffect(() => {
    if (!leavingWelcome) return;
    const handover = window.setTimeout(() => setWelcome(false), 620);
    return () => window.clearTimeout(handover);
  }, [leavingWelcome]);

  return (
    <main className={welcome ? "welcome-open" : undefined}>
      <div className="app-controls">
        {DevDebugger && (
          <Suspense fallback={null}>
            <DevDebugger
              signing={signing}
              feed={feed}
              ready={ready}
              onShowObstacles={(show) => {
                showObstacles.current = show;
              }}
            />
          </Suspense>
        )}
        <SettingsControl settings={settings} />
      </div>
      <BuildingViewport host={host} view={floorView} />
      {chat && (
        <CouncilChat session={chat} settings={completionSettings} swap={swap} />
      )}
      {welcome && (
        <WelcomeScreen leaving={leavingWelcome} onExplore={exploreCity} />
      )}
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

createRoot(root).render(
  <StrictMode>
    {window.location.pathname.replace(/\/$/, "") === "/manual-news" ? (
      <Suspense fallback={null}>
        <ManualNewsPage />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);

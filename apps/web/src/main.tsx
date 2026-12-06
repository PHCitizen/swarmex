import { lazy, StrictMode, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createCoinGeckoReview } from "./agents/coingecko/review";
import type { AiCouncil } from "./agents/council/council";
import { CouncilControl } from "./agents/council/council-control";
import {
  openPaperCouncilSession,
  type PaperCouncilSession,
} from "./agents/council/session";
import { startBrowserCompletionRuntime } from "./chat/browser-completion-runtime";
import { CouncilChat } from "./chat/council-chat";
import { CouncilChatSession } from "./chat/council-chat-session";
import { isCompleteSettings } from "./completion-settings/settings";
import { BuildingViewport } from "./game/building/building-viewport";
import { fittedFloorView } from "./game/building/floor-view";
import { mountBuilding } from "./game/building/mount-building";
import type { ChatCompletion } from "./game/completion/chat-completion";
import { EventChatCompletion } from "./game/completion/event-chat-completion";
import { SyntheticEventFeed } from "./game/events/event-feed";
import { startNewsStream } from "./game/news/news-stream";
import { mountGame } from "./game-session";
import { SpotPricesSession } from "./market/spot-prices";
import { AppSettings } from "./settings/app-settings";
import { SettingsControl } from "./settings/settings-control";
import { createSwapSession } from "./swap/swap-session";
import { PortfolioSession } from "./treasury/portfolio-session";
import "./style.css";

const DevDebugger = import.meta.env.DEV
  ? lazy(async () => {
      await import("./debugger/style.css");
      const { EventDebugger } = await import("./debugger/event-debugger");
      return { default: EventDebugger };
    })
  : null;

function App() {
  const host = useRef<HTMLElement>(null);
  const floorView = useRef(fittedFloorView);
  const showObstacles = useRef(false);
  const [feed] = useState(() => new SyntheticEventFeed());
  const [settings] = useState(() => new AppSettings());
  const { completion: completionSettings, signing } = settings;
  const [swap] = useState(() => createSwapSession({ signing }));
  const [treasury] = useState(() => new PortfolioSession());
  const [spotPrices] = useState(() => new SpotPricesSession());
  const [ready, setReady] = useState(false);
  const [chat, setChat] = useState<CouncilChatSession | null>(null);
  const [paperSession, setPaperSession] = useState<PaperCouncilSession | null>(
    null,
  );
  const [councilError, setCouncilError] = useState<string | null>(null);

  useEffect(() => {
    const restorePage = (event: PageTransitionEvent) => {
      if (event.persisted) settings.restoreSigningKey();
    };
    window.addEventListener("pagehide", swap.leavePage);
    window.addEventListener("pageshow", restorePage);
    return () => {
      window.removeEventListener("pagehide", swap.leavePage);
      window.removeEventListener("pageshow", restorePage);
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
    void spotPrices.load();
    const refresh = window.setInterval(() => {
      void spotPrices.load();
    }, 60_000);
    return () => {
      window.clearInterval(refresh);
      spotPrices.cancel();
    };
  }, [spotPrices]);

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;

    const completion = new EventChatCompletion(feed);
    let activeCouncil: AiCouncil | undefined;
    const newsCompletion: ChatCompletion = {
      createChatCompletion(messages, options) {
        if (!activeCouncil)
          return Promise.reject(new Error("Council is unavailable."));
        return activeCouncil.newsCompletion.createChatCompletion(
          messages,
          options,
        );
      },
    };
    const paperAbort = new AbortController();
    let paperPoll: ReturnType<typeof setInterval> | undefined;
    let disposed = false;
    void openPaperCouncilSession({
      events: feed,
      completion,
      signal: paperAbort.signal,
    })
      .then((session) => {
        if (disposed) return;
        activeCouncil = session.council;
        setPaperSession(session);
        setCouncilError(null);
        const refresh = () => {
          void session.refresh().catch(() => {});
        };
        refresh();
        paperPoll = setInterval(refresh, 30_000);
      })
      .catch(() => {
        if (!disposed)
          setCouncilError(
            "AI Council unavailable: check browser storage, HTTPS/localhost, and whether another tab owns the paper account.",
          );
      });
    const chatSession = new CouncilChatSession(feed, completion);
    setChat(chatSession);
    const stopRuntime = startBrowserCompletionRuntime({
      events: feed,
      settings: () => completionSettings.current(),
      swap,
      coingeckoReview: createCoinGeckoReview(signing),
    });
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
        if (import.meta.env.DEV) setReady(true);
      },
      {
        completion: newsCompletion,
        isCompletionConfigured: () =>
          !!activeCouncil &&
          activeCouncil.canReviewNews() &&
          isCompleteSettings(completionSettings.current()),
      },
    );

    return () => {
      disposed = true;
      stopNewsStream?.();
      clearInterval(paperPoll);
      paperAbort.abort();
      activeCouncil?.close();
      setPaperSession(null);
      chatSession.close();
      disposeGame();
      stopRuntime();
      completion.close();
      setReady(false);
    };
  }, [feed, completionSettings, signing, treasury, swap, spotPrices]);

  return (
    <main>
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
        {paperSession && <CouncilControl session={paperSession} />}
        {councilError && <p role="alert">{councilError}</p>}
      </div>
      <BuildingViewport host={host} view={floorView} />
      {chat && (
        <CouncilChat session={chat} settings={completionSettings} swap={swap} />
      )}
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

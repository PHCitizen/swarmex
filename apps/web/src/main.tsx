import { lazy, StrictMode, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { startBrowserCompletionRuntime } from "./chat/browser-completion-runtime";
import { CouncilChat } from "./chat/council-chat";
import { CouncilChatSession } from "./chat/council-chat-session";
import { CompletionSettingsStore } from "./completion-settings/settings";
import { mountDemo } from "./demo-session";
import { BuildingViewport } from "./game/building/building-viewport";
import { fittedFloorView } from "./game/building/floor-view";
import { mountBuilding } from "./game/building/mount-building";
import { EventChatCompletion } from "./game/completion/event-chat-completion";
import { SyntheticEventFeed } from "./game/events/event-feed";
import { SettingsControl } from "./settings/settings-control";
import { ChatSwapSession } from "./swap/chat-swap-session";
import { SigningSession } from "./swap-settings/signing-session";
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
  const [completionSettings] = useState(() => new CompletionSettingsStore());
  const [signing] = useState(() => new SigningSession());
  const [swap] = useState(() => new ChatSwapSession(signing));
  const [treasury] = useState(() => new PortfolioSession());
  const [runDemo, setRunDemo] = useState<(() => boolean) | null>(null);
  const [chat, setChat] = useState<CouncilChatSession | null>(null);

  useEffect(() => {
    const leavePage = () => swap.manual.leavePage();
    window.addEventListener("pagehide", leavePage);
    return () => {
      window.removeEventListener("pagehide", leavePage);
      leavePage();
    };
  }, [swap]);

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
    });
    const disposeDemo = mountDemo(
      feed,
      (game, onReady) =>
        mountBuilding(
          parent,
          game,
          onReady,
          () => floorView.current,
          import.meta.env.DEV ? () => showObstacles.current : undefined,
          treasury.current,
        ),
      (run) => {
        if (import.meta.env.DEV) setRunDemo(() => run);
      },
      undefined,
      completion,
    );

    return () => {
      chatSession.close();
      disposeDemo();
      stopRuntime();
      completion.close();
      setRunDemo(null);
    };
  }, [feed, completionSettings, treasury, swap]);

  return (
    <main>
      <div className="app-controls">
        {DevDebugger && (
          <Suspense fallback={null}>
            <DevDebugger
              signing={signing}
              feed={feed}
              runDemo={runDemo}
              onShowObstacles={(show) => {
                showObstacles.current = show;
              }}
            />
          </Suspense>
        )}
        <SettingsControl store={completionSettings} signing={signing} />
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

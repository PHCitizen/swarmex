import type { SwapRequest } from "@swarmex/saucerswap";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  createSwapSession,
  type SwapSession,
  type SwapSessionOptions,
} from "./swap-session";

export type UseSwapSessionOptions = Readonly<
  (
    | {
        session: SwapSession;
        signing?: never;
        client?: never;
        now?: never;
        autoRefreshMs?: never;
      }
    | (SwapSessionOptions & { session?: never })
  ) & {
    /** Optional declarative quote request; updates trigger re-quoting automatically. */
    request?: SwapRequest;
    /** Clear key & abort in-flight swap on pagehide (default: true). */
    manageLifecycle?: boolean;
  }
>;

/**
 * Headless React hook for swap quoting (with auto-update), human confirmation,
 * and execution. Callers supply their own UI.
 */
export function useSwapSession(options: UseSwapSessionOptions = {}) {
  const [ownedSession] = useState(
    () => options.session ?? createSwapSession(options),
  );
  const session = options.session ?? ownedSession;
  const manageLifecycle = options.manageLifecycle ?? true;

  const state = useSyncExternalStore(session.subscribe, session.current);

  useEffect(() => {
    session.start();
    function onPageHide() {
      session.leavePage();
    }
    if (manageLifecycle) {
      window.addEventListener("pagehide", onPageHide);
    }
    return () => {
      if (manageLifecycle) {
        window.removeEventListener("pagehide", onPageHide);
      }
      session.stop();
    };
  }, [session, manageLifecycle]);

  const hasRequestProp = "request" in options;
  const from = options.request?.from;
  const to = options.request?.to;
  const amount = options.request?.amount;
  const mode = options.request?.mode;
  const slippageBps = options.request?.slippageBps;
  const deadlineSeconds = options.request?.deadlineSeconds;

  useEffect(() => {
    if (!hasRequestProp) return;
    if (!from || !to || !amount) {
      session.clearQuote();
      return;
    }
    void session.quote({
      from,
      to,
      amount,
      mode,
      slippageBps,
      deadlineSeconds,
    });
  }, [
    session,
    hasRequestProp,
    from,
    to,
    amount,
    mode,
    slippageBps,
    deadlineSeconds,
  ]);

  return {
    ...state,
    session,
    quote: session.quote,
    clearQuote: session.clearQuote,
    confirm: session.confirm,
    cancelConfirmation: session.cancelConfirmation,
    execute: session.execute,
    setAccount: session.setAccount,
    setKey: session.setKey,
    clearKey: session.clearKey,
    leavePage: session.leavePage,
  };
}

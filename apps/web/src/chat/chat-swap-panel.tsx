import { useEffect, useSyncExternalStore } from "react";
import type { ChatSwapSession } from "../swap/chat-swap-session";
import { ManualSwapControls } from "../swap/manual-swap-controls";
import { SwapQuoteAmounts } from "../swap/swap-quote-amounts";

export function ChatSwapPanel({ session }: { session: ChatSwapSession }) {
  const state = useSyncExternalStore(
    session.quotes.subscribe,
    session.quotes.current,
  );
  const quote = state.status === "quoted" ? state.quote : undefined;
  useEffect(() => {
    if (!quote) return;
    const timer = setTimeout(
      () => session.quotes.refreshExpiry(),
      Math.max(0, Date.parse(quote.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [quote, session]);
  return (
    <section aria-label="Chat swap">
      {state.status === "loading" && <p>Fetching testnet quote…</p>}
      {state.status === "error" && <p>Quote unavailable: {state.message}</p>}
      {state.status === "expired" && (
        <p>Quote expired. Ask for a fresh quote.</p>
      )}
      {quote && (
        <>
          <h3>Hedera testnet swap</h3>
          <SwapQuoteAmounts quote={quote} />
          <p>Route: {quote.route.join(" → ")}</p>
          <p>USD means testnet USDC, not fiat dollars.</p>
          <p>Configure Swap Settings to enable review and confirmation.</p>
        </>
      )}
      <ManualSwapControls
        session={session.manual}
        quote={quote}
        maxFee={session.maxFee}
        manageLifecycle={false}
      />
    </section>
  );
}

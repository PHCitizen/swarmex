import { createSaucerSwap, type SwapRequest } from "@swarmex/saucerswap";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { ManualSwapControls } from "../swap/manual-swap-controls";
import { ManualSwapSession } from "../swap/manual-swap-session";
import { SwapQuoteAmounts } from "../swap/swap-quote-amounts";
import { SwapQuoteSession } from "../swap/swap-quote-session";
import type { SigningSession } from "../swap-settings/signing-session";

const client = createSaucerSwap({ network: "testnet" });
const assets = client.supportedAssets;
type Asset = (typeof assets)[number];
type Terms = {
  from: Asset;
  to: Asset;
  mode: NonNullable<SwapRequest["mode"]>;
  amount: string;
  slippage: string;
};

function assetFor(symbol: string) {
  return assets.find((asset) => asset.symbol === symbol);
}

export function SwapQuotePanel({ signing }: { signing: SigningSession }) {
  const id = useId();
  const [session] = useState(() => new SwapQuoteSession(client.quoteSwap));
  const state = useSyncExternalStore(session.subscribe, session.current);
  const [manualSwap] = useState(
    () =>
      new ManualSwapSession(
        () => {
          const current = session.current();
          return current.status === "quoted" ? current.quote : undefined;
        },
        client.executeQuotedSwap,
        Date.now,
        signing,
      ),
  );
  const [terms, setTerms] = useState<Terms>(() => {
    const from = assets.find((asset) => asset.native);
    const to = assets.find((asset) => asset.id !== from?.id);
    if (!from || !to) throw new Error("Missing testnet swap assets.");
    return { from, to, mode: "exact-in", amount: "", slippage: "" };
  });
  const targets = assets.filter(({ id }) => id !== terms.from.id);
  function editTerms(change: Partial<Terms>) {
    session.invalidate();
    setTerms((current) => ({ ...current, ...change }));
  }
  const quote = state.status === "quoted" ? state.quote : undefined;

  useEffect(() => {
    if (!quote) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function checkExpiry() {
      const remaining = session.refreshExpiry();
      if (remaining !== undefined) timer = setTimeout(checkExpiry, remaining);
    }
    checkExpiry();
    return () => clearTimeout(timer);
  }, [quote, session]);

  return (
    <section aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Swap · Hedera testnet</h3>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (session.current().status === "loading") return;
          void session.getQuote({
            from: terms.from.symbol,
            to: terms.to.symbol,
            mode: terms.mode,
            amount: terms.amount.trim(),
            slippageBps: terms.slippage.trim()
              ? Number(terms.slippage)
              : undefined,
          });
        }}
      >
        <div className="debugger-field">
          <label htmlFor={`${id}-mode`}>Quote mode</label>
          <select
            id={`${id}-mode`}
            value={terms.mode}
            onChange={(event) =>
              editTerms({
                mode:
                  event.target.value === "exact-out" ? "exact-out" : "exact-in",
              })
            }
          >
            <option value="exact-in">Exact input</option>
            <option value="exact-out">Exact output</option>
          </select>
        </div>
        <div className="debugger-field">
          <label htmlFor={`${id}-source`}>Spend asset</label>
          <select
            id={`${id}-source`}
            value={terms.from.symbol}
            onChange={(event) => {
              const from = assetFor(event.target.value);
              if (!from) return;
              // If the previous destination is no longer eligible, reverse the pair.
              editTerms({
                from,
                to: from.id === terms.to.id ? terms.from : terms.to,
              });
            }}
          >
            {assets.map(({ symbol }) => (
              <option key={symbol} value={symbol}>
                {symbol}
              </option>
            ))}
          </select>
        </div>
        <div className="debugger-field">
          <label htmlFor={`${id}-target`}>Receive asset</label>
          <select
            id={`${id}-target`}
            value={terms.to.symbol}
            onChange={(event) => {
              const to = assetFor(event.target.value);
              if (to) editTerms({ to });
            }}
          >
            {targets.map(({ symbol }) => (
              <option key={symbol} value={symbol}>
                {symbol}
              </option>
            ))}
          </select>
        </div>
        <div className="debugger-field">
          <label htmlFor={`${id}-amount`}>
            {terms.mode === "exact-in"
              ? `Amount to spend (${terms.from.symbol})`
              : `Amount to receive (${terms.to.symbol})`}
          </label>
          <input
            id={`${id}-amount`}
            inputMode="decimal"
            value={terms.amount}
            onChange={(event) => editTerms({ amount: event.target.value })}
          />
        </div>
        <div className="debugger-field">
          <label htmlFor={`${id}-slippage`}>Slippage (basis points)</label>
          <input
            id={`${id}-slippage`}
            inputMode="numeric"
            placeholder="50 (default)"
            value={terms.slippage}
            onChange={(event) => editTerms({ slippage: event.target.value })}
          />
        </div>
        <button type="submit" disabled={state.status === "loading"}>
          Get live quote
        </button>
      </form>
      <div aria-live="polite">
        {state.status === "loading" && <p>Fetching testnet quote…</p>}
        {state.status === "error" && <p>Quote unavailable: {state.message}</p>}
        {state.status === "expired" && <p>Quote expired. Get a fresh quote.</p>}
        {quote && (
          <>
            <SwapQuoteAmounts quote={quote} />
            <p>Route: {quote.route.join(" → ")}</p>
            <p>
              Expires at{" "}
              <time dateTime={quote.expiresAt}>
                {new Date(quote.expiresAt).toLocaleTimeString()}
              </time>
            </p>
          </>
        )}
      </div>
      <ManualSwapControls
        session={manualSwap}
        quote={quote}
        maxFee={client.maxTransactionFeeHbar}
      />
    </section>
  );
}

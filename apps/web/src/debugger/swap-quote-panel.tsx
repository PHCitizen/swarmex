import { createSaucerSwap } from "@swarmex/saucerswap";
import { useEffect, useId, useState } from "react";
import { SwapQuoteSession } from "./swap-quote-session";

const client = createSaucerSwap({ network: "testnet" });
const targets = client.supportedAssets.filter((asset) => !asset.native);

export function SwapQuotePanel() {
  const id = useId();
  const [session] = useState(() => new SwapQuoteSession(client.quoteSwap));
  const [state, setState] = useState(session.state);
  const [target, setTarget] = useState<
    (typeof targets)[number]["symbol"] | undefined
  >(targets[0]?.symbol);
  const [amount, setAmount] = useState("");
  const [slippage, setSlippage] = useState("");
  const quote = state.status === "quoted" ? state.quote : undefined;

  useEffect(() => {
    if (!quote) return;
    const timer = setTimeout(
      () => {
        session.expire();
        setState(session.state);
      },
      Math.max(0, Date.parse(quote.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [quote, session]);

  function invalidate() {
    session.invalidate();
    setState(session.state);
  }

  return (
    <section aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Swap · Hedera testnet</h3>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (!target || session.state.status === "loading") return;
          const pending = session.getQuote({
            from: "HBAR",
            to: target,
            amount: amount.trim(),
            slippageBps: slippage.trim() ? Number(slippage) : undefined,
          });
          setState(session.state);
          await pending;
          setState(session.state);
        }}
      >
        <div className="debugger-field">
          <label htmlFor={`${id}-amount`}>Amount to spend (HBAR)</label>
          <input
            id={`${id}-amount`}
            inputMode="decimal"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              invalidate();
            }}
          />
        </div>
        <div className="debugger-field">
          <label htmlFor={`${id}-target`}>Receive token</label>
          <select
            id={`${id}-target`}
            value={target}
            onChange={(event) => {
              setTarget(
                targets.find(({ symbol }) => symbol === event.target.value)
                  ?.symbol,
              );
              invalidate();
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
          <label htmlFor={`${id}-slippage`}>Slippage (basis points)</label>
          <input
            id={`${id}-slippage`}
            inputMode="numeric"
            placeholder="50 (default)"
            value={slippage}
            onChange={(event) => {
              setSlippage(event.target.value);
              invalidate();
            }}
          />
        </div>
        <button type="submit" disabled={state.status === "loading" || !target}>
          Get live quote
        </button>
      </form>
      <div aria-live="polite">
        {state.status === "loading" && <p>Fetching testnet quote…</p>}
        {state.status === "error" && <p>Quote unavailable: {state.message}</p>}
        {state.status === "expired" && <p>Quote expired. Get a fresh quote.</p>}
        {quote && (
          <>
            <p>
              Quoted output: {quote.amountOut} {quote.to}
            </p>
            <p>
              Minimum receive: {quote.minAmountOut} {quote.to}
            </p>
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
    </section>
  );
}

import type {
  SwapQuote,
  SwapRequest,
  SwapTransaction,
} from "@swarmex/saucerswap";
import { useId, useState } from "react";
import { useSwapSession } from "../swap/use-swap-session";
import type { SigningSession } from "../swap-settings/signing-session";

type Terms = {
  fromSymbol: SwapQuote["from"];
  toSymbol: SwapQuote["to"];
  mode: NonNullable<SwapRequest["mode"]>;
  amount: string;
  slippage: string;
};

const stepLabels: Record<SwapTransaction["step"], string> = {
  "associate-output": "Receiving-token association",
  "approve-router": "Router allowance approval",
  swap: "Swap",
};

function renderQuoteAmounts(quote: SwapQuote) {
  return quote.mode === "exact-out" ? (
    <>
      <p>
        Exact receive: {quote.amountOut} {quote.to}
      </p>
      <p>
        Quoted spend: {quote.amountIn} {quote.from}
      </p>
      <p>
        Maximum spend: {quote.maxAmountIn} {quote.from}
      </p>
    </>
  ) : (
    <>
      <p>
        Exact spend: {quote.amountIn} {quote.from}
      </p>
      <p>
        Quoted receive: {quote.amountOut} {quote.to}
      </p>
      <p>
        Minimum receive: {quote.minAmountOut} {quote.to}
      </p>
    </>
  );
}

export function SwapQuotePanel({ signing }: { signing: SigningSession }) {
  const id = useId();
  const swap = useSwapSession({ signing });
  const assets = swap.supportedAssets;

  const [terms, setTerms] = useState<Terms>(() => {
    const from = assets.find((asset) => asset.native);
    const to = assets.find((asset) => asset.id !== from?.id);
    if (!from || !to) throw new Error("Missing testnet swap assets.");
    return {
      fromSymbol: from.symbol,
      toSymbol: to.symbol,
      mode: "exact-in",
      amount: "",
      slippage: "",
    };
  });

  const fromAsset = assets.find((asset) => asset.symbol === terms.fromSymbol);
  const targets = assets.filter(({ id }) => id !== fromAsset?.id);

  function editTerms(change: Partial<Terms>) {
    swap.clearQuote();
    setTerms((current) => ({ ...current, ...change }));
  }

  const { quoteState, activeQuote, refreshing, confirmation, attempt } = swap;

  return (
    <section aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Swap · Hedera testnet</h3>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (quoteState.status === "loading") return;
          void swap.quote({
            from: terms.fromSymbol,
            to: terms.toSymbol,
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
            value={terms.fromSymbol}
            onChange={(event) => {
              const from = assets.find(
                (asset) => asset.symbol === event.target.value,
              );
              if (!from) return;
              // If the previous destination matches the new source, reverse the pair.
              editTerms({
                fromSymbol: from.symbol,
                toSymbol:
                  from.symbol === terms.toSymbol
                    ? terms.fromSymbol
                    : terms.toSymbol,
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
            value={terms.toSymbol}
            onChange={(event) => {
              const to = assets.find(
                (asset) => asset.symbol === event.target.value,
              );
              if (to) editTerms({ toSymbol: to.symbol });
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
              ? `Amount to spend (${terms.fromSymbol})`
              : `Amount to receive (${terms.toSymbol})`}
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
        <button type="submit" disabled={quoteState.status === "loading"}>
          Get live quote
        </button>
      </form>

      <div aria-live="polite">
        {quoteState.status === "loading" && <p>Fetching testnet quote…</p>}
        {quoteState.status === "error" && (
          <p>Quote unavailable: {quoteState.message}</p>
        )}
        {quoteState.status === "expired" && (
          <p>Quote expired. Get a fresh quote.</p>
        )}
        {activeQuote && (
          <>
            {renderQuoteAmounts(activeQuote)}
            <p>Route: {activeQuote.route.join(" → ")}</p>
            <p>
              Expires at{" "}
              <time dateTime={activeQuote.expiresAt}>
                {new Date(activeQuote.expiresAt).toLocaleTimeString()}
              </time>
              {refreshing ? " (updating…)" : ""}
            </p>
          </>
        )}
      </div>

      {activeQuote && !confirmation && (
        <button
          type="button"
          disabled={!swap.canConfirm}
          onClick={() => swap.confirm()}
        >
          Review testnet swap
        </button>
      )}

      {confirmation && (
        <section aria-labelledby={`${id}-confirm`}>
          <h4 id={`${id}-confirm`}>Review Hedera testnet swap</h4>
          <p>Signing account: {confirmation.accountId}</p>
          {renderQuoteAmounts(confirmation.quote)}
          <p>
            Receiving a token may require association. Spending a token requires
            a router allowance capped at the authorized spend; unused allowance
            can remain. Each transaction can incur a fee, even if the swap fails
            (up to {swap.maxFee} HBAR per transaction). Fees are not included in
            the swap amounts.
          </p>
          {!swap.canExecute && <p>Another swap is running for this account.</p>}
          <div className="debugger-controls">
            <button
              type="button"
              disabled={!swap.canExecute}
              onClick={() => void swap.execute(confirmation)}
            >
              Confirm testnet swap
            </button>
            <button type="button" onClick={() => swap.cancelConfirmation()}>
              Cancel
            </button>
          </div>
        </section>
      )}

      <div aria-live="polite">
        {attempt && (
          <>
            <h4>
              {
                {
                  waiting: "Waiting for active swap",
                  skipped: "Swap skipped",
                  running: "Swap in progress",
                  confirmed: "Swap confirmed",
                  failed: "Swap failed",
                  unknown: "Outcome unknown",
                }[attempt.status]
              }
            </h4>
            {"message" in attempt && attempt.message && (
              <p>{attempt.message}</p>
            )}
            {"transactions" in attempt && attempt.transactions.length > 0 && (
              <ul>
                {attempt.transactions.map(({ step, status, id, hashscan }) => (
                  <li key={id}>
                    {stepLabels[step]}: {status} —{" "}
                    <a href={hashscan} target="_blank" rel="noreferrer">
                      {id} (HashScan)
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}

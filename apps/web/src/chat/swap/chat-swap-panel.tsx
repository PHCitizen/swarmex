import type { SwapQuote, SwapTransaction } from "@swarmex/saucerswap";
import { useId } from "react";
import type { SwapSession } from "../../swap/swap-session";
import { useSwapSession } from "../../swap/use-swap-session";

const stepLabels: Record<SwapTransaction["step"], string> = {
  "associate-output": "Receiving-token association",
  "approve-router": "Router allowance approval",
  swap: "Swap",
};

function renderAmounts(quote: SwapQuote) {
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

export function ChatSwapPanel({ session }: { session: SwapSession }) {
  const id = useId();
  const swap = useSwapSession({
    session,
    manageLifecycle: false,
  });
  const { quoteState, activeQuote, refreshing, confirmation, attempt } = swap;

  return (
    <section aria-label="Chat swap">
      {quoteState.status === "loading" && <p>Fetching testnet quote…</p>}
      {quoteState.status === "error" && (
        <p>Quote unavailable: {quoteState.message}</p>
      )}
      {quoteState.status === "expired" && (
        <p>Quote expired. Ask for a fresh quote.</p>
      )}

      {activeQuote && (
        <>
          <h3>Hedera testnet swap{refreshing ? " (updating quote…)" : ""}</h3>
          {renderAmounts(activeQuote)}
          <p>Route: {activeQuote.route.join(" → ")}</p>
          <p>USD means testnet USDC, not fiat dollars.</p>
          {!swap.canConfirm && !confirmation && (
            <p>Configure Swap Settings to enable review and confirmation.</p>
          )}
        </>
      )}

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
          {renderAmounts(confirmation.quote)}
          <p>
            Receiving a token may require association. Spending a token requires
            a router allowance capped at the authorized spend; unused allowance
            can remain. Each transaction can incur a fee, even if the swap fails
            (up to {swap.maxFee} HBAR per transaction). Fees are not included in
            the swap amounts.
          </p>
          <button type="button" onClick={() => void swap.execute(confirmation)}>
            Confirm testnet swap
          </button>
          <button type="button" onClick={() => swap.cancelConfirmation()}>
            Cancel
          </button>
        </section>
      )}

      <div aria-live="polite">
        {attempt && (
          <>
            <h4>
              {
                {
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
            {attempt.transactions.length > 0 && (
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

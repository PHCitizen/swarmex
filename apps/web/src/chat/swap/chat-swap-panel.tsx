import type { SwapQuote, SwapTransaction } from "@swarmex/saucerswap";
import { useId, useSyncExternalStore } from "react";
import type { SwapEntries } from "../../swap/swap-entries";
import { presentChatSwap } from "./chat-swap-view";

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

export function ChatSwapPanel({ session }: { session: SwapEntries }) {
  const id = useId();
  const { entries, selected } = useSyncExternalStore(
    session.subscribe,
    session.current,
  );
  if (!selected) return null;
  const { id: entryId, state: swap } = selected;
  const { quoteState, activeQuote, refreshing, confirmation, attempt } = swap;
  const presentation = presentChatSwap(selected);

  return (
    <section aria-label="Chat swaps">
      <label htmlFor={`${id}-entry`}>Testnet swap</label>
      <select
        id={`${id}-entry`}
        value={entryId}
        onChange={(event) => session.select(event.target.value)}
      >
        {entries.map(({ id, request, review }) => (
          <option key={id} value={id}>
            {id}. {request.from} → {request.to} · {request.amount}{" "}
            {request.mode === "exact-out" ? request.to : request.from}
            {request.mode === "exact-out" ? " to receive" : " to spend"}
            {review ? ` · Ward: ${review.verdict}` : ""}
          </option>
        ))}
      </select>
      {presentation.review && (
        <div>
          <p>
            Ward verdict: <strong>{presentation.review.verdict}</strong>
          </p>
          <p>{presentation.review.rationale}</p>
          <p>Swap status: {presentation.swapStatus}</p>
        </div>
      )}
      {quoteState.status === "loading" && <p>Fetching testnet quote…</p>}
      {quoteState.status === "error" && (
        <p>Quote unavailable: {quoteState.message}</p>
      )}
      {!confirmation && presentation.notice && <p>{presentation.notice}</p>}

      {activeQuote && (
        <>
          <h3>Hedera testnet swap{refreshing ? " (updating quote…)" : ""}</h3>
          {renderAmounts(activeQuote)}
          <p>Route: {activeQuote.route.join(" → ")}</p>
          <p>USD means testnet USDC, not fiat dollars.</p>
        </>
      )}

      {activeQuote && !confirmation && !attempt && (
        <button
          type="button"
          disabled={!presentation.canReview}
          onClick={() => session.confirm(entryId)}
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
          {!swap.canExecute && presentation.notice && (
            <p>{presentation.notice}</p>
          )}
          <button
            type="button"
            disabled={!presentation.canConfirm}
            onClick={() => void session.execute(entryId, confirmation)}
          >
            Confirm testnet swap
          </button>
          <button
            type="button"
            onClick={() => session.cancelConfirmation(entryId)}
          >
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

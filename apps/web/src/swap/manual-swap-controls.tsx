import type { SwapQuote, SwapTransaction } from "@swarmex/saucerswap";
import { useEffect, useId, useSyncExternalStore } from "react";
import type { ManualSwapSession } from "./manual-swap-session";
import { SwapQuoteAmounts } from "./swap-quote-amounts";

const stepLabels: Record<SwapTransaction["step"], string> = {
  "associate-output": "Receiving-token association",
  "approve-router": "Router allowance approval",
  swap: "Swap",
};

export function ManualSwapControls({
  session,
  quote,
  maxFee,
  manageLifecycle = true,
}: {
  session: ManualSwapSession;
  quote: SwapQuote | undefined;
  maxFee: number;
  manageLifecycle?: boolean;
}) {
  const id = useId();
  const { attempt } = useSyncExternalStore(session.subscribe, session.current);
  const canReview = session.canReview(quote);
  const confirmation = session.activeConfirmation(quote);

  useEffect(() => {
    if (!manageLifecycle) return;
    function leavePage() {
      session.leavePage();
    }
    window.addEventListener("pagehide", leavePage);
    return () => {
      window.removeEventListener("pagehide", leavePage);
      // Unmounting controls is not a page exit (including StrictMode's
      // delayed debugger mount). The shared signing key belongs to the page.
    };
  }, [session, manageLifecycle]);

  return (
    <>
      {quote && !confirmation && (
        <button
          type="button"
          disabled={!canReview}
          onClick={() => session.review()}
        >
          Review testnet swap
        </button>
      )}
      {confirmation && (
        <section aria-labelledby={`${id}-confirm`}>
          <h4 id={`${id}-confirm`}>Review Hedera testnet swap</h4>
          <p>Signing account: {confirmation.accountId}</p>
          <SwapQuoteAmounts quote={confirmation.quote} />
          <p>
            Receiving a token may require association. Spending a token requires
            a router allowance capped at the authorized spend; unused allowance
            can remain. Each transaction can incur a fee, even if the swap fails
            (up to {maxFee} HBAR per transaction). Fees are not included in the
            swap amounts.
          </p>
          <button
            type="button"
            onClick={() => void session.confirm(confirmation)}
          >
            Confirm testnet swap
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
    </>
  );
}

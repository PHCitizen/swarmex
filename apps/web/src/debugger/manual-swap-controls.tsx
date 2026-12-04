import type { SwapQuote, SwapTransaction } from "@swarmex/saucerswap";
import { useEffect, useId, useRef, useSyncExternalStore } from "react";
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
}: {
  session: ManualSwapSession;
  quote: SwapQuote | undefined;
  maxFee: number;
}) {
  const id = useId();
  const keyInput = useRef<HTMLInputElement>(null);
  const { accountId, hasKey, attempt } = useSyncExternalStore(
    session.subscribe,
    session.current,
  );
  const canReview = session.canReview(quote);
  const confirmation = session.activeConfirmation(quote);

  useEffect(() => {
    const input = keyInput.current;
    function leavePage() {
      if (input) input.value = "";
      session.leavePage();
    }
    window.addEventListener("pagehide", leavePage);
    return () => {
      window.removeEventListener("pagehide", leavePage);
      leavePage();
    };
  }, [session]);

  return (
    <>
      <section aria-labelledby={`${id}-settings`}>
        <h4 id={`${id}-settings`}>Swap Settings</h4>
        <p>
          Use a dedicated Hedera testnet account. The key stays on this page.
        </p>
        <div className="debugger-field">
          <label htmlFor={`${id}-account`}>Testnet account ID</label>
          <input
            id={`${id}-account`}
            value={accountId}
            placeholder="0.0.…"
            onChange={(event) => session.setAccount(event.currentTarget.value)}
          />
        </div>
        <div className="debugger-field">
          <label htmlFor={`${id}-key`}>Testnet private key</label>
          <input
            id={`${id}-key`}
            ref={keyInput}
            type="password"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => session.setKey(event.currentTarget.value)}
          />
        </div>
        <button
          type="button"
          disabled={!hasKey}
          onClick={() => {
            if (keyInput.current) keyInput.current.value = "";
            session.clearKey();
          }}
        >
          Clear key
        </button>
        <p>Clearing the key does not cancel a confirmed attempt.</p>
      </section>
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

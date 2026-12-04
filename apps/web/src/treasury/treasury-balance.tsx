import { useSyncExternalStore } from "react";
import type { PortfolioSession } from "./portfolio-session";

export function TreasuryBalance({ session }: { session: PortfolioSession }) {
  const view = useSyncExternalStore(session.subscribe, session.current);
  const portfolio = view.portfolio;
  return (
    <aside className="treasury-balance" aria-label="Treasury balance">
      <strong>Vault · Hedera testnet</strong>{" "}
      <output>
        {view.status === "empty" && "Set your Testnet account ID in Settings."}
        {view.status === "loading" && `Loading ${view.accountId}…`}
        {view.status === "error" && view.error}
        {portfolio && (
          <>
            {view.accountId} · ${portfolio.usd.toFixed(2)} estimated
            {portfolio.unpriced.length > 0 ? " priced subtotal" : ""} · 💎{" "}
            {portfolio.diamonds.toString()} · gold bars{" "}
            {portfolio.goldBars.toString()}
            {portfolio.unpriced.length > 0 && (
              <>
                {" "}
                · Incomplete: no USD price for {portfolio.unpriced.join(", ")}.
              </>
            )}
          </>
        )}
      </output>{" "}
      {view.accountId && (
        <button type="button" onClick={() => void session.load(view.accountId)}>
          Refresh balance
        </button>
      )}
      <small> Testnet estimate only, not real-money value.</small>
    </aside>
  );
}

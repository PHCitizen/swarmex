import type { PortfolioView } from "./portfolio-session";

export function vaultTooltip(view: PortfolioView): string {
  if (view.status === "empty") {
    return "Vault\nSet your Testnet account ID in Settings.";
  }
  if (view.status === "loading") return "Vault\nLoading balance…";
  if (view.status === "error") {
    return `Vault\n${view.error ?? "Balance unavailable."}`;
  }
  const portfolio = view.portfolio;
  if (!portfolio) return "Vault\nBalance unavailable.";
  return `Estimated Value: $${Number(portfolio.usd.toFixed(2))}`;
}

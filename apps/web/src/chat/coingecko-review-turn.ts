import type { CoinGeckoReviewToolHandler } from "../agent-tools";
import type { CoinGeckoReviewRun } from "../agents/coingecko/review";
import {
  formatReviewResult,
  type ReviewResult,
  resolveReview,
} from "../agents/coingecko/review-result";
import type { createCoinGeckoReviewer } from "../agents/coingecko/reviewer";

export type PendingReviewTurn = {
  wallet: CoinGeckoReviewRun;
  signal: AbortSignal;
};

export async function completeCoinGeckoReviewTurn(
  { wallet, signal }: PendingReviewTurn,
  reviewer: Pick<ReturnType<typeof createCoinGeckoReviewer>, "review">,
  complete: (
    delegate: CoinGeckoReviewToolHandler,
    signal: AbortSignal,
  ) => Promise<string>,
): Promise<string> {
  signal.throwIfAborted();
  // Preserve wallet and market errors before contacting the provider.
  const report = await wallet.run();
  let validated: ReviewResult | undefined;
  const delegate: CoinGeckoReviewToolHandler = async (_, api, context) => {
    wallet.assertPublishable();
    const outcome = await reviewer.review(report, wallet, api, context);
    wallet.assertPublishable();
    validated = outcome;
    return JSON.stringify(outcome);
  };
  const fallback = await complete(delegate, signal).then(
    () =>
      ({
        status: "incomplete",
        reason: "The Council guide did not delegate to the reviewer.",
      }) as const,
    () =>
      ({
        status: "failed",
        reason: "The Council guide could not complete delegation.",
      }) as const,
  );
  wallet.assertPublishable();
  return formatReviewResult(validated ?? resolveReview(report, fallback));
}

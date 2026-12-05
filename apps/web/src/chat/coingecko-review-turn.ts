import type { CoinGeckoReviewToolHandler } from "../agent-tools";
import type { CoinGeckoReviewRun } from "../agents/coingecko/review";
import {
  formatReviewResult,
  type ReviewResult,
  resolveReview,
} from "../agents/coingecko/review-result";
import type { createCoinGeckoReviewer } from "../agents/coingecko/reviewer";

export function createChatReviewTurn(
  wallet: CoinGeckoReviewRun,
  reviewer: Pick<ReturnType<typeof createCoinGeckoReviewer>, "review">,
) {
  let validated: ReviewResult | undefined;
  const delegate: CoinGeckoReviewToolHandler = async (_, api, context) => {
    const report = await wallet.run();
    wallet.assertPublishable();
    const outcome = await reviewer.review(report, wallet, api, context);
    wallet.assertPublishable();
    validated = outcome;
    return JSON.stringify(outcome);
  };
  return {
    prepare: wallet.run,
    delegate,
    async finish(failed: boolean) {
      // Propagate wallet/market errors even if the harness turned them into tool output.
      const report = await wallet.run();
      wallet.assertPublishable();
      return formatReviewResult(
        validated ??
          resolveReview(
            report,
            failed
              ? {
                  status: "failed",
                  reason: "The Council guide could not complete delegation.",
                }
              : {
                  status: "incomplete",
                  reason: "The Council guide did not delegate to the reviewer.",
                },
          ),
      );
    },
  };
}

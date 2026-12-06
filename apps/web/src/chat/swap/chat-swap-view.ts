import type { SwapEntry } from "../../swap/swap-entries";

export type ChatSwapStatus =
  | "Manual confirmation required"
  | "Waiting for active swap"
  | "Swap skipped"
  | "Swap in progress"
  | "Swap confirmed"
  | "Swap failed"
  | "Outcome unknown"
  | "Quote expired"
  | "Wallet changed";

export type ChatSwapPresentation = Readonly<{
  review?: Readonly<{
    verdict: "PASS" | "REVIEW_REQUIRED";
    rationale: string;
  }>;
  swapStatus: ChatSwapStatus;
  canReview: boolean;
  canConfirm: boolean;
  notice?: string;
}>;

const attemptStatuses = {
  waiting: "Waiting for active swap",
  skipped: "Swap skipped",
  running: "Swap in progress",
  confirmed: "Swap confirmed",
  failed: "Swap failed",
  unknown: "Outcome unknown",
} as const;

/** Derive UI-ready Ward verdict, swap status, and confirmation availability for a chat swap entry. */
export function presentChatSwap(entry: SwapEntry): ChatSwapPresentation {
  const { state, review } = entry;
  const { quoteState, activeQuote, confirmation, attempt, walletInvalidated } =
    state;

  const swapStatus: ChatSwapStatus = attempt
    ? attemptStatuses[attempt.status]
    : walletInvalidated
      ? "Wallet changed"
      : quoteState.status === "expired"
        ? "Quote expired"
        : "Manual confirmation required";

  let notice: string | undefined;
  if (attempt && "message" in attempt && attempt.message) {
    notice = attempt.message;
  } else if (!attempt && walletInvalidated) {
    notice =
      "The selected wallet changed since Ward's review. Confirmation is disabled.";
  } else if (!attempt && quoteState.status === "expired") {
    notice = review
      ? "Council quote expired. Council quotes are not refreshed automatically."
      : "Quote expired. Wait for updated terms or ask for a fresh quote.";
  } else if (!attempt && activeQuote && !state.canConfirm) {
    notice = "Configure Swap Settings to enable review and confirmation.";
  } else if (confirmation && !state.canExecute) {
    notice = "Another swap is running for this account.";
  }

  return {
    ...(review
      ? { review: { verdict: review.verdict, rationale: review.rationale } }
      : {}),
    swapStatus,
    canReview: Boolean(
      activeQuote && !confirmation && !attempt && state.canConfirm,
    ),
    canConfirm: Boolean(confirmation && state.canExecute),
    ...(notice ? { notice } : {}),
  };
}

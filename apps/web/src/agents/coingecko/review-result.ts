import { type DecisionReport, formatDecisionReport } from "./decision-report";

export type WalletEvidence = DecisionReport & { stale?: true };
type Verdict = Readonly<{
  candidateId: string;
  verdict: "APPROVE" | "VETO";
  reason: string;
}>;

type Outcome =
  | { status: "completed"; verdicts: ReadonlyMap<string, Verdict> }
  | { status: "failed" | "incomplete"; reason: string };

export function collectVerdicts(report: WalletEvidence) {
  const candidates = new Set<string>(
    report.decisions.filter(({ candidate }) => candidate).map(({ id }) => id),
  );
  let accepted: ReadonlyMap<string, Verdict> | undefined;
  return {
    submit(verdicts: readonly Verdict[]) {
      if (accepted)
        throw new Error("A CoinGecko review was already submitted.");
      const submission = new Map<string, Verdict>();
      for (const verdict of verdicts) {
        if (
          !candidates.has(verdict.candidateId) ||
          submission.has(verdict.candidateId)
        ) {
          throw new Error(
            "Each verdict must identify a distinct candidate from the report.",
          );
        }
        submission.set(verdict.candidateId, {
          ...verdict,
          // A reason is untrusted prose, not another line of signal output.
          reason: verdict.reason.trim().replace(/\s+/g, " "),
        });
      }
      if (submission.size !== candidates.size)
        throw new Error("A verdict is required for every candidate.");
      accepted = submission;
    },
    accepted: () => accepted,
  };
}

export function resolveReview(report: WalletEvidence, outcome: Outcome) {
  return {
    ...report,
    review:
      outcome.status === "completed" ? { status: outcome.status } : outcome,
    decisions: report.decisions.map((decision) => {
      const verdict =
        outcome.status === "completed"
          ? outcome.verdicts.get(decision.id)
          : undefined;
      const signal =
        decision.candidate === "BUY" && verdict?.verdict === "APPROVE"
          ? ("BUY" as const)
          : decision.signal;
      const reason = verdict
        ? `${decision.reason} Reviewer ${verdict.verdict === "APPROVE" ? "approved" : "vetoed"}: ${verdict.reason}${decision.candidate === "SELL" ? " (Deterministic SELL is unchanged.)" : ""}`
        : decision.candidate === "BUY" && outcome.status !== "completed"
          ? `${decision.reason} BUY was not approved: ${outcome.reason}`
          : decision.reason;
      return {
        ...decision,
        signal,
        reason,
        ...(verdict ? { verdict: verdict.verdict } : {}),
      };
    }),
  };
}

export type ReviewResult = ReturnType<typeof resolveReview>;

export function formatReviewResult(result: ReviewResult): string {
  const { review } = result;
  const status =
    review.status === "completed"
      ? "CoinGecko review completed."
      : `CoinGecko review ${review.status}: ${review.reason}`;
  return `${status}\n${formatDecisionReport(result)}`;
}

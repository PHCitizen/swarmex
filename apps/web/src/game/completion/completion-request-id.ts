let sequence = 0;

export function createCompletionRequestId(): string {
  sequence += 1;
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${sequence}`;
  return `completion-${random}`;
}

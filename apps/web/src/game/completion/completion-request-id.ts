let sequence = 0;

export function createCompletionRequestId(): string {
  sequence += 1;
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${sequence}`;
  return `completion-${random}`;
}

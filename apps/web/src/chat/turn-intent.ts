const actionTopic =
  /\b(?:coingecko|swap|quote|exchange|convert|slippage)\b|\b(?:review|analy[sz]e|assess|check)\b.*\b(?:wallet|holdings|portfolio)\b|\b(?:wallet|holdings|portfolio)\b.*\breview\b/i;
const actionFollowUp =
  /^(?:please,?\s+)?(?:yes\b|go ahead\b|proceed\b|do (?:it|that)\b|make it\b|follow (?:the|that|your)\b)/i;

/** Select candidates for isolated routing. A match does not authorize a tool. */
export function shouldRouteChatAction(
  question: string,
  previousQuestions: readonly string[],
): boolean {
  return (
    actionTopic.test(question) ||
    (actionFollowUp.test(question) &&
      previousQuestions.some((text) => actionTopic.test(text)))
  );
}

/** Recognize standalone actions for fast preflight; the guide handles other phrasing. */
export function chatTurnIntent(
  text: string,
): "coingecko-review" | "swap" | undefined {
  const prefix = /^(?:(?:please,?|(?:can|could|would) you) +)?/i;
  const request = text.replace(prefix, "");
  if (
    /^(?:review my (?:(?:selected )?(?:hedera )?(?:testnet )?wallet|hbar) (?:with|using) coingecko|(?:run|give me|provide) a coingecko review (?:of|on) my (?:selected )?(?:hedera )?(?:testnet )?wallet)(?:,? +please)?[.!?]?$/i.test(
      request,
    )
  ) {
    return "coingecko-review";
  }
  if (
    /^swap (?:\d+(?:\.\d+)? +[a-z][a-z0-9]* +(?:to|for|into) +[a-z][a-z0-9]*|[a-z][a-z0-9]* +(?:to|for|into) +\d+(?:\.\d+)? +[a-z][a-z0-9]*)(?: +with +\d+(?:\.\d+)? *% +slippage)?(?:,? +please)?[.!?]?$/i.test(
      request,
    )
  ) {
    return "swap";
  }
}

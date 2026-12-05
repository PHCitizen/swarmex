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

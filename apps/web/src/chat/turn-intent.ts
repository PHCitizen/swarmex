/** Deliberately narrow: only a standalone request can authorize a tool. */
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
  // Accept explicit input/output requests, not a freeform follow-up such as "do it".
  if (
    /^swap (?:\d+(?:\.\d+)? +[a-z][a-z0-9]* +(?:to|for|into) +[a-z][a-z0-9]*|[a-z][a-z0-9]* +(?:to|for|into) +\d+(?:\.\d+)? +[a-z][a-z0-9]*)(?: +with +\d+(?:\.\d+)? *% +slippage)?(?:,? +please)?[.!?]?$/i.test(
      request,
    )
  ) {
    return "swap";
  }
}

const mirror = "https://testnet.mirrornode.hedera.com";
const entityId = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;

export type TestnetBalances = Readonly<{
  tinybars: bigint;
  tokens: readonly { token_id: string; balance: bigint; decimals?: number }[];
}>;

export function balanceUnits(value: unknown): bigint {
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new Error("Balance exceeds safe numeric precision.");
  }
  if (
    typeof value !== "bigint" &&
    typeof value !== "number" &&
    !(typeof value === "string" && /^\d+$/.test(value))
  ) {
    throw new Error("Invalid balance.");
  }
  const amount = BigInt(value);
  if (amount < 0n) throw new Error("Invalid negative balance.");
  return amount;
}

/** Public testnet lookup; it takes an account ID, never signing credentials. */
export async function readTestnetBalances(
  accountId: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<TestnetBalances> {
  if (!entityId.test(accountId))
    throw new Error("Enter a Hedera account ID such as 0.0.42.");
  async function json(url: string) {
    const response = await request(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok)
      throw new Error(`Balance lookup failed (${response.status}).`);
    return response.json();
  }
  const accountPath = `/api/v1/accounts/${accountId}`;
  const account = await json(`${mirror}${accountPath}`);
  const tinybars = balanceUnits(account?.balance?.balance);
  const tokens: TestnetBalances["tokens"][number][] = [];
  let next: string | null = `${accountPath}/tokens?limit=100`;
  const visited = new Set<string>();
  while (next) {
    const url = new URL(next, mirror);
    if (
      url.origin !== mirror ||
      url.pathname !== `${accountPath}/tokens` ||
      visited.has(url.href)
    ) {
      throw new Error("Invalid balance pagination.");
    }
    visited.add(url.href);
    const page = await json(url.href);
    if (
      !Array.isArray(page?.tokens) ||
      (page.links?.next != null && typeof page.links.next !== "string")
    ) {
      throw new Error("Invalid token balances.");
    }
    for (const token of page.tokens) {
      if (typeof token?.token_id !== "string" || !entityId.test(token.token_id))
        throw new Error("Invalid testnet token ID.");
      tokens.push({
        token_id: token.token_id,
        balance: balanceUnits(token.balance),
        decimals:
          Number.isInteger(token.decimals) && token.decimals >= 0
            ? token.decimals
            : undefined,
      });
    }
    next = page.links?.next ?? null;
  }
  return { tinybars, tokens };
}

export function isNumericTestnetAccountId(accountId: string): boolean {
  return (
    /^0\.0\.[1-9]\d{0,18}$/.test(accountId) &&
    BigInt(accountId.slice(4)) <= (1n << 63n) - 1n
  );
}

export type SigningCredentials = Readonly<{
  accountId: string;
  privateKey: string;
}>;

export type SwapTransaction = Readonly<{
  step: "associate-output" | "approve-router" | "swap";
  status: "submitting" | "confirmed" | "failed" | "unknown";
  id: string;
  hashscan: string;
}>;

export type SwapOutcome = Readonly<{
  status: "confirmed" | "failed" | "unknown";
  transactions: readonly SwapTransaction[];
  message?: string;
}>;

export type ExecutionOptions = Readonly<{
  signal?: AbortSignal;
  onTransaction?: (transaction: SwapTransaction) => void;
}>;

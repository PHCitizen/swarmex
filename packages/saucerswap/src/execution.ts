export type SigningCredentials = Readonly<{
  accountId: string;
  privateKey: string;
}>;

export type SwapTransaction = Readonly<{
  step: "associate-output" | "swap";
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

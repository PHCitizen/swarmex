import {
  type AccountId,
  type Client,
  Hbar,
  PrecheckStatusError,
  Status,
  type Transaction,
  TransactionId,
  TransactionReceiptQuery,
} from "@hashgraph/sdk";
import type { SwapOutcome, SwapTransaction } from "./execution.js";

type StepOutcome = Pick<SwapOutcome, "status" | "message">;

type Submission = {
  signer: ReturnType<typeof Client.forTestnet>;
  accountId: AccountId;
  maxFeeHbar: number;
  explorer: string;
  stopped: () => string | undefined;
  onTransaction: (update: Omit<SwapTransaction, "step">) => void;
};

export async function submitTransaction(
  transaction: Transaction,
  {
    signer,
    accountId,
    maxFeeHbar,
    explorer,
    stopped,
    onTransaction,
  }: Submission,
): Promise<StepOutcome> {
  const finish = (
    status: StepOutcome["status"],
    message?: string,
  ): StepOutcome => ({ status, message });
  const beforeSigning = stopped();
  if (beforeSigning) return finish("failed", beforeSigning);
  const transactionId = TransactionId.generate(accountId);
  await transaction
    .setTransactionId(transactionId)
    .setRegenerateTransactionId(false)
    .setMaxTransactionFee(new Hbar(maxFeeHbar))
    .setMaxAttempts(1)
    .freezeWith(signer)
    .signWithOperator(signer);
  const beforeSubmission = stopped();
  if (beforeSubmission) return finish("failed", beforeSubmission);
  const id = transactionId.toString();
  const hashscan = `${explorer}${id}`;
  function report(status: SwapTransaction["status"]) {
    const update = Object.freeze({ status, id, hashscan });
    try {
      onTransaction(update);
    } catch {
      /* Observer errors do not change the outcome. */
    }
  }
  try {
    const submission = transaction.execute(signer);
    report("submitting");
    await submission;
  } catch (error) {
    if (
      error instanceof PrecheckStatusError &&
      error.status !== Status.DuplicateTransaction
    ) {
      report("failed");
      return finish(
        "failed",
        `Testnet rejected the transaction: ${error.status}.`,
      );
    }
    // The node may have accepted the transaction before the connection failed.
    // Look up the original ID without resubmitting.
  }
  try {
    // Query only the receipt; do not use the SDK helper that can resubmit.
    const receipt = await new TransactionReceiptQuery()
      .setTransactionId(transactionId)
      .setValidateStatus(false)
      .setMaxAttempts(5)
      .execute(signer);
    if (receipt.status === Status.Success) {
      report("confirmed");
      return finish("confirmed");
    }
    if (
      ![Status.Unknown, Status.ReceiptNotFound, Status.Busy].includes(
        receipt.status,
      )
    ) {
      report("failed");
      return finish("failed", `Testnet receipt: ${receipt.status}.`);
    }
  } catch {
    // A missing receipt proves neither success nor failure.
  }
  report("unknown");
  return finish(
    "unknown",
    "Receipt could not be verified. Check HashScan before attempting another swap.",
  );
}

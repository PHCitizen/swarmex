import {
  AccountId,
  Client,
  ContractExecuteTransaction,
  Hbar,
  PrecheckStatusError,
  PrivateKey,
  Status,
  TokenAssociateTransaction,
  type Transaction,
  TransactionId,
  TransactionReceiptQuery,
} from "@hashgraph/sdk";
import { getBytes, Interface } from "ethers";
import type {
  ExecutionOptions,
  SigningCredentials,
  SwapOutcome,
  SwapTransaction,
} from "./execution.js";
import { evmAddress, requestMirrorNode } from "./mirror-node.js";
import type { QuotedRoute } from "./quote.js";
import type { testnet } from "./testnet.js";

const router = new Interface([
  "function exactInput((bytes path,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum) params) payable returns (uint256)",
  "function multicall(bytes[] data) payable returns (bytes[])",
  "function refundETH() payable",
]);

type MirrorAccount = {
  account: string;
  deleted?: boolean;
  evm_address?: string | null;
  key: { _type: string; key: string } | null;
};

function matchingKey(encoded: string, key: MirrorAccount["key"]) {
  if (key?._type !== "ED25519" && key?._type !== "ECDSA_SECP256K1") return;
  const hex = encoded.replace(/^0x/i, "");
  if (!/^[a-f\d]+$/i.test(hex)) return;
  try {
    const privateKey =
      hex.length !== 64
        ? PrivateKey.fromStringDer(hex)
        : key._type === "ED25519"
          ? PrivateKey.fromStringED25519(hex)
          : PrivateKey.fromStringECDSA(hex);
    if (
      privateKey.publicKey.toStringRaw().toLowerCase() === key.key.toLowerCase()
    )
      return privateKey;
  } catch {
    // SDK parsing errors can contain the provided key. Never forward them.
  }
}

export async function executeHbarSwap(
  deployment: typeof testnet,
  route: QuotedRoute,
  credentials: SigningCredentials,
  { signal, onTransaction }: ExecutionOptions,
): Promise<SwapOutcome> {
  const transactions: SwapTransaction[] = [];
  const finish = (
    status: SwapOutcome["status"],
    message?: string,
  ): SwapOutcome => ({ status, transactions, message });
  const stopped = () =>
    signal?.aborted
      ? "Stopped before submitting the next transaction."
      : Date.now() >= route.deadline * 1000
        ? "Quote expired before the next transaction could be submitted."
        : undefined;
  let client: ReturnType<typeof Client.forTestnet> | undefined;
  try {
    const stop = stopped();
    if (stop) return finish("failed", stop);
    if (!/^0\.0\.[1-9]\d{0,18}$/.test(credentials.accountId))
      return finish("failed", "Enter a numeric testnet account ID.");
    const accountId = AccountId.fromString(credentials.accountId);
    const accountUrl = `${deployment.mirror}/accounts/${accountId}`;
    const account = await requestMirrorNode<MirrorAccount>(accountUrl);
    const key =
      !account.deleted &&
      account.account === credentials.accountId &&
      matchingKey(credentials.privateKey, account.key);
    if (!key)
      return finish(
        "failed",
        "Enter the matching ED25519 or ECDSA private key for this testnet account.",
      );
    const { tokens } = await requestMirrorNode<{
      tokens: { token_id: string }[];
    }>(`${accountUrl}/tokens?token.id=${route.outputToken}&limit=1`);
    const recipient = account.evm_address ?? evmAddress(credentials.accountId);
    const data = router.encodeFunctionData("multicall", [
      [
        router.encodeFunctionData("exactInput", [
          [
            route.path,
            recipient,
            route.deadline,
            route.input,
            route.minimumOut,
          ],
        ]),
        router.encodeFunctionData("refundETH"),
      ],
    ]);
    const signer = Client.forTestnet();
    client = signer;
    signer.setOperator(accountId, key).setGrpcDeadline(10_000);

    async function submit(
      step: SwapTransaction["step"],
      transaction: Transaction,
    ): Promise<SwapOutcome> {
      const beforeSigning = stopped();
      if (beforeSigning) return finish("failed", beforeSigning);
      const transactionId = TransactionId.generate(accountId);
      await transaction
        .setTransactionId(transactionId)
        .setRegenerateTransactionId(false)
        .setMaxTransactionFee(new Hbar(deployment.maxFeeHbar))
        .setMaxAttempts(1)
        .freezeWith(signer)
        .signWithOperator(signer);
      const beforeSubmission = stopped();
      if (beforeSubmission) return finish("failed", beforeSubmission);
      const id = transactionId.toString();
      const hashscan = `${deployment.explorer}${id}`;
      const index = transactions.length;
      function report(status: SwapTransaction["status"]) {
        const update = Object.freeze({ step, status, id, hashscan });
        transactions[index] = update;
        try {
          onTransaction?.(update);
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
        report("unknown");
        return finish(
          "unknown",
          "Submission could not be verified. Check HashScan before attempting another swap.",
        );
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

    if (!tokens.some(({ token_id }) => token_id === route.outputToken)) {
      const association = await submit(
        "associate-output",
        new TokenAssociateTransaction()
          .setAccountId(accountId)
          .setTokenIds([route.outputToken]),
      );
      if (association.status !== "confirmed") return association;
    }
    return await submit(
      "swap",
      new ContractExecuteTransaction()
        .setContractId(deployment.router)
        .setGas(2_000_000)
        .setFunctionParameters(getBytes(data))
        .setPayableAmount(Hbar.fromTinybars(route.input.toString())),
    );
  } catch {
    return finish(
      "failed",
      "Could not prepare the next testnet transaction. Check the account and testnet availability.",
    );
  } finally {
    client?.close();
  }
}

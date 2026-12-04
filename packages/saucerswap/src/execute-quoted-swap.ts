import {
  AccountAllowanceApproveTransaction,
  AccountId,
  Client,
  ContractExecuteTransaction,
  Hbar,
  PrivateKey,
  TokenAssociateTransaction,
  type Transaction,
} from "@hashgraph/sdk";
import { getBytes, Interface } from "ethers";
import {
  type ExecutionOptions,
  isNumericTestnetAccountId,
  type SigningCredentials,
  type SwapOutcome,
  type SwapTransaction,
} from "./execution.js";
import { submitTransaction } from "./hedera-submission.js";
import { evmAddress, requestMirrorNode } from "./mirror-node.js";
import type { QuotedRoute } from "./quote.js";
import type { testnet } from "./testnet.js";

const router = new Interface([
  "function exactInput((bytes path,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum) params) payable returns (uint256)",
  "function exactOutput((bytes path,address recipient,uint256 deadline,uint256 amountOut,uint256 amountInMaximum) params) payable returns (uint256)",
  "function multicall(bytes[] data) payable returns (bytes[])",
  "function refundETH() payable",
  "function unwrapWHBAR(uint256 amountMinimum,address recipient) payable",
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

function swapTransaction(
  deployment: typeof testnet,
  route: QuotedRoute,
  recipient: string,
) {
  const exactOut = route.quote.mode === "exact-out";
  const swap = router.encodeFunctionData(
    exactOut ? "exactOutput" : "exactInput",
    [
      [
        route.path,
        route.to.native ? evmAddress(deployment.router) : recipient,
        route.deadline,
        exactOut ? route.output : route.input,
        route.limit,
      ],
    ],
  );
  const data = route.from.native
    ? router.encodeFunctionData("multicall", [
        [swap, router.encodeFunctionData("refundETH")],
      ])
    : route.to.native
      ? router.encodeFunctionData("multicall", [
          [
            swap,
            router.encodeFunctionData("unwrapWHBAR", [
              exactOut ? route.output : route.limit,
              recipient,
            ]),
          ],
        ])
      : swap;

  return new ContractExecuteTransaction()
    .setContractId(deployment.router)
    .setGas(2_000_000)
    .setFunctionParameters(getBytes(data));
}

export async function executeQuotedSwap(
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
    if (!isNumericTestnetAccountId(credentials.accountId))
      return finish("failed", "Enter a numeric testnet account ID.");
    const accountId = AccountId.fromString(credentials.accountId);
    const accountUrl = `${deployment.mirror}/accounts/${accountId}`;
    const account = await requestMirrorNode<MirrorAccount>(
      accountUrl,
      undefined,
      signal,
    );
    const key =
      !account.deleted &&
      account.account === credentials.accountId &&
      matchingKey(credentials.privateKey, account.key);
    if (!key)
      return finish(
        "failed",
        "Enter the matching ED25519 or ECDSA private key for this testnet account.",
      );
    const recipient = account.evm_address ?? evmAddress(credentials.accountId);
    const maximumSpend =
      route.quote.mode === "exact-out" ? route.limit : route.input;
    const transaction = swapTransaction(deployment, route, recipient);
    if (route.from.native)
      transaction.setPayableAmount(Hbar.fromTinybars(maximumSpend.toString()));
    const signer = Client.forTestnet();
    client = signer;
    signer.setOperator(accountId, key).setGrpcDeadline(10_000);

    async function submit(
      step: SwapTransaction["step"],
      transaction: Transaction,
    ) {
      const index = transactions.length;
      return submitTransaction(transaction, {
        signer,
        accountId,
        maxFeeHbar: deployment.maxFeeHbar,
        explorer: deployment.explorer,
        stopped,
        onTransaction(update) {
          const record = Object.freeze({ ...update, step });
          transactions[index] = record;
          onTransaction?.(record);
        },
      });
    }

    if (!route.to.native) {
      const { tokens } = await requestMirrorNode<{
        tokens: { token_id: string }[];
      }>(
        `${accountUrl}/tokens?token.id=${route.to.id}&limit=1`,
        undefined,
        signal,
      );
      if (!tokens.some(({ token_id }) => token_id === route.to.id)) {
        const association = await submit(
          "associate-output",
          new TokenAssociateTransaction()
            .setAccountId(accountId)
            .setTokenIds([route.to.id]),
        );
        if (association.status !== "confirmed")
          return finish(association.status, association.message);
      }
    }
    if (!route.from.native) {
      const approval = await submit(
        "approve-router",
        new AccountAllowanceApproveTransaction().approveTokenAllowance(
          route.from.id,
          accountId,
          deployment.router,
          maximumSpend,
        ),
      );
      if (approval.status !== "confirmed")
        return finish(approval.status, approval.message);
    }
    const swap = await submit("swap", transaction);
    return finish(swap.status, swap.message);
  } catch {
    return finish(
      "failed",
      stopped() ??
        "Could not prepare the next testnet transaction. Check the account and testnet availability.",
    );
  } finally {
    try {
      client?.close();
    } catch {
      /* Cleanup cannot change the recorded outcome. */
    }
  }
}

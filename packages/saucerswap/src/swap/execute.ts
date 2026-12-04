import {
  AccountAllowanceApproveTransaction,
  AccountId,
  Client,
  ContractExecuteTransaction,
  Hbar,
  PrivateKey,
  TokenAssociateTransaction,
  type Transaction,
  TransactionId,
} from "@hashgraph/sdk";
import { getBytes } from "ethers";
import { request, verifyNetwork } from "../config/network.js";
import { address, TESTNET } from "../config/testnet.js";
import { plan } from "./plan.js";
import type { Quote } from "./quote.js";

interface Account {
  evm_address: string | null;
  key: { _type: string; key: string } | null;
  balance?: { balance: number | string | null } | null;
}
interface TokenRelationship {
  token_id: string;
  balance: number | string;
}
const FEE_TINYBARS = 500_000_000n; // Maximum fee per submitted transaction: 5 HBAR.

export function decodeKey(encoded: string, account: Account): PrivateKey {
  const key = account.key;
  if (!key || !["ED25519", "ECDSA_SECP256K1"].includes(key._type)) {
    throw new Error(
      "Execution requires a single-key ED25519 or ECDSA testnet account.",
    );
  }
  let privateKey: PrivateKey;
  try {
    const raw = encoded.replace(/^0x/, "");
    privateKey =
      raw.length === 64
        ? key._type === "ED25519"
          ? PrivateKey.fromStringED25519(raw)
          : PrivateKey.fromStringECDSA(raw)
        : PrivateKey.fromStringDer(raw);
  } catch {
    throw new Error(
      "PRIVATE_KEY is invalid; use raw hex or DER from the testnet portal.",
    );
  }
  if (
    privateKey.publicKey.toStringRaw().toLowerCase() !== key.key.toLowerCase()
  ) {
    throw new Error("PRIVATE_KEY does not match ACCOUNT_ID on testnet.");
  }
  return privateKey;
}

function mirrorBalance(value: unknown, asset: "HBAR" | "token"): bigint {
  if (typeof value === "string" && /^\d+$/.test(value)) return BigInt(value);
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
    return BigInt(value);
  throw new Error(
    `Mirror ${asset} balance is unavailable or cannot be read safely.`,
  );
}

export function assertFunds(
  hbar: bigint,
  token: bigint,
  maximumInput: bigint,
  native: boolean,
  transactions: number,
) {
  const requiredHbar =
    FEE_TINYBARS * BigInt(transactions) + (native ? maximumInput : 0n);
  if (hbar < requiredHbar) {
    throw new Error(
      "Insufficient HBAR: cover input plus a 5 HBAR maximum fee reserve per transaction.",
    );
  }
  if (!native && token < maximumInput)
    throw new Error("Insufficient input token balance.");
}

export type TransactionUpdate = {
  action: "associate-output" | "approve-router" | "swap";
  status: "submitting" | "confirmed";
  txId: string;
  hashscan: string;
};

export async function executeSwap(
  q: Quote,
  credentials: { accountId?: string; privateKey?: string },
  deadlineSeconds: number,
  signal?: AbortSignal,
  report?: (update: TransactionUpdate) => void,
): Promise<TransactionUpdate> {
  if (!credentials.accountId || !credentials.privateKey) {
    throw new Error(
      "Swap execution requires a testnet account ID and private key.",
    );
  }
  if (!/^0\.0\.[1-9]\d*$/.test(credentials.accountId))
    throw new Error("Use a numeric testnet ACCOUNT_ID.");
  await verifyNetwork();
  const accountId = AccountId.fromString(credentials.accountId);
  const account = await request<Account>(
    `${TESTNET.mirror}/accounts/${accountId}`,
  );
  const privateKey = decodeKey(credentials.privateKey, account);
  const recipient = account.evm_address ?? address(accountId.toString());
  const prepared = plan(q, recipient, deadlineSeconds);
  const client = Client.forTestnet().setOperator(accountId, privateKey);
  client.setMaxAttempts(3);
  // SDK transport retries retain the transaction ID; never retry a swap ourselves.
  async function submit(
    action: TransactionUpdate["action"],
    transaction: Transaction,
  ) {
    signal?.throwIfAborted();
    const id = TransactionId.generate(accountId);
    transaction
      .setTransactionId(id)
      .setRegenerateTransactionId(false)
      .setMaxTransactionFee(Hbar.fromTinybars(FEE_TINYBARS.toString()));
    const update = {
      action,
      txId: id.toString(),
      hashscan: `https://hashscan.io/testnet/transaction/${id}`,
    };
    report?.({ ...update, status: "submitting" });
    signal?.throwIfAborted();
    const response = await transaction.execute(client);
    // Query the receipt directly; the SDK's getReceipt can resubmit on throttling.
    await response.getReceiptQuery(client).execute(client);
    const confirmed = { ...update, status: "confirmed" } as const;
    report?.(confirmed);
    return confirmed;
  }
  try {
    const relationship = async (tokenId: string) => {
      const result = await request<{ tokens: TokenRelationship[] }>(
        `${TESTNET.mirror}/accounts/${accountId}/tokens?token.id=${tokenId}&limit=1`,
      );
      return result.tokens.find((t) => t.token_id === tokenId);
    };
    const output = q.to.native ? undefined : await relationship(q.to.id);
    const input = q.from.native ? undefined : await relationship(q.from.id);
    // Use the mirror account snapshot: testnet's consensus balance query can return BUSY.
    // Mirror balances can lag; the network still decides whether a transaction has funds.
    assertFunds(
      mirrorBalance(account.balance?.balance, "HBAR"),
      input ? mirrorBalance(input.balance, "token") : 0n,
      q.exactOut ? q.maximumIn : q.input,
      q.from.native,
      1 + Number(!q.to.native && !output) + Number(!q.from.native),
    );
    if (!q.to.native && !output) {
      await submit(
        "associate-output",
        new TokenAssociateTransaction()
          .setAccountId(accountId)
          .setTokenIds([q.to.id]),
      );
    }
    if (!q.from.native) {
      await submit(
        "approve-router",
        new AccountAllowanceApproveTransaction().approveTokenAllowance(
          q.from.id,
          accountId,
          TESTNET.router,
          prepared.allowance,
        ),
      );
    }
    // Approvals never authorize changing the original slippage bounds or extending its deadline.
    plan(q, recipient, deadlineSeconds);
    const transaction = new ContractExecuteTransaction()
      .setContractId(TESTNET.router)
      .setGas(2_000_000)
      .setFunctionParameters(getBytes(prepared.data));
    if (prepared.payableTinybars > 0n) {
      transaction.setPayableAmount(
        Hbar.fromTinybars(prepared.payableTinybars.toString()),
      );
    }
    return await submit("swap", transaction);
  } finally {
    client.close();
  }
}

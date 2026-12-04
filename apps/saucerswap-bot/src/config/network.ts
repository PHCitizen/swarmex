import { TESTNET } from "./testnet.js";

export async function request<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
    redirect: "error",
  });
  if (!response.ok) {
    throw new Error(
      `Testnet HTTP ${response.status}: ${url}. ${await response.text()}`,
    );
  }
  return (await response.json()) as T;
}

export async function verifyNetwork(): Promise<void> {
  const result = await request<{ result?: string }>(TESTNET.rpc, {
    jsonrpc: "2.0",
    id: 1,
    method: "eth_chainId",
    params: [],
  });
  if (result.result !== TESTNET.chainId) {
    throw new Error("Refusing non-testnet or unavailable JSON-RPC relay.");
  }
}

export async function readContract(to: string, data: string): Promise<string> {
  const result = await request<{ result?: string; error_message?: string }>(
    `${TESTNET.mirror}/contracts/call`,
    { block: "latest", to, data },
  );
  if (!result.result || result.error_message) {
    throw new Error(
      `Testnet simulation failed: ${result.error_message ?? "empty result"}`,
    );
  }
  return result.result;
}

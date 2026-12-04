export function evmAddress(id: string) {
  return `0x${BigInt(id.slice(4)).toString(16).padStart(40, "0")}`;
}

export async function requestMirrorNode<T>(
  url: string,
  body?: { to: string; data: string },
  signal?: AbortSignal,
): Promise<T> {
  const timeout = AbortSignal.timeout(30_000);
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify({ block: "latest", ...body }) : undefined,
    redirect: "error",
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
  });
  if (!response.ok)
    throw new Error(
      `Hedera testnet quote service returned HTTP ${response.status}.`,
    );
  return (await response.json()) as T;
}

export async function readContract(mirror: string, id: string, data: string) {
  const response = await requestMirrorNode<{
    result?: string;
    error_message?: string;
  }>(`${mirror}/contracts/call`, { to: evmAddress(id), data });
  if (!response.result || response.error_message) {
    throw new Error("Hedera testnet could not simulate this route.");
  }
  return response.result;
}

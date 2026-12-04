import type {
  SwapQuote,
  TradeUpdate,
  TradingPlan,
  TransactionUpdate,
} from "@swarmex/saucerswap";
import { useEffect, useRef, useState } from "react";

const ACCOUNT_STORAGE = "saucerswap-testnet-account";
type Job = {
  id: string;
  status: "running" | "stopping" | "stopped" | "complete" | "failed";
  pair: string;
  count: number;
  updates: TradeUpdate[];
};

type ManualSwap = {
  quote: SwapQuote;
  status: "pending" | "confirmed" | "failed";
  updates: TransactionUpdate[];
  error?: string;
};

export function useLiveSession() {
  const [job, setJob] = useState<Job | null>(null);
  const [manualSwap, setManualSwap] = useState<ManualSwap | null>(null);
  const [actionError, setActionError] = useState("");
  const [accountId, setAccountId] = useState(() => {
    try {
      return localStorage.getItem(ACCOUNT_STORAGE) ?? "";
    } catch {
      return "";
    }
  });
  const keyInput = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController | null>(null);

  useEffect(() => {
    const abandon = () => {
      running.current?.abort();
      if (keyInput.current) keyInput.current.value = "";
    };
    window.addEventListener("pagehide", abandon);
    return () => {
      window.removeEventListener("pagehide", abandon);
      abandon();
    };
  }, []);

  function beginSigning() {
    if (running.current) return;
    setActionError("");
    const id = accountId.trim();
    const privateKey = keyInput.current?.value.trim();
    if (!/^0\.0\.[1-9]\d*$/.test(id) || !privateKey) {
      setActionError("Enter a numeric testnet account ID and its private key.");
      return;
    }
    if (keyInput.current) keyInput.current.value = "";
    const controller = new AbortController();
    running.current = controller;
    try {
      localStorage.setItem(ACCOUNT_STORAGE, id);
    } catch {
      // Storage is optional. The private key is never written to it.
    }
    return { signer: { accountId: id, privateKey }, signal: controller.signal };
  }

  async function swap(quote: SwapQuote) {
    if (manualSwap?.quote === quote) return;
    const signing = beginSigning();
    if (!signing) return;
    setManualSwap({ quote, status: "pending", updates: [] });
    try {
      const { executeQuotedSwap } = await import("@swarmex/saucerswap");
      await executeQuotedSwap(quote, {
        ...signing,
        onTransaction: (update) =>
          setManualSwap(
            (old) => old && { ...old, updates: [...old.updates, update] },
          ),
      });
      setManualSwap((old) => old && { ...old, status: "confirmed" });
    } catch (error) {
      setManualSwap(
        (old) =>
          old && {
            ...old,
            status: "failed",
            error:
              error instanceof Error ? error.message : "Swap not confirmed.",
          },
      );
    } finally {
      running.current = null;
    }
  }

  async function start(plan: TradingPlan) {
    if (running.current) return;
    if (plan.count > 10) {
      setActionError("Use at most 10 live checks.");
      return;
    }
    const signing = beginSigning();
    if (!signing) return;
    const { signal } = signing;
    setJob({
      id: crypto.randomUUID(),
      status: "running",
      pair: `${plan.from} → ${plan.to}`,
      count: plan.count,
      updates: [],
    });
    try {
      const { runTradingPlan } = await import("@swarmex/saucerswap");
      signal.throwIfAborted();
      await runTradingPlan(plan, {
        ...signing,
        onUpdate: (update) =>
          setJob((old) => old && { ...old, updates: [...old.updates, update] }),
      });
      setJob((old) => old && { ...old, status: "complete" });
    } catch (error) {
      if (error instanceof RangeError) {
        setActionError(error.message);
        setJob(null);
        return;
      }
      const stopped = signal.aborted && error === signal.reason;
      setJob(
        (old) => old && { ...old, status: stopped ? "stopped" : "failed" },
      );
    } finally {
      running.current = null;
    }
  }

  function stop() {
    if (!running.current) return;
    setJob((old) => old && { ...old, status: "stopping" });
    running.current.abort();
  }

  return {
    job,
    manualSwap,
    accountId,
    setAccountId,
    keyInput,
    actionError,
    start,
    stop,
    swap,
  };
}

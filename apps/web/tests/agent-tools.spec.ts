import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import {
  createRegistry,
  type ToolExecutionApi,
} from "@earendil-works/pi-durable";
import { expect, test } from "@playwright/test";
import { Check } from "@sinclair/typebox/value";
import {
  coinGeckoReviewToolParameters,
  createAgentTools,
  createCoinGeckoReviewTool,
  createOrchestratorTools,
  createReviewMemoryTool,
  createSubmitCoinGeckoReviewTool,
  createSwapTool,
  createWardSwapTool,
  createWardTools,
  reviewMemoryToolParameters,
  type SwapToolArgs,
  submitCoinGeckoReviewToolParameters,
  swapToolParameters,
  wardSwapToolParameters,
} from "../src/agent-tools";

test("createSwapTool delegates typed arguments to the injected string handler", async () => {
  const received: SwapToolArgs[] = [];
  const tool = createSwapTool(async (args) => {
    received.push(args);
    return JSON.stringify({ ok: true, from: args.from, to: args.to });
  });

  const result = await tool.execute(
    {
      from: "HBAR",
      to: "USD",
      amount: "0.5",
      mode: "exact-in",
      slippageBps: 50,
    },
    {} as ToolExecutionApi,
    BACKGROUND_CONTEXT,
  );

  expect(received).toEqual([
    {
      from: "HBAR",
      to: "USD",
      amount: "0.5",
      mode: "exact-in",
      slippageBps: 50,
    },
  ]);
  expect(result).toEqual({
    output: [
      {
        type: "text",
        text: JSON.stringify({ ok: true, from: "HBAR", to: "USD" }),
      },
    ],
  });
});

test("createSwapTool propagates handler errors", async () => {
  const tool = createSwapTool(async () => {
    throw new Error("Swap quote failed");
  });

  await expect(
    tool.execute(
      { from: "HBAR", to: "USDC", amount: "1" },
      {} as ToolExecutionApi,
      BACKGROUND_CONTEXT,
    ),
  ).rejects.toThrow("Swap quote failed");
});

test("createAgentTools installs configured tools into a registry and omits empty extensions", () => {
  expect(createAgentTools({})).toBeUndefined();

  const extension = createAgentTools({
    swap: async () => "quoted",
  });
  expect(extension).toBeDefined();
  if (!extension) throw new Error("Expected extension");

  const registry = createRegistry();
  registry.install(extension);
  const installed = registry.snapshot().tools();
  expect(installed).toHaveLength(1);
  expect(installed[0].tool.name).toBe("swap");
});

test("createOrchestratorTools composes configured swap and council_memory tools and omits empty extensions", () => {
  expect(createOrchestratorTools({})).toBeUndefined();

  const extension = createOrchestratorTools({
    swap: async () => "quoted",
    councilMemory: async () => "memory",
  });
  expect(extension?.name).toBe("orchestrator-tools");
  if (!extension) throw new Error("Expected extension");

  const registry = createRegistry();
  registry.install(extension);
  expect(
    registry
      .snapshot()
      .tools()
      .map(({ tool }) => tool.name),
  ).toEqual(["swap", "council_memory"]);
});

test("the CoinGecko tool delegates without accepting model-supplied wallet input", async () => {
  expect(Check(coinGeckoReviewToolParameters, {})).toBe(true);
  expect(Check(coinGeckoReviewToolParameters, { accountId: "0.0.42" })).toBe(
    false,
  );
  const run = (tool: ReturnType<typeof createCoinGeckoReviewTool>) =>
    tool.execute({}, {} as ToolExecutionApi, BACKGROUND_CONTEXT);
  expect(await run(createCoinGeckoReviewTool(async () => "reviewed"))).toEqual({
    output: [{ type: "text", text: "reviewed" }],
  });
  await expect(
    run(
      createCoinGeckoReviewTool(async () => {
        throw new Error("Market unavailable");
      }),
    ),
  ).rejects.toThrow("Market unavailable");
});

test("the candidate submission tool accepts verdicts, not model-supplied signals or stops", () => {
  const verdict = {
    candidateId: "saucerswap",
    verdict: "APPROVE",
    reason: "Relative strength supports entry.",
  };
  expect(
    Check(submitCoinGeckoReviewToolParameters, { verdicts: [verdict] }),
  ).toBe(true);
  expect(
    Check(submitCoinGeckoReviewToolParameters, {
      verdicts: [{ ...verdict, verdict: "BUY" }],
    }),
  ).toBe(false);
  expect(
    Check(submitCoinGeckoReviewToolParameters, {
      verdicts: [{ ...verdict, stop: 1 }],
    }),
  ).toBe(false);
});

test("the candidate submission tool returns the scoped handler's response and propagates rejection", async () => {
  const args = {
    verdicts: [
      {
        candidateId: "saucerswap",
        verdict: "VETO",
        reason: "Wait for the next close.",
      },
    ],
  };
  const run = (tool: ReturnType<typeof createSubmitCoinGeckoReviewTool>) =>
    tool.execute(args, {} as ToolExecutionApi, BACKGROUND_CONTEXT);
  expect(
    await run(
      createSubmitCoinGeckoReviewTool(
        async ({ verdicts }) => verdicts[0].reason,
      ),
    ),
  ).toEqual({
    output: [{ type: "text", text: "Wait for the next close." }],
  });
  await expect(
    run(
      createSubmitCoinGeckoReviewTool(async () => {
        throw new Error("A CoinGecko review was already submitted.");
      }),
    ),
  ).rejects.toThrow("already submitted");
});

test("review memory accepts only bounded read and write arguments, not a scope", async () => {
  const read = { operation: "read" };
  const write = { operation: "write", note: "Check the next completed close." };
  expect(Check(reviewMemoryToolParameters, read)).toBe(true);
  expect(Check(reviewMemoryToolParameters, write)).toBe(true);
  for (const invalid of [
    { ...read, scope: "another-agent" },
    { ...read, note: "Unexpected" },
    { operation: "write" },
    { operation: "write", note: "   " },
    { operation: "write", note: "x".repeat(1001) },
  ]) {
    expect(Check(reviewMemoryToolParameters, invalid)).toBe(false);
  }
  const tool = createReviewMemoryTool("configured-review-scope", (scope) => {
    expect(scope).toBe("configured-review-scope");
    return async (args) => {
      if (args.operation === "read") throw new Error("Storage unavailable");
      return args.note;
    };
  });
  const run = (args: object) =>
    tool.execute(args, {} as ToolExecutionApi, BACKGROUND_CONTEXT);
  expect(await run(write)).toEqual({
    output: [{ type: "text", text: "Check the next completed close." }],
  });
  await expect(run(read)).rejects.toThrow("Storage unavailable");
  await expect(run({ ...write, scope: "spoofed" })).rejects.toThrow(
    "Invalid review memory request",
  );
});

test("swapToolParameters validates required fields and slippage bounds", () => {
  expect(
    Check(swapToolParameters, {
      from: "HBAR",
      to: "USDC",
      amount: "0.01",
      mode: "exact-out",
      slippageBps: 1000,
    }),
  ).toBe(true);
  expect(
    Check(swapToolParameters, {
      from: "HBAR",
      to: "USDC",
    }),
  ).toBe(false);
  expect(
    Check(swapToolParameters, {
      from: "HBAR",
      to: "USDC",
      amount: "0.01",
      slippageBps: 1001,
    }),
  ).toBe(false);
});

test("wardSwapToolParameters accepts exact pair and amount only, rejecting term overrides and credentials", () => {
  const valid = { from: "HBAR", to: "USDC", amount: "4" };
  expect(Check(wardSwapToolParameters, valid)).toBe(true);
  for (const invalid of [
    { from: "HBAR", to: "USDC" },
    { from: "", to: "USDC", amount: "4" },
    { from: "HBAR", to: "USDC", amount: "   " },
    { ...valid, mode: "exact-out" },
    { ...valid, slippageBps: 100 },
    { ...valid, accountId: "0.0.42" },
    { ...valid, privateKey: "secret" },
  ]) {
    expect(Check(wardSwapToolParameters, invalid)).toBe(false);
  }
});

test("createWardSwapTool and createWardTools expose a quote-only swap tool and propagate handler errors", async () => {
  const received: unknown[] = [];
  const extension = createWardTools("review-1", async (args) => {
    received.push(args);
    return JSON.stringify({ ok: true, args });
  });
  expect(extension.name).toBe("ward-review:review-1");

  const registry = createRegistry();
  registry.install(extension);
  const installed = registry.snapshot().tools();
  expect(installed.map(({ tool }) => tool.name)).toEqual(["swap"]);

  const tool = installed[0].tool;
  const result = await tool.execute(
    { from: "HBAR", to: "USDC", amount: "4" },
    {} as ToolExecutionApi,
    BACKGROUND_CONTEXT,
  );
  expect(received).toEqual([{ from: "HBAR", to: "USDC", amount: "4" }]);
  expect(result).toEqual({
    output: [
      {
        type: "text",
        text: JSON.stringify({
          ok: true,
          args: { from: "HBAR", to: "USDC", amount: "4" },
        }),
      },
    ],
  });

  await expect(
    tool.execute(
      { from: "HBAR", to: "USDC", amount: "4", mode: "exact-out" },
      {} as ToolExecutionApi,
      BACKGROUND_CONTEXT,
    ),
  ).rejects.toThrow("Invalid Ward swap quote request.");

  const failing = createWardSwapTool(async () => {
    throw new Error("Ward quote failed");
  });
  await expect(
    failing.execute(
      { from: "HBAR", to: "USDC", amount: "4" },
      {} as ToolExecutionApi,
      BACKGROUND_CONTEXT,
    ),
  ).rejects.toThrow("Ward quote failed");
});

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
  createSwapTool,
  type SwapToolArgs,
  swapToolParameters,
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

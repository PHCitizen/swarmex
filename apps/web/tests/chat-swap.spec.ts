import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import type { ToolExecutionApi } from "@earendil-works/pi-durable";
import { expect, test } from "@playwright/test";
import {
  createSaucerSwap,
  type SigningCredentials,
  type SwapQuote,
  type SwapRequest,
} from "@swarmex/saucerswap";
import { createSwapTool } from "../src/agent-tools";
import {
  createChatSwapHandler,
  prepareChatSwap,
} from "../src/chat/swap/swap-tools";
import { createSwapSession, type SwapClient } from "../src/swap/swap-session";
import { SigningSession } from "../src/swap-settings/signing-session";

const quote: SwapQuote = {
  from: "HBAR",
  to: "USDC",
  mode: "exact-in",
  amountIn: "0.01",
  amountOut: "0.001",
  minAmountOut: "0.000995",
  route: ["HBAR", "USDC"],
  expiresAt: "2030-01-01T00:00:00Z",
};

function setup(overrides: Partial<SwapClient> = {}) {
  const signing = new SigningSession();
  signing.update("0.0.42", "page-only-secret");
  const requests: SwapRequest[] = [];
  const executions: { quote: SwapQuote; credentials: SigningCredentials }[] =
    [];
  const client = createSaucerSwap({ network: "testnet" });
  const session = createSwapSession({
    signing,
    autoRefreshMs: false,
    client: {
      ...client,
      quoteSwap: async (request) => {
        requests.push(request);
        return request.mode === "exact-out"
          ? {
              ...quote,
              mode: "exact-out",
              amountOut: request.amount,
              maxAmountIn: "0.01005",
            }
          : { ...quote, amountIn: request.amount };
      },
      executeQuotedSwap: async (original, credentials) => {
        executions.push({ quote: original, credentials });
        return { status: "confirmed", transactions: [] };
      },
      ...overrides,
    },
  });
  return { signing, requests, executions, session };
}

test("Swap 0.01 HBAR to USD prepares USDC and signs the original quote only after human confirmation", async () => {
  const { session, requests, executions } = setup();
  try {
    const result = await prepareChatSwap(session, {
      from: " hbar ",
      to: "usd",
      amount: "0.01",
    });
    expect(requests).toEqual([{ from: "HBAR", to: "USDC", amount: "0.01" }]);
    expect(result.status).toBe("awaiting-human-confirmation");
    expect(JSON.stringify(result)).not.toContain("page-only-secret");
    expect(executions).toEqual([]);
    expect(await session.execute(undefined)).toBe(false);
    expect(await session.execute(session.confirm())).toBe(true);
    expect(executions).toEqual([
      {
        quote: result.quote,
        credentials: { accountId: "0.0.42", privateKey: "page-only-secret" },
      },
    ]);
    expect(executions[0].quote).toBe(result.quote);
    expect(await session.execute(session.confirm())).toBe(false);
  } finally {
    session.dispose();
  }
});

test("new chat quotes and changed settings invalidate previous confirmation", async () => {
  const { session, signing, executions } = setup();
  try {
    await prepareChatSwap(session, {
      from: "HBAR",
      to: "USDC",
      amount: "0.01",
    });
    const first = session.confirm();
    await prepareChatSwap(session, {
      from: "HBAR",
      to: "USDC",
      amount: "0.02",
    });
    expect(await session.execute(first)).toBe(false);
    const second = session.confirm();
    signing.clearKey();
    expect(await session.execute(second)).toBe(false);
    expect(executions).toEqual([]);
  } finally {
    session.dispose();
  }
});

test("unsupported chat assets fail without requesting a quote or signing", async () => {
  const { session, requests, executions } = setup();
  try {
    await expect(
      prepareChatSwap(session, { from: "HBAR", to: "DOGE", amount: "0.01" }),
    ).rejects.toThrow("Choose a supported testnet asset.");
    expect(requests).toEqual([]);
    expect(executions).toEqual([]);
  } finally {
    session.dispose();
  }
});

test("chat can quote without signing credentials and preserves exact-output terms", async () => {
  const { session, signing, requests, executions } = setup();
  try {
    signing.clearKey();
    await prepareChatSwap(session, {
      from: "HBAR",
      to: "USD",
      amount: "1",
      mode: "exact-out",
      slippageBps: 100,
    });
    expect(requests).toEqual([
      {
        from: "HBAR",
        to: "USDC",
        amount: "1",
        mode: "exact-out",
        slippageBps: 100,
      },
    ]);
    expect(session.confirm()).toBeUndefined();
    expect(executions).toEqual([]);
  } finally {
    session.dispose();
  }
});

test("quote failures are reported without authorizing an attempt", async () => {
  const { session, executions } = setup({
    quoteSwap: async () => {
      throw new Error("Mirror Node unavailable");
    },
  });
  try {
    await expect(
      prepareChatSwap(session, { from: "HBAR", to: "USD", amount: "0.01" }),
    ).rejects.toThrow("Mirror Node unavailable");
    expect(session.current().quoteState).toEqual({
      status: "error",
      message: "Mirror Node unavailable",
    });
    expect(session.confirm()).toBeUndefined();
    expect(executions).toEqual([]);
  } finally {
    session.dispose();
  }
});

test("another chat request cannot replace a quote while its confirmed swap is running", async () => {
  let finish!: () => void;
  const { session, requests } = setup({
    executeQuotedSwap: async () => {
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      return { status: "unknown", transactions: [] };
    },
  });
  try {
    await prepareChatSwap(session, {
      from: "HBAR",
      to: "USD",
      amount: "0.01",
    });
    const attempt = session.execute(session.confirm());
    await expect(
      prepareChatSwap(session, { from: "HBAR", to: "USD", amount: "0.02" }),
    ).rejects.toThrow("A swap is already running.");
    expect(requests).toHaveLength(1);
    finish();
    await attempt;
    expect(session.current().attempt?.status).toBe("unknown");
  } finally {
    session.dispose();
  }
});

test("createChatSwapHandler adapts SwapSession for createSwapTool", async () => {
  const { session, requests } = setup();
  try {
    const tool = createSwapTool(createChatSwapHandler(session));
    const result = await tool.execute(
      { from: "HBAR", to: "USD", amount: "0.25" },
      {} as ToolExecutionApi,
      BACKGROUND_CONTEXT,
    );
    expect(requests).toEqual([{ from: "HBAR", to: "USDC", amount: "0.25" }]);
    expect("output" in result && result.output?.[0]).toMatchObject({
      type: "text",
    });
    const text =
      "output" in result &&
      result.output?.[0]?.type === "text" &&
      result.output[0].text;
    expect(typeof text).toBe("string");
    const parsed = JSON.parse(text as string);
    expect(parsed.status).toBe("awaiting-human-confirmation");
    expect(parsed.quote.from).toBe("HBAR");
    expect(parsed.quote.to).toBe("USDC");
    expect(parsed.quote.amountIn).toBe("0.25");
  } finally {
    session.dispose();
  }
});

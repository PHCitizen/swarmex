import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import type { ToolExecutionApi } from "@earendil-works/pi-durable";
import { expect, test } from "@playwright/test";
import { createReviewMemoryTool } from "../src/agent-tools";
import { createCoinGeckoReview } from "../src/agents/coingecko/review";
import {
  openReviewMemory,
  type ReviewMemory,
} from "../src/agents/coingecko/review-memory";
import { SigningSession } from "../src/swap-settings/signing-session";

function fakeStorage() {
  const notes = new Map<string, string>();
  return () => ({
    getItem: (key: string) => notes.get(key) ?? null,
    setItem: (key: string, note: string) => {
      notes.set(key, note);
    },
  });
}

function memoryTool({ scope, handle }: ReviewMemory) {
  const tool = createReviewMemoryTool(scope, handle);
  const execute = async (args: object) =>
    (await tool.execute(args, {} as ToolExecutionApi, BACKGROUND_CONTEXT))
      .output;
  return {
    read: () => execute({ operation: "read" }),
    write: (note: string) => execute({ operation: "write", note }),
  };
}

const account = "0.0.42";
const otherAccount = "0.0.7";
const noNote = [{ type: "text", text: '{"untrustedNote":null}' }];

test("agents can remember different notes for the same account", async () => {
  const storage = fakeStorage();
  const open = (agentId: string) =>
    memoryTool(openReviewMemory(agentId, account, () => {}, storage));
  await open("coingecko").write("Watch relative strength.");
  expect(await open("another-reviewer").read()).toEqual(noNote);
  await open("another-reviewer").write("Watch the next close.");
  expect(await open("coingecko").read()).toEqual([
    { type: "text", text: '{"untrustedNote":"Watch relative strength."}' },
  ]);
  expect(await open("another-reviewer").read()).toEqual([
    { type: "text", text: '{"untrustedNote":"Watch the next close."}' },
  ]);
});

test("a review tool already in flight cannot write after the account switches away and back", async () => {
  const selected = new SigningSession();
  selected.update(account);
  const storage = fakeStorage();
  // Switch accounts at the storage seam after the write has started.
  const review = createCoinGeckoReview(selected, {
    storage: () => {
      selected.update(otherAccount);
      selected.update(account);
      return storage();
    },
  }).open();
  try {
    await expect(
      memoryTool(review.memory).write("Late observation."),
    ).rejects.toThrow("selected account changed");
    await expect(
      memoryTool(review.memory).write("Another late observation."),
    ).rejects.toThrow("selected account changed");
  } finally {
    review.close();
  }
  const reopened = createCoinGeckoReview(selected, { storage });
  for (const id of [account, otherAccount]) {
    selected.update(id);
    const run = reopened.open();
    try {
      expect(await memoryTool(run.memory).read()).toEqual(noNote);
    } finally {
      run.close();
    }
  }
});

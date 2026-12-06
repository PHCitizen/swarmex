# Agent tools

AI chat tools live in `apps/web/src/agent-tools/*.ts`, separated from the domain modules that back them. A tool accepts a `(args: Args) => Promise<string>` handler; the consuming module (such as `chat/`) owns the domain adapter and wires its own tools from the domain session it receives.

## Define a tool

Place each tool in `apps/web/src/agent-tools/<tool>.ts`, depending only on `@earendil-works/pi-durable` and `@sinclair/typebox`.

1. Export the TypeBox schema (`<name>ToolParameters`), derived argument type (`Static<typeof ...>`), and handler type (`(args: Args) => Promise<string>`).
2. Export `create<Name>Tool(handler)` using `defineTool`, returning `{ output: [{ type: "text", text: await handler(args as Args) }] }`.

```ts
import { defineTool } from "@earendil-works/pi-durable";
import { type Static, Type } from "@sinclair/typebox";

export const swapToolParameters = Type.Object({
  from: Type.String(),
  to: Type.String(),
  amount: Type.String({ description: "Decimal amount, e.g. 0.01" }),
});

export type SwapToolArgs = Static<typeof swapToolParameters>;
export type SwapToolHandler = (args: SwapToolArgs) => Promise<string>;

export function createSwapTool(handler: SwapToolHandler) {
  return defineTool({
    name: "swap",
    description: "...",
    parameters: swapToolParameters,
    execute: async (args) => ({
      output: [{ type: "text", text: await handler(args as SwapToolArgs) }],
    }),
  });
}
```

## Register tools

Compose tool builders in `apps/web/src/agent-tools/index.ts`. Export `AgentToolHandlers`, `createAgentTools(handlers)`, `OrchestratorToolHandlers`, and `createOrchestratorTools(handlers)`, returning `undefined` when empty so runtimes install nothing for unconfigured toolsets. The Council guide gets the configured swap and review tools together in an isolated routing pass. `createOrchestratorTools` composes the conversational orchestrator toolset (`swap` and `council_memory`), keeping `run_coingecko_review` out of the conversational pass. `createCoinGeckoReviewerTools` composes the separate child toolset with handlers bound to that run. `createWardTools` (`apps/web/src/agent-tools/ward-swap.ts`) builds the single-use, quote-only `swap` tool exposed exclusively to an active `council-ward:*` review, bound to Tess's pair and exact input amount without signing or auto-spend access. `createCouncilMemoryTool` (`apps/web/src/agent-tools/council-memory.ts`) reads and updates only per-wallet Tess and Ward notes and cannot toggle **Allow agent to auto-spend based on rules**.

## Adapt and wire in the consumer

Keep domain logic and session adapters in the consuming feature module (for example `apps/web/src/chat/swap/swap-tools.ts`), written in plain TypeScript without `@earendil-works/pi-durable` or `@sinclair/typebox`:

- Export the testable core action returning structured data (`prepareChatSwap(swap, request)`).
- Export a thin handler adapter returning `Promise<string>` (`createChatSwapHandler(swap)`).

Accept only the domain session (`swap?: SwapEntries`) at the feature boundary (`apps/web/src/chat/browser-completion-runtime.ts`). Instantiate `createAgentTools({ swap: createChatSwapHandler(swap) })` and `createOrchestratorTools({ swap: createChatSwapHandler(swap), ... })` inside the feature runtime rather than in `main.tsx`, and attach extensions only to the conversations authorized to call them. The browser completion runtime checks the active conversation ID, one-use grant (for the routing pass), and recognized action (if any) at execution; schemas do not authorize calls. The routing pass uses only user questions, not Character dialogue or tool results from earlier turns, keeping `run_coingecko_review` isolated while allowing the conversational orchestrator to prepare quote-only swaps.

A reusable memory builder takes a scope string and a binder at setup. The binder supplies the consumer's already-scoped args-only handler; the scope is not part of the model-facing arguments. Storage and wire formatting stay in the consumer.

**Durable delegation exception:** `run_coingecko_review` forwards its execution API and context to the runtime adapter. The child must be owned by the running tool task so it can execute while the parent waits and be cancelled with it. Calling back into the serialized browser completion queue would deadlock. Verdict, memory, and swap handlers don't need this API.

## Completion checks

Verify every change against these four bounds before finishing:

1. `apps/web/src/agent-tools/` imports only `@earendil-works/pi-durable` and `@sinclair/typebox`.
2. Domain adapters remain plain TypeScript and stay decoupled from `pi-durable`.
3. Parent entry points (`main.tsx`) pass the domain session; the feature runtime constructs its own tools.
4. Direct tests cover schema validation (`Check`), handler delegation/errors through `tool.execute`, and the domain adapter (`createChatSwapHandler`).

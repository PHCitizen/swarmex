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

Compose tool builders in `apps/web/src/agent-tools/index.ts`. Export `AgentToolHandlers` (optional handler map) and `createAgentTools(handlers)`, returning `defineExtension({ name, tools })` when at least one handler is present or `undefined` when empty so runtimes install nothing for unconfigured toolsets.

## Adapt and wire in the consumer

Keep domain logic and session adapters in the consuming feature module (for example `apps/web/src/chat/swap/swap-tools.ts`), written in plain TypeScript without `@earendil-works/pi-durable` or `@sinclair/typebox`:

- Export the testable core action returning structured data (`prepareChatSwap(swap, request)`).
- Export a thin handler adapter returning `Promise<string>` (`createChatSwapHandler(swap)`).

Accept only the domain session (`swap?: SwapSession`) at the feature boundary (`apps/web/src/chat/browser-completion-runtime.ts`). Instantiate `createAgentTools({ swap: createChatSwapHandler(swap) })` inside the feature runtime rather than in `main.tsx`, and attach extensions only to the conversations authorized to call them (`council-guide:` sessions).

## Completion checks

Verify every change against these four bounds before finishing:

1. `apps/web/src/agent-tools/` imports only `@earendil-works/pi-durable` and `@sinclair/typebox`.
2. Domain adapters remain plain TypeScript and stay decoupled from `pi-durable`.
3. Parent entry points (`main.tsx`) pass the domain session; the feature runtime constructs its own tools.
4. Direct tests cover schema validation (`Check`), handler delegation/errors through `tool.execute`, and the domain adapter (`createChatSwapHandler`).

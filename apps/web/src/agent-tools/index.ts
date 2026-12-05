import { defineExtension } from "@earendil-works/pi-durable";
import { createSwapTool, type SwapToolHandler } from "./swap";

export {
  createSwapTool,
  type SwapToolArgs,
  type SwapToolHandler,
  swapToolParameters,
} from "./swap";

export type AgentToolHandlers = Readonly<{
  swap?: SwapToolHandler;
}>;

/** Build the pi-durable extension for configured AI chat tools. */
export function createAgentTools(handlers: AgentToolHandlers) {
  const tools = handlers.swap ? [createSwapTool(handlers.swap)] : [];
  if (tools.length === 0) return undefined;
  return defineExtension({
    name: "council-swap",
    tools,
  });
}

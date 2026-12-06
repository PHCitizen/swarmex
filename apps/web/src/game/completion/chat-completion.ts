export type ChatMessage = Readonly<{
  role: "system" | "user" | "assistant";
  content: string;
}>;

export type WardSwapToolHandler = (args: {
  from: string;
  to: string;
  amount: string;
}) => Promise<string>;

export type ChatCompletionOptions = Readonly<{
  sessionId: string;
  agentId?: string;
  councilQuestion?: string;
  councilDialogueOffset?: number;
  intent?: "coingecko-review" | "swap";
  wardSwap?: WardSwapToolHandler;
}>;

export type ChatCompletion = Readonly<{
  createChatCompletion(
    messages: readonly ChatMessage[],
    options: ChatCompletionOptions,
  ): Promise<string>;
}>;

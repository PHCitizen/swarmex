export type ChatMessage = Readonly<{
  role: "system" | "user" | "assistant";
  content: string;
}>;

export type ChatCompletionOptions = Readonly<{
  sessionId: string;
  model?: string;
  councilQuestion?: string;
  intent?: "coingecko-review" | "swap";
}>;

export type ChatCompletion = Readonly<{
  createChatCompletion(
    messages: readonly ChatMessage[],
    options: ChatCompletionOptions,
  ): Promise<string>;
}>;

export type ChatMessage = Readonly<{
  role: "system" | "user" | "assistant";
  content: string;
}>;

export type ChatCompletionOptions = Readonly<{
  sessionId: string;
}>;

export type ChatCompletion = Readonly<{
  createChatCompletion(
    messages: readonly ChatMessage[],
    options: ChatCompletionOptions,
  ): Promise<string>;
}>;

import * as t from "@sinclair/typebox";

const message = t.Object({
  role: t.Union([
    t.Literal("system"),
    t.Literal("user"),
    t.Literal("assistant"),
  ]),
  content: t.String(),
});

const requested = t.Object({
  type: t.Literal("chat:completion-request"),
  requestId: t.String({ minLength: 1 }),
  sessionId: t.String({ minLength: 1 }),
  messages: t.Array(message),
  // The guide routes tools using the raw question, without Character dialogue.
  councilQuestion: t.Optional(t.String({ minLength: 1 })),
  // Number of earlier Council lines omitted from this rolling dialogue window.
  councilDialogueOffset: t.Optional(t.Integer({ minimum: 0 })),
  // Set by the chat session from the current user's raw turn, never model input.
  intent: t.Optional(
    t.Union([t.Literal("coingecko-review"), t.Literal("swap")]),
  ),
  // Set by an active Ward risk review to expose the quote-only swap tool.
  wardReview: t.Optional(t.Literal(true)),
});

const succeeded = t.Object({
  type: t.Literal("chat:completion-succeeded"),
  requestId: t.String({ minLength: 1 }),
  sessionId: t.String({ minLength: 1 }),
  text: t.String(),
});

const failed = t.Object({
  type: t.Literal("chat:completion-failed"),
  requestId: t.String({ minLength: 1 }),
  sessionId: t.String({ minLength: 1 }),
  message: t.String(),
});

const wardQuoteRequested = t.Object({
  type: t.Literal("chat:ward-quote-request"),
  requestId: t.String({ minLength: 1 }),
  quoteRequestId: t.String({ minLength: 1 }),
  sessionId: t.String({ minLength: 1 }),
  from: t.String({ minLength: 1 }),
  to: t.String({ minLength: 1 }),
  amount: t.String({ minLength: 1 }),
});

const wardQuoteSucceeded = t.Object({
  type: t.Literal("chat:ward-quote-succeeded"),
  requestId: t.String({ minLength: 1 }),
  quoteRequestId: t.String({ minLength: 1 }),
  sessionId: t.String({ minLength: 1 }),
  output: t.String(),
});

const wardQuoteFailed = t.Object({
  type: t.Literal("chat:ward-quote-failed"),
  requestId: t.String({ minLength: 1 }),
  quoteRequestId: t.String({ minLength: 1 }),
  sessionId: t.String({ minLength: 1 }),
  message: t.String(),
});

export const eventValidation = t.Union([
  requested,
  succeeded,
  failed,
  wardQuoteRequested,
  wardQuoteSucceeded,
  wardQuoteFailed,
]);

export type Events = t.Static<typeof eventValidation>;

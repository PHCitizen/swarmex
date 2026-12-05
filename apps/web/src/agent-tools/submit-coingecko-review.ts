import { type ConversationId, defineTool } from "@earendil-works/pi-durable";
import { type Static, Type } from "@sinclair/typebox";
import { Check } from "@sinclair/typebox/value";

export const submitCoinGeckoReviewToolParameters = Type.Object(
  {
    verdicts: Type.Array(
      Type.Object(
        {
          candidateId: Type.String({ minLength: 1 }),
          verdict: Type.Union([Type.Literal("APPROVE"), Type.Literal("VETO")]),
          reason: Type.String({ minLength: 1, maxLength: 500, pattern: "\\S" }),
        },
        { additionalProperties: false },
      ),
    ),
  },
  { additionalProperties: false },
);

export type SubmitCoinGeckoReviewToolArgs = Static<
  typeof submitCoinGeckoReviewToolParameters
>;
export type SubmitCoinGeckoReviewToolHandler = (
  args: SubmitCoinGeckoReviewToolArgs,
) => Promise<string>;

export function createSubmitCoinGeckoReviewTool(
  handlerFor: (child: ConversationId) => SubmitCoinGeckoReviewToolHandler,
) {
  return defineTool({
    name: "submit_coingecko_review",
    description:
      "Submit one APPROVE or VETO with a reason for each candidate ID. Do not add candidates or change evidence.",
    parameters: submitCoinGeckoReviewToolParameters,
    execute: async (args, api) => {
      if (!Check(submitCoinGeckoReviewToolParameters, args))
        throw new Error("Invalid CoinGecko verdict submission.");
      return {
        output: [
          { type: "text", text: await handlerFor(api.conversationId)(args) },
        ],
      };
    },
  });
}

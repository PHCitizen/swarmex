import * as t from "@sinclair/typebox";

const start = t.Object({
  type: t.Literal("council:start"),
  headlines: t.String({ minLength: 1 }),
  // News-driven meetings carry evidence, even if none of the selected items qualify.
  eligibleNews: t.Optional(
    t.Array(
      t.Object({
        sourceUrl: t.String({ minLength: 1 }),
        identity: t.String({ minLength: 1 }),
        sourceDisplayName: t.String({ minLength: 1 }),
        title: t.String({ minLength: 1 }),
      }),
    ),
  ),
});
const end = t.Object({ type: t.Literal("council:end") });

export const eventValidation = t.Union([start, end]);
export type Events = t.Static<typeof eventValidation>;

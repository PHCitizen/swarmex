import * as t from "@sinclair/typebox";

export const eventValidation = t.Union([
  t.Object({ type: t.Literal("news:added") }),
]);
export type Events = t.Static<typeof eventValidation>;

import * as t from "@sinclair/typebox";

const move = t.Object({
  type: t.Literal("character:move"),
  agentId: t.String(),
  x: t.Integer(),
  y: t.Integer(),
  sitOnArrival: t.Optional(t.Boolean()),
});

export const eventValidation = t.Union([move]);
export type Events = t.Static<typeof eventValidation>;

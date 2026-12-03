import * as t from "@sinclair/typebox";

const move = t.Object({
  type: t.Literal("character:move"),
  agentId: t.String(),
  x: t.Integer(),
  y: t.Integer(),
  sitOnArrival: t.Optional(t.Boolean()),
});

const speak = t.Object({
  type: t.Literal("character:speak"),
  agentId: t.String(),
  text: t.String(),
});

export const eventValidation = t.Union([move, speak]);
export type Events = t.Static<typeof eventValidation>;

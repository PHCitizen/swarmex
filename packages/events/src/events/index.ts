import * as t from "@sinclair/typebox";

const councilStart = t.Object({ type: t.Literal("council:start") });

const characterMove = t.Object({
  type: t.Literal("character:move"),
  agentId: t.String(),
  x: t.Integer(),
  y: t.Integer(),
  sitOnArrival: t.Optional(t.Boolean()),
});

export const eventValidation = t.Union([councilStart, characterMove]);
export type Events = t.Static<typeof eventValidation>;

import * as t from "@sinclair/typebox";

const move = t.Object({
  type: t.Literal("character:move"),
  moveId: t.String(),
  agentId: t.String(),
  x: t.Integer(),
  y: t.Integer(),
  sitOnArrival: t.Optional(t.Boolean()),
});

const moveSucceeded = t.Object({
  type: t.Literal("character:move-succeeded"),
  moveId: t.String(),
  agentId: t.String(),
  x: t.Integer(),
  y: t.Integer(),
  sat: t.Boolean(),
});

const moveFailed = t.Object({
  type: t.Literal("character:move-failed"),
  moveId: t.String(),
  agentId: t.String(),
});

const speak = t.Object({
  type: t.Literal("character:speak"),
  agentId: t.String(),
  text: t.String(),
  durationMs: t.Optional(t.Integer({ minimum: 1 })),
});

const thinking = t.Object({
  type: t.Literal("character:thinking"),
  agentId: t.String(),
  requestId: t.String(),
  active: t.Boolean(),
});

export const eventValidation = t.Union([
  move,
  moveSucceeded,
  moveFailed,
  speak,
  thinking,
]);
export type Events = t.Static<typeof eventValidation>;

import * as t from "@sinclair/typebox";

const start = t.Object({ type: t.Literal("council:start") });

export const eventValidation = t.Union([start]);
export type Events = t.Static<typeof eventValidation>;

import * as t from "@sinclair/typebox";
import { newsItemValidation } from "./news";

const start = t.Object({
  type: t.Literal("council:start"),
  headlines: t.String({ minLength: 1 }),
  newsItems: t.Optional(t.Array(newsItemValidation, { minItems: 1 })),
});
const end = t.Object({ type: t.Literal("council:end") });

export const eventValidation = t.Union([start, end]);
export type Events = t.Static<typeof eventValidation>;

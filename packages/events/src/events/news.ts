import * as t from "@sinclair/typebox";

const added = t.Object({ type: t.Literal("news:added") });
const delivered = t.Object({ type: t.Literal("news:delivered") });

export const newsItemValidation = t.Object({
  type: t.Literal("news:item"),
  sourceUrl: t.String({ minLength: 1 }),
  sourceDisplayName: t.String({ minLength: 1 }),
  identity: t.String({ minLength: 1 }),
  title: t.String(),
  cursor: t.Integer({ minimum: 1 }),
  publishedAt: t.Optional(t.String({ minLength: 1 })),
  articleUrl: t.Optional(t.String({ minLength: 1 })),
});

export const eventValidation = t.Union([added, delivered, newsItemValidation]);
export type Events = t.Static<typeof eventValidation>;

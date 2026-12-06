import * as t from "@sinclair/typebox";

const added = t.Object({ type: t.Literal("news:added") });
const delivered = t.Object({ type: t.Literal("news:delivered") });

const item = t.Object({
  type: t.Literal("news:item"),
  sourceUrl: t.String({ minLength: 1 }),
  sourceDisplayName: t.String({ minLength: 1 }),
  identity: t.String({ minLength: 1 }),
  title: t.String(),
  cursor: t.Integer({ minimum: 1 }),
  verificationStatus: t.Optional(
    t.Union([
      t.Literal("CONFIRMED"),
      t.Literal("UNCONFIRMED"),
      t.Literal("FALSE"),
    ]),
  ),
});

export const eventValidation = t.Union([added, delivered, item]);
export type Events = t.Static<typeof eventValidation>;

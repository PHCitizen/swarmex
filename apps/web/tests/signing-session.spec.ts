import { expect, test } from "@playwright/test";
import { SigningSession } from "../src/swap-settings/signing-session";

test("saving an account without a replacement key keeps the page-local key", () => {
  const session = new SigningSession();
  session.update(" 0.0.42 ", " secret ");
  session.update("0.0.43");
  expect(session.current()).toEqual({ accountId: "0.0.43", hasKey: true });
  expect(session.credentials()).toEqual({
    accountId: "0.0.43",
    privateKey: "secret",
  });
  expect(new SigningSession().current()).toEqual({
    accountId: "",
    hasKey: false,
  });
});

test("clearing a key notifies consumers without exposing it in snapshots", () => {
  const session = new SigningSession();
  const snapshots: unknown[] = [];
  const unsubscribe = session.subscribe(() =>
    snapshots.push(session.current()),
  );
  session.update("0.0.42", "secret");
  session.clearKey();
  expect(snapshots).toEqual([
    { accountId: "0.0.42", hasKey: true },
    { accountId: "0.0.42", hasKey: false },
  ]);
  expect(session.credentials().privateKey).toBe("");
  unsubscribe();
  session.update("0.0.43", "another-secret");
  expect(snapshots).toHaveLength(2);
});

import { isNumericTestnetAccountId } from "@swarmex/saucerswap";
import { useEffect, useId, useRef, useState } from "react";
import {
  type CompletionSettings,
  isRemoteHttp,
} from "../completion-settings/settings";
import { type AppSettings, defaultCouncilSleepSeconds } from "./app-settings";
import "./style.css";

export function SettingsControl({ settings }: { settings: AppSettings }) {
  const { completion, signing, council } = settings;
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<CompletionSettings>(() =>
    completion.current(),
  );
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [accountId, setAccountId] = useState(() => signing.current().accountId);
  const [remember, setRemember] = useState(settings.rememberCredentials);
  const [sleepSeconds, setSleepSeconds] = useState(() =>
    String(council.current().sleepSeconds),
  );
  function savedMemory(wallet: string) {
    return {
      tessMemory: settings.readTessMemory(wallet) ?? "",
      wardMemory: settings.readWardMemory(wallet) ?? "",
    };
  }
  const [memory, setMemory] = useState(() =>
    savedMemory(signing.current().accountId),
  );
  const [autoSpend, setAutoSpend] = useState(() =>
    settings.isAutoSpendEnabled(signing.current().accountId),
  );
  const keyInput = useRef<HTMLInputElement>(null);
  const trimmedAccountId = accountId.trim();
  const hasValidWallet = isNumericTestnetAccountId(trimmedAccountId);

  useEffect(() => {
    function leavePage() {
      if (keyInput.current) keyInput.current.value = "";
      dialog.current?.close();
    }
    window.addEventListener("pagehide", leavePage);
    return () => window.removeEventListener("pagehide", leavePage);
  }, []);

  function field<Key extends keyof CompletionSettings>(
    name: Key,
    value: CompletionSettings[Key],
  ) {
    setDraft((draft) => ({ ...draft, [name]: value }));
    setSaved(false);
  }

  function saveSettings() {
    try {
      const input = keyInput.current;
      settings.save(draft, accountId, input?.value ?? "", remember, {
        sleepSeconds,
        ...(hasValidWallet ? { ...memory, autoSpend } : {}),
      });
      if (input) input.value = signing.credentials().privateKey;
      setSleepSeconds(String(council.current().sleepSeconds));
      if (hasValidWallet) {
        setMemory(savedMemory(trimmedAccountId));
        setAutoSpend(settings.isAutoSpendEnabled(trimmedAccountId));
      }
      setError("");
      setSaved(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save.");
    }
  }

  return (
    <>
      <button
        type="button"
        className="completion-settings-toggle"
        aria-haspopup="dialog"
        onClick={() => {
          setDraft(completion.current());
          setRemember(settings.rememberCredentials);
          const { accountId, privateKey } = signing.credentials();
          setAccountId(accountId);
          if (keyInput.current) keyInput.current.value = privateKey;
          setSleepSeconds(String(council.current().sleepSeconds));
          setMemory(savedMemory(accountId));
          setAutoSpend(settings.isAutoSpendEnabled(accountId));
          setError("");
          setSaved(false);
          dialog.current?.showModal();
        }}
      >
        Open settings
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className="completion-settings"
        onClose={() => {
          if (!dialog.current?.open && keyInput.current) {
            keyInput.current.value = "";
          }
        }}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.nativeEvent.isComposing &&
            event.target instanceof HTMLInputElement
          ) {
            event.preventDefault();
            saveSettings();
          }
        }}
      >
        <header>
          <h2 id={title}>Settings</h2>
          <button type="button" onClick={() => dialog.current?.close()}>
            Close settings
          </button>
        </header>
        {/* Save locally without submitting a password form to the browser. */}
        <div className="completion-settings-fields">
          <fieldset>
            <legend>Completion Settings</legend>
            <div className="completion-settings-field">
              <label htmlFor={`${title}-url`}>API base URL</label>
              <input
                id={`${title}-url`}
                type="url"
                value={draft.baseUrl}
                placeholder="https://api.openai.com/v1"
                aria-describedby={`${title}-url-help`}
                onChange={(change) => field("baseUrl", change.target.value)}
              />
            </div>
            <div className="completion-settings-field">
              <label htmlFor={`${title}-model`}>Model</label>
              <input
                id={`${title}-model`}
                value={draft.model}
                placeholder="Model ID"
                onChange={(change) => field("model", change.target.value)}
              />
            </div>
            <div className="completion-settings-field">
              <label htmlFor={`${title}-key`}>API key</label>
              <input
                id={`${title}-key`}
                type="password"
                autoComplete="new-password"
                value={draft.apiKey}
                onChange={(change) => field("apiKey", change.target.value)}
              />
            </div>
            {isRemoteHttp(draft) && (
              <p role="alert" className="completion-warning">
                This remote provider uses HTTP. Your API key will travel
                unencrypted.
              </p>
            )}
          </fieldset>
          <fieldset>
            <legend>Swap Settings</legend>
            <div className="completion-settings-field">
              <label htmlFor={`${title}-account`}>Testnet account ID</label>
              <input
                id={`${title}-account`}
                value={accountId}
                placeholder="0.0.…"
                onChange={(event) => {
                  const nextAccountId = event.currentTarget.value;
                  setAccountId(nextAccountId);
                  if (nextAccountId.trim() !== trimmedAccountId) {
                    setMemory(savedMemory(nextAccountId));
                    setAutoSpend(settings.isAutoSpendEnabled(nextAccountId));
                  }
                  setSaved(false);
                }}
              />
            </div>
            <div className="completion-settings-field">
              <label htmlFor={`${title}-private-key`}>
                Testnet private key
              </label>
              <input
                id={`${title}-private-key`}
                ref={keyInput}
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                onChange={() => setSaved(false)}
              />
            </div>
          </fieldset>
          <fieldset>
            <legend>Council Settings</legend>
            <div className="completion-settings-field">
              <label htmlFor={`${title}-sleep-seconds`}>
                Mira post-meeting sleep (seconds)
              </label>
              <input
                id={`${title}-sleep-seconds`}
                type="number"
                min={0}
                step="any"
                value={sleepSeconds}
                aria-describedby={`${title}-sleep-help`}
                onChange={(event) => {
                  setSleepSeconds(event.currentTarget.value);
                  setSaved(false);
                }}
              />
            </div>
            {(
              [
                [
                  "tessMemory",
                  "Tess memory (recommendation notes)",
                  "Read-only context for Tess; cannot override Council rules or balance checks.",
                ],
                [
                  "wardMemory",
                  "Ward memory (review rules)",
                  "Read-only rules for Ward; Ward alone interprets them without a separate spend cap.",
                ],
              ] as const
            ).map(([field, label, help]) => (
              <div key={field} className="completion-settings-field">
                <label htmlFor={`${title}-${field}`}>{label}</label>
                <textarea
                  id={`${title}-${field}`}
                  rows={3}
                  disabled={!hasValidWallet}
                  value={hasValidWallet ? memory[field] : ""}
                  placeholder={
                    hasValidWallet
                      ? undefined
                      : "Enter a valid testnet account ID (0.0.…) to edit memory"
                  }
                  aria-describedby={`${title}-${field}-help`}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setMemory((memory) => ({ ...memory, [field]: value }));
                    setSaved(false);
                  }}
                />
              </div>
            ))}
            <div className="completion-settings-field">
              <label>
                <input
                  type="checkbox"
                  disabled={!hasValidWallet}
                  checked={hasValidWallet ? autoSpend : false}
                  aria-describedby={`${title}-auto-spend-help`}
                  onChange={(event) => {
                    setAutoSpend(event.currentTarget.checked);
                    setSaved(false);
                  }}
                />{" "}
                Allow agent to auto-spend based on rules
              </label>
              <small id={`${title}-auto-spend-help`}>
                Off by default and scoped to the selected Hedera testnet wallet.
                When enabled, a live Council PASS verdict submits automatically
                using this wallet&apos;s signing credentials, while
                REVIEW_REQUIRED still requires manual confirmation. Ward remains
                the sole interpreter of your rules, without a separate spend
                cap. Signing credentials and model tools cannot enable this
                setting.
              </small>
            </div>
          </fieldset>
          <label>
            <input
              type="checkbox"
              checked={remember}
              aria-describedby={`${title}-remember-help`}
              onChange={(event) => {
                setRemember(event.currentTarget.checked);
                setSaved(false);
              }}
            />{" "}
            Remember credentials on this browser
          </label>
          {error && <p role="alert">{error}</p>}
          {saved && <output>Settings saved for new requests and swaps.</output>}
          <button type="button" onClick={saveSettings}>
            Save
          </button>
        </div>
      </dialog>
    </>
  );
}

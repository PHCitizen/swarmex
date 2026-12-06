import { isNumericTestnetAccountId } from "@swarmex/saucerswap";
import { useEffect, useId, useRef, useState } from "react";
import {
  type CompletionSettings,
  isRemoteHttp,
} from "../completion-settings/settings";
import {
  type AppSettings,
  councilWalletDisclosure,
  defaultCouncilSleepSeconds,
} from "./app-settings";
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
  const [tessMemory, setTessMemory] = useState(
    () => settings.readTessMemory(signing.current().accountId) ?? "",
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
        ...(hasValidWallet ? { tessMemory } : {}),
      });
      if (input) input.value = signing.credentials().privateKey;
      setSleepSeconds(String(council.current().sleepSeconds));
      if (hasValidWallet) {
        setTessMemory(settings.readTessMemory(trimmedAccountId) ?? "");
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
          setTessMemory(settings.readTessMemory(accountId) ?? "");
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
                  setTessMemory(settings.readTessMemory(nextAccountId) ?? "");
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
              <small id={`${title}-sleep-help`}>
                Default: {defaultCouncilSleepSeconds} seconds. Set to 0 to skip
                the cooldown.
              </small>
            </div>
            <div className="completion-settings-field">
              <label htmlFor={`${title}-tess-memory`}>
                Tess memory (recommendation notes)
              </label>
              <textarea
                id={`${title}-tess-memory`}
                rows={3}
                disabled={!hasValidWallet}
                value={hasValidWallet ? tessMemory : ""}
                placeholder={
                  hasValidWallet
                    ? "Optional recommendation context for Tess on this wallet"
                    : "Enter a valid testnet account ID (0.0.…) to edit Tess’s memory"
                }
                aria-describedby={`${title}-tess-memory-help`}
                onChange={(event) => {
                  setTessMemory(event.currentTarget.value);
                  setSaved(false);
                }}
              />
              <small id={`${title}-tess-memory-help`}>
                Scoped to the selected wallet. Read-only context for Tess;
                cannot override Council rules or balance checks.
              </small>
            </div>
            <p>
              <small>{councilWalletDisclosure}</small>
            </p>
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

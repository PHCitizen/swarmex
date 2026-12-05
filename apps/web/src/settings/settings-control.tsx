import { useEffect, useId, useRef, useState } from "react";
import {
  type CompletionSettings,
  type CompletionSettingsStore,
  isRemoteHttp,
} from "../completion-settings/settings";
import type { SigningSession } from "../swap-settings/signing-session";
import "./style.css";

export function SettingsControl({
  store,
  signing,
}: {
  store: CompletionSettingsStore;
  signing: SigningSession;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<CompletionSettings>(() => store.current());
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [accountId, setAccountId] = useState(() => signing.current().accountId);
  const keyInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function leavePage() {
      if (keyInput.current) keyInput.current.value = "";
      signing.clearKey();
    }
    window.addEventListener("pagehide", leavePage);
    return () => {
      window.removeEventListener("pagehide", leavePage);
      leavePage();
    };
  }, [signing]);

  function field<Key extends keyof CompletionSettings>(
    name: Key,
    value: CompletionSettings[Key],
  ) {
    setDraft((draft) => ({ ...draft, [name]: value }));
    setSaved(false);
  }

  function saveSettings() {
    try {
      store.update(draft);
      const input = keyInput.current;
      signing.update(accountId, input?.value);
      if (input) input.value = signing.credentials().privateKey;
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
          setDraft(store.current());
          const { accountId, privateKey } = signing.credentials();
          setAccountId(accountId);
          if (keyInput.current) keyInput.current.value = privateKey;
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
                  setAccountId(event.currentTarget.value);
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

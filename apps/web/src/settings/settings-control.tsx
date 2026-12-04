import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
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
  const signingView = useSyncExternalStore(signing.subscribe, signing.current);
  const [accountId, setAccountId] = useState(signingView.accountId);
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

  return (
    <>
      <button
        type="button"
        className="completion-settings-toggle"
        aria-haspopup="dialog"
        onClick={() => {
          setDraft(store.current());
          setAccountId(signing.current().accountId);
          if (keyInput.current) keyInput.current.value = "";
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
          if (keyInput.current) keyInput.current.value = "";
        }}
      >
        <header>
          <h2 id={title}>Settings</h2>
          <button type="button" onClick={() => dialog.current?.close()}>
            Close settings
          </button>
        </header>
        <form
          onSubmit={(submit) => {
            submit.preventDefault();
            try {
              store.update(draft);
              signing.update(accountId, keyInput.current?.value || undefined);
              if (keyInput.current) keyInput.current.value = "";
              setError("");
              setSaved(true);
            } catch (reason) {
              setError(
                reason instanceof Error ? reason.message : "Could not save.",
              );
            }
          }}
        >
          <fieldset>
            <legend>Completion Settings</legend>
            <div className="completion-settings-field">
              <label htmlFor={`${title}-protocol`}>Protocol</label>
              <select
                id={`${title}-protocol`}
                value={draft.protocol}
                onChange={(change) =>
                  field("protocol", change.target.value as "http" | "https")
                }
              >
                <option value="https">HTTPS</option>
                <option value="http">HTTP</option>
              </select>
            </div>
            <div className="completion-settings-field">
              <label htmlFor={`${title}-host`}>Host</label>
              <input
                id={`${title}-host`}
                value={draft.host}
                placeholder="api.openai.com"
                onChange={(change) => field("host", change.target.value)}
              />
            </div>
            <div className="completion-settings-field">
              <label htmlFor={`${title}-port`}>Port</label>
              <input
                id={`${title}-port`}
                inputMode="numeric"
                value={draft.port}
                placeholder="Optional"
                onChange={(change) => field("port", change.target.value)}
              />
            </div>
            <div className="completion-settings-field">
              <label htmlFor={`${title}-path`}>API base path</label>
              <input
                id={`${title}-path`}
                value={draft.basePath}
                placeholder="/v1"
                onChange={(change) => field("basePath", change.target.value)}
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
                autoComplete="off"
                value={draft.apiKey}
                onChange={(change) => field("apiKey", change.target.value)}
              />
              <small>The key stays in this tab and is never saved.</small>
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
            <p>
              Use a dedicated Hedera testnet account. The key stays on this
              page.
            </p>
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
                autoComplete="off"
                spellCheck={false}
                placeholder={signingView.hasKey ? "Key set for this page" : ""}
                onChange={() => setSaved(false)}
              />
              <small>
                Leave blank to keep the current key. The key is never saved to
                storage.
              </small>
            </div>
            <button
              type="button"
              onClick={() => {
                if (keyInput.current) keyInput.current.value = "";
                signing.clearKey();
                setSaved(false);
              }}
            >
              Clear key
            </button>
            <small>Clearing the key does not cancel a confirmed attempt.</small>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          {saved && <output>Settings saved for new requests and swaps.</output>}
          <button type="submit">Save</button>
        </form>
      </dialog>
    </>
  );
}

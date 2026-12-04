import { useId, useRef, useState } from "react";
import {
  type CompletionSettings,
  type CompletionSettingsStore,
  isRemoteHttp,
} from "./settings";
import "./style.css";

export function CompletionSettingsControl({
  store,
}: {
  store: CompletionSettingsStore;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<CompletionSettings>(() => store.current());
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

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
        onClick={() => dialog.current?.showModal()}
      >
        Completion Settings
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className="completion-settings"
      >
        <header>
          <h2 id={title}>Completion Settings</h2>
          <button type="button" onClick={() => dialog.current?.close()}>
            Close settings
          </button>
        </header>
        <form
          onSubmit={(submit) => {
            submit.preventDefault();
            try {
              store.update(draft);
              setError("");
              setSaved(true);
            } catch (reason) {
              setError(
                reason instanceof Error ? reason.message : "Could not save.",
              );
            }
          }}
        >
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
          {error && <p role="alert">{error}</p>}
          {saved && <output>Settings saved for new requests.</output>}
          <button type="submit">Save completion settings</button>
        </form>
      </dialog>
    </>
  );
}

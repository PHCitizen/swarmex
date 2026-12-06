import { useState, useSyncExternalStore } from "react";
import { canSendPreset, NewsPresets } from "./news-presets";
import "./style.css";

export default function ManualNewsPage() {
  const [newsPresets] = useState(() => new NewsPresets());
  const { presets, storageWarning } = useSyncExternalStore(
    newsPresets.subscribe,
    newsPresets.current,
  );

  return (
    <main className="manual-news">
      <a href="/">Back to the game</a>
      <h1>Manual News</h1>
      <p>Send simulated news to an isolated test instance.</p>
      <p>News Presets save automatically in this browser.</p>
      <button type="button" onClick={() => newsPresets.add()}>
        Add News Preset
      </button>
      {storageWarning && <p role="alert">{storageWarning}</p>}
      <div className="manual-news-grid">
        {presets.map((preset) => (
          <form
            key={preset.id}
            onSubmit={(event) => {
              event.preventDefault();
              void newsPresets.send(preset.id);
            }}
          >
            <label>
              Source display name
              <input
                required
                value={preset.draft.sourceDisplayName}
                onChange={(event) =>
                  newsPresets.edit(preset.id, {
                    sourceDisplayName: event.target.value,
                  })
                }
              />
            </label>
            <label>
              Source URL
              <input
                required
                type="url"
                value={preset.draft.sourceUrl}
                onChange={(event) =>
                  newsPresets.edit(preset.id, { sourceUrl: event.target.value })
                }
              />
            </label>
            <label>
              Headline
              <input
                required
                value={preset.draft.title}
                onChange={(event) =>
                  newsPresets.edit(preset.id, { title: event.target.value })
                }
              />
            </label>
            <div className="manual-news-actions">
              <button type="submit" disabled={!canSendPreset(preset)}>
                Send
              </button>
              <button
                type="button"
                onClick={() => newsPresets.delete(preset.id)}
              >
                Delete
              </button>
            </div>
            <output>{preset.message}</output>
          </form>
        ))}
      </div>
    </main>
  );
}

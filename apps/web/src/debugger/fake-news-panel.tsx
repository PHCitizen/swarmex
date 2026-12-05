import { useId, useRef, useState } from "react";
import type { AppEvent } from "../app-event";
import {
  buildFakeNewsEvent,
  defaultFakeNewsSources,
  fakeNewsSamples,
} from "./fake-news";

type FakeNewsPanelProps = Readonly<{
  feed: AppEvent;
  ready: boolean;
}>;

export function FakeNewsPanel({ feed, ready }: FakeNewsPanelProps) {
  const id = useId();
  const nextCursor = useRef(1);
  const [sourceDisplayName, setSourceDisplayName] = useState<string>(
    defaultFakeNewsSources[0],
  );
  const [title, setTitle] = useState("");

  const preview = buildFakeNewsEvent(
    { sourceDisplayName, title },
    nextCursor.current,
    "preview",
  );

  return (
    <section aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Fake News</h3>
      <div className="debugger-controls">
        {fakeNewsSamples.map((sample) => (
          <button
            key={sample.label}
            type="button"
            onClick={() => {
              setSourceDisplayName(sample.sourceDisplayName);
              setTitle(sample.title);
            }}
          >
            {sample.label}
          </button>
        ))}
      </div>
      <form
        onSubmit={(submit) => {
          submit.preventDefault();
          if (!ready) return;
          const event = buildFakeNewsEvent(
            { sourceDisplayName, title },
            nextCursor.current,
          );
          if (!event) return;
          if (feed.dispatchEvent(event)) {
            nextCursor.current += 1;
          }
        }}
      >
        <div className="debugger-field">
          <label htmlFor={`${id}-source`}>Source</label>
          <input
            id={`${id}-source`}
            type="text"
            list={`${id}-sources`}
            value={sourceDisplayName}
            onChange={(change) => setSourceDisplayName(change.target.value)}
          />
          <datalist id={`${id}-sources`}>
            {defaultFakeNewsSources.map((source) => (
              <option key={source} value={source} />
            ))}
          </datalist>
        </div>
        <div className="debugger-field">
          <label htmlFor={`${id}-headline`}>Headline</label>
          <input
            id={`${id}-headline`}
            type="text"
            value={title}
            placeholder="Enter a headline"
            onChange={(change) => setTitle(change.target.value)}
          />
        </div>
        <button type="submit" disabled={!ready || !preview}>
          Send Fake News
        </button>
      </form>
    </section>
  );
}

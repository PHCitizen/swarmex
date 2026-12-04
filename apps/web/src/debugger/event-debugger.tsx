import { useEffect, useId, useRef, useState } from "react";
import type { AppEvent } from "../app-event";
import type { CompletionSettingsStore } from "../chat/completion-settings";
import { CompletionSettingsPanel } from "./completion-settings";
import {
  buildEvent,
  type EventControl,
  type EventDraft,
  eventControls,
} from "./event-controls";
import { type LogEntry, observeEvents, prependEvent } from "./event-log";

type DebuggerProps = Readonly<{
  feed: AppEvent;
  runDemo: (() => boolean) | null;
  completionSettings: CompletionSettingsStore;
  onShowObstacles: (show: boolean) => void;
}>;

function EventField({
  field,
  value,
  onChange,
}: {
  field: EventControl["fields"][number];
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  if (field.kind === "checkbox") {
    return (
      <label>
        <input
          type="checkbox"
          checked={value === "true"}
          onChange={(change) => onChange(String(change.target.checked))}
        />
        {field.label}
      </label>
    );
  }
  return (
    <div className="debugger-field">
      <label htmlFor={id}>{field.label}</label>
      {field.kind === "select" ? (
        <select
          id={id}
          value={value}
          onChange={(change) => onChange(change.target.value)}
        >
          {field.options.map(({ name, agentId }) => (
            <option key={agentId} value={agentId}>
              {name} ({agentId})
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          type={field.kind}
          value={value}
          min={field.kind === "number" ? 0 : undefined}
          max={field.kind === "number" ? field.max : undefined}
          onChange={(change) => onChange(change.target.value)}
        />
      )}
    </div>
  );
}

export function EventDebugger({
  feed,
  runDemo,
  completionSettings,
  onShowObstacles,
}: DebuggerProps) {
  const panel = useId();
  const eventType = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [demoRan, setDemoRan] = useState(false);
  const [control, setControl] = useState(eventControls[0]);
  const [drafts, setDrafts] = useState<Readonly<Record<string, EventDraft>>>(
    {},
  );
  const [log, setLog] = useState<readonly LogEntry[]>([]);

  useEffect(
    () =>
      observeEvents(feed, (entry) => setLog((log) => prependEvent(log, entry))),
    [feed],
  );

  const draft = drafts[control.type] ?? {};
  const event = buildEvent(control, draft);

  function updateField(name: string, value: string) {
    setDrafts((drafts) => ({
      ...drafts,
      [control.type]: { ...drafts[control.type], [name]: value },
    }));
  }

  return (
    <div className="event-debugger">
      <button
        type="button"
        ref={toggle}
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen(!open)}
      >
        Debugger
      </button>
      <aside id={panel} hidden={!open} aria-label="Event debugger">
        <header>
          <h2>Debugger</h2>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              toggle.current?.focus();
            }}
          >
            Close debugger
          </button>
        </header>
        <section aria-label="Controls">
          <h3>Controls</h3>
          <div className="debugger-controls">
            <button
              type="button"
              disabled={!runDemo || demoRan}
              onClick={() => {
                if (runDemo?.()) setDemoRan(true);
              }}
            >
              Run Demo
            </button>
            <button type="button" onClick={() => setSettingsOpen(true)}>
              Completion Settings
            </button>
            <label>
              <input
                type="checkbox"
                onChange={(change) => onShowObstacles(change.target.checked)}
              />
              Show obstacles
            </label>
          </div>
        </section>
        <section aria-label="Events">
          <h3>Events</h3>
          <div className="debugger-field">
            <label htmlFor={eventType}>Event type</label>
            <select
              id={eventType}
              value={control.type}
              onChange={(change) => {
                const next = eventControls.find(
                  ({ type }) => type === change.target.value,
                );
                if (next) setControl(next);
              }}
            >
              {eventControls.map(({ type, label }) => (
                <option key={type} value={type}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <form
            onSubmit={(submit) => {
              submit.preventDefault();
              if (runDemo && event) feed.dispatchEvent(event);
            }}
          >
            {control.fields.map((field) => (
              <EventField
                key={field.name}
                field={field}
                value={draft[field.name] ?? field.initial}
                onChange={(value) => updateField(field.name, value)}
              />
            ))}
            <button type="submit" disabled={!runDemo || !event}>
              Trigger {control.label}
            </button>
          </form>
        </section>
        <section aria-label="Event Log">
          <header>
            <h3>Event Log ({log.length})</h3>
            <button
              type="button"
              disabled={!log.length}
              onClick={() => setLog([])}
            >
              Clear
            </button>
          </header>
          {log.length === 0 ? (
            <p>No events recorded yet.</p>
          ) : (
            <ol>
              {log.map(({ id, at, event: { type, ...payload } }) => (
                <li key={id}>
                  <time dateTime={at.toISOString()}>
                    {at.toISOString().slice(11, 23)}Z
                  </time>{" "}
                  <code>{type}</code>
                  {Object.keys(payload).length > 0 && (
                    <code className="debugger-payload">
                      {JSON.stringify(payload)}
                    </code>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </aside>
      <CompletionSettingsPanel
        store={completionSettings}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

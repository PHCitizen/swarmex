import { useId, useRef, useState, useSyncExternalStore } from "react";
import type { Stage } from "./contracts";
import type { PaperCouncilSession } from "./session";
import "./council-control.css";

function download(name: string, content: string) {
  const url = URL.createObjectURL(
    new Blob([content], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function CouncilControl({ session }: { session: PaperCouncilSession }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [open, setOpen] = useState(false);
  const { council, preferences } = session;
  const view = useSyncExternalStore(council.subscribe, council.current);
  const saved = useSyncExternalStore(
    preferences.subscribe,
    preferences.current,
  );
  const [draft, setDraft] = useState(saved);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [report, setReport] = useState<ReturnType<
    PaperCouncilSession["report"]
  > | null>(null);
  const account = council.paperAccount();
  const needsReview = !!(view.news || view.approval);
  const status = view.halted
    ? "Halted"
    : view.pending
      ? "Considering news"
      : needsReview
        ? "Needs your review"
        : "Monitoring";
  const run = (action: () => unknown | Promise<unknown>) => {
    setError("");
    void Promise.resolve()
      .then(action)
      .catch((error) =>
        setError(
          error instanceof Error ? error.message : "Council action failed.",
        ),
      );
  };
  return (
    <>
      <button
        type="button"
        className="ai-council-toggle"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        AI Council
        <span
          className="council-badge"
          data-tone={
            view.halted ? "halted" : needsReview ? "review" : "neutral"
          }
        >
          {view.halted ? "Halted" : needsReview ? "Review" : "Paper"}
        </span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className="ai-council-dialog"
        onClose={() => setOpen(false)}
      >
        <header className="council-header">
          <div>
            <p className="council-eyebrow">Trading workspace</p>
            <h2 id={title}>
              AI Council <span className="council-badge">Paper only</span>
            </h2>
          </div>
          <button
            type="button"
            className="council-close"
            aria-label="Close Council"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        <div className="council-body">
          {account && (
            <dl className="council-account">
              <div>
                <dt>Virtual cash</dt>
                <dd>
                  {account.cash.toLocaleString("en-US", {
                    style: "currency",
                    currency: "USD",
                  })}
                </dd>
              </div>
              <div>
                <dt>Positions</dt>
                <dd>{account.positions.length}</dd>
              </div>
              <div>
                <dt>Working orders</dt>
                <dd>{account.orders.length}</dd>
              </div>
            </dl>
          )}
          <section
            className="council-status"
            data-tone={
              view.halted ? "halted" : needsReview ? "review" : "neutral"
            }
          >
            <h3>{status}</h3>
            <output>
              {view.pending
                ? "The council is reviewing the supplied news and market data."
                : view.reason}
            </output>
          </section>
          <div className="council-actions council-primary-actions">
            {view.halted ? (
              <button
                type="button"
                className="council-primary"
                onClick={() => run(council.resume)}
              >
                Resume after inspection
              </button>
            ) : (
              <button
                type="button"
                className="council-danger"
                onClick={() => run(council.halt)}
              >
                Halt new orders
              </button>
            )}
            <button type="button" onClick={() => run(session.refresh)}>
              Refresh data
            </button>
          </div>
          {view.news && (
            <section className="council-review">
              <h3>Check the news sources</h3>
              <p>{view.news.headlines}</p>
              <ul>
                {view.news.newsItems?.map((item) => {
                  const url = URL.parse(item.articleUrl ?? "");
                  const safeUrl =
                    url &&
                    ["https:", "http:"].includes(url.protocol) &&
                    !url.username &&
                    !url.password
                      ? url.href
                      : undefined;
                  return (
                    <li key={`${item.sourceUrl}:${item.identity}`}>
                      {safeUrl ? (
                        <a href={safeUrl} target="_blank" rel="noreferrer">
                          {item.title}
                        </a>
                      ) : (
                        item.title
                      )}
                      {" · "}
                      {item.publishedAt ?? "Missing publication time"}
                    </li>
                  );
                })}
              </ul>
              <label>
                Source facts / fundamentals you checked
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </label>
              <p>
                Verifier is skipped. Confirm only after checking the original
                sources. This is human attestation, not automated verification.
              </p>
              <div className="council-actions">
                <button
                  type="button"
                  className="council-primary"
                  disabled={!notes.trim()}
                  onClick={() =>
                    run(() => {
                      council.confirmNews(notes);
                      setNotes("");
                    })
                  }
                >
                  I checked the sources — confirm news
                </button>
                <button
                  type="button"
                  onClick={() => run(() => council.rejectNews())}
                >
                  Reject news
                </button>
              </div>
            </section>
          )}
          {view.approval && (
            <section className="council-review">
              <h3>Review paper order</h3>
              <pre>{JSON.stringify(view.approval, null, 2)}</pre>
              <div className="council-actions">
                <button
                  type="button"
                  className="council-primary"
                  disabled={view.halted || view.pending}
                  onClick={() => run(council.approve)}
                >
                  Approve this paper order
                </button>
                <button type="button" onClick={() => run(council.rejectOrder)}>
                  Reject order
                </button>
              </div>
            </section>
          )}
          <details className="council-section">
            <summary>Role models and paper costs</summary>
            <div className="council-section-body">
              <p>
                Blank model IDs use Completion Settings. Choose a cheap Scout
                and your strongest Analyst. USD/call is an estimate, not
                measured provider billing.
              </p>
              <div className="council-form-grid">
                {(Object.keys(draft.models) as Stage[]).map((stage) => (
                  <label key={stage}>
                    {stage} model
                    <input
                      value={draft.models[stage]}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          models: {
                            ...draft.models,
                            [stage]: event.target.value,
                          },
                        })
                      }
                    />
                  </label>
                ))}
                {(
                  ["feeBps", "slippageBps", "modelCostPerCallUsd"] as const
                ).map((key) => (
                  <label key={key}>
                    {key === "feeBps"
                      ? "Fee (bps)"
                      : key === "slippageBps"
                        ? "Slippage (bps)"
                        : "Estimated model cost (USD/call)"}
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={draft[key]}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          [key]: Number(event.target.value),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <button
                type="button"
                onClick={() => run(() => session.configure(draft))}
              >
                Save council settings
              </button>
            </div>
          </details>
          <details className="council-section">
            <summary>Reports and exports</summary>
            <div className="council-section-body">
              <p>
                Compare paper performance or download the full audit journal.
              </p>
              <div className="council-actions">
                <button
                  type="button"
                  onClick={() => setReport(session.report())}
                >
                  Compare paper strategies
                </button>
                <button
                  type="button"
                  onClick={() =>
                    download("ai-council-journal.json", council.exportJournal())
                  }
                >
                  Export council journal
                </button>
              </div>
              {report && (
                <section>
                  <p>{report.warning}</p>
                  <div className="council-table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Strategy</th>
                          <th>Observed days</th>
                          <th>Net P&amp;L</th>
                          <th>Fills</th>
                          <th>Drawdown</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.strategies.map((row) => (
                          <tr key={row.strategy}>
                            <td>{row.strategy}</td>
                            <td>{row.observedDays}</td>
                            <td>${row.netPnl.toFixed(2)}</td>
                            <td>{row.fills}</td>
                            <td>{(row.maxDrawdown * 100).toFixed(2)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      download(
                        "ai-council-comparison.json",
                        JSON.stringify(report, null, 2),
                      )
                    }
                  >
                    Export comparison
                  </button>
                </section>
              )}
            </div>
          </details>
          {error && <p role="alert">{error}</p>}
        </div>
      </dialog>
    </>
  );
}

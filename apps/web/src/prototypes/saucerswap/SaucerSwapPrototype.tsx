// THROWAWAY: Which frontend shape makes quote → swap → automated trading clearest?
// Three layouts on /prototype/saucerswap?variant=A|B|C. Mutations are local stubs.
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { PrototypeSwitcher, type VariantKey } from "../PrototypeSwitcher";
import {
  illustrativeQuote,
  liveQuote,
  type Preview,
  type SwapInput,
  TOKENS,
  type Token,
} from "./quote";
import "./prototype.css";

const INITIAL: SwapInput = {
  from: "HBAR",
  to: "SAUCE",
  amount: "0.01",
  exactOut: false,
  slippage: "50",
  deadline: "180",
};
const INITIAL_STRATEGY = {
  count: "3",
  interval: "5",
  budget: "0.03",
  minimumRate: "",
};
type Entry = { id: number; time: string; message: string };
type Panels = {
  swap: ReactNode;
  bot: ReactNode;
  activity: ReactNode;
  summary: ReactNode;
};

export function VariantA(p: Panels) {
  return (
    <div className="ss-desk">
      <section className="ss-intro">
        <span className="ss-eyebrow">01 / SWAP DESK</span>
        <h1>
          Less clicking.
          <br />
          More possibilities.
        </h1>
        <p>
          A small trading desk for Hedera. Explore a quote, rehearse a swap,
          then let a paper bot take over.
        </p>
        {p.summary}
        <a href="#paper-bot">Explore automation ↓</a>
      </section>
      {p.swap}
      <div className="ss-desk-secondary">
        {p.bot}
        {p.activity}
      </div>
    </div>
  );
}

export function VariantB(p: Panels) {
  return (
    <div className="ss-workbench">
      <aside>
        <span className="ss-eyebrow">02 / BOT WORKBENCH</span>
        <h1>
          Set the rules.
          <br />
          Watch it work.
        </h1>
        <p>Automation first. Keep your strategy and its decisions in view.</p>
        {p.bot}
      </aside>
      <div className="ss-workbench-main">
        {p.summary}
        {p.activity}
        <div className="ss-workbench-quote">{p.swap}</div>
      </div>
    </div>
  );
}

export function VariantC(p: Panels) {
  return (
    <div className="ss-guided">
      <header className="ss-guide-heading">
        <span className="ss-eyebrow">03 / GUIDED FLOW</span>
        <h1>Your first programmatic trade.</h1>
        <p>
          No wallet required. Walk through the decisions before connecting real
          execution.
        </p>
      </header>
      <div className="ss-steps">
        <section>
          <span className="ss-step-number">1</span>
          <h2>Understand the environment</h2>
          {p.summary}
        </section>
        <section>
          <span className="ss-step-number">2</span>
          <h2>Preview a swap</h2>
          {p.swap}
        </section>
        <section>
          <span className="ss-step-number">3</span>
          <h2>Try a repeatable strategy</h2>
          {p.bot}
        </section>
      </div>
      {p.activity}
    </div>
  );
}

export default function SaucerSwapPrototype() {
  const [variant, setVariant] = useState<VariantKey>(() => {
    const key = new URLSearchParams(window.location.search).get("variant");
    return key === "B" || key === "C" ? key : "A";
  });
  const [input, setInput] = useState(INITIAL);
  const [preview, setPreview] = useState<Preview | null>(() =>
    illustrativeQuote(INITIAL),
  );
  const [status, setStatus] = useState(
    "Illustrative preview ready. No funds will move.",
  );
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [strategy, setStrategy] = useState(INITIAL_STRATEGY);
  const [paper, setPaper] = useState({ running: false, checks: 0, fills: 0 });
  const requestId = useRef(0);
  const entryId = useRef(0);
  const changeVariant = useCallback((key: VariantKey) => {
    const url = new URL(window.location.href);
    url.searchParams.set("variant", key);
    window.history.replaceState(null, "", url);
    setVariant(key);
  }, []);

  function log(message: string) {
    setEntries((old) =>
      [
        {
          id: ++entryId.current,
          time: new Date().toLocaleTimeString(),
          message,
        },
        ...old,
      ].slice(0, 20),
    );
  }
  function update(next: Partial<SwapInput>) {
    requestId.current++;
    setInput((old) => ({ ...old, ...next }));
    setPreview(null);
    setLoading(false);
    setPaper((old) => ({ ...old, running: false }));
    setStatus("Settings changed. Get a new preview.");
  }
  async function getQuote(live: boolean) {
    const id = ++requestId.current;
    setLoading(true);
    setPreview(null);
    setStatus(
      live
        ? "Simulating a quote on Hedera testnet…"
        : "Preparing illustrative preview…",
    );
    try {
      const result = live ? await liveQuote(input) : illustrativeQuote(input);
      if (id !== requestId.current) return;
      setPreview(result);
      setStatus(
        `${live ? "Live testnet" : "Illustrative"} quote ready. Swaps remain simulated.`,
      );
      log(
        `${live ? "Live testnet" : "Illustrative"} quote: ${result.input} ${input.from} → ${result.output} ${input.to}`,
      );
    } catch (error) {
      if (id === requestId.current)
        setStatus(
          error instanceof Error ? error.message : "Quote unavailable.",
        );
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }
  function startPaper() {
    try {
      illustrativeQuote(input);
      if (input.exactOut)
        throw new Error(
          "Paper automation uses exact-input mode. Switch off exact output.",
        );
      const count = Number(strategy.count);
      const interval = Number(strategy.interval);
      const minimumRate = Number(strategy.minimumRate || 0);
      if (
        !Number.isInteger(count) ||
        count < 1 ||
        count > 10 ||
        !Number.isFinite(interval) ||
        interval < 5
      ) {
        throw new Error(
          "Use 1–10 checks and an interval of at least 5 seconds.",
        );
      }
      if (
        !Number.isFinite(Number(strategy.budget)) ||
        Number(strategy.budget) < Number(input.amount) * count
      ) {
        throw new Error(
          "Paper budget must cover amount × checks, excluding fees.",
        );
      }
      if (!Number.isFinite(minimumRate) || minimumRate < 0)
        throw new Error("Enter a positive target rate or leave it empty.");
      setPaper({ running: true, checks: 0, fills: 0 });
      setStatus(
        "Paper bot started. All ticks use illustrative prices; no transactions are sent.",
      );
      log(
        `Paper bot started: ${count} checks, ${input.amount} ${input.from} per check.`,
      );
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Check your strategy.",
      );
    }
  }

  useEffect(() => {
    if (!paper.running) return;
    const timer = window.setTimeout(
      () => {
        const q = illustrativeQuote(input);
        const eligible =
          Number(q.minimum) / Number(q.input) >=
          Number(strategy.minimumRate || 0);
        const checks = paper.checks + 1;
        setEntries((old) =>
          [
            {
              id: ++entryId.current,
              time: new Date().toLocaleTimeString(),
              message: eligible
                ? `PAPER ${checks}: ${q.input} ${input.from} → ${q.output} ${input.to} · simulated fill`
                : `PAPER ${checks}: skipped · protected rate is below target`,
            },
            ...old,
          ].slice(0, 20),
        );
        setPaper({
          running: checks < Number(strategy.count),
          checks,
          fills: paper.fills + Number(eligible),
        });
      },
      paper.checks === 0 ? 0 : Number(strategy.interval) * 1000,
    );
    return () => window.clearTimeout(timer);
  }, [paper, input, strategy]);

  useEffect(() => {
    document.title = "SaucerSwap · frontend prototype";
    return () => {
      document.title = "Swarmex";
    };
  }, []);

  const swap = (
    <section className="ss-panel ss-swap">
      <div className="ss-panel-heading">
        <h2>Swap preview</h2>
        <span className="ss-badge">V2 · testnet</span>
      </div>
      <div className="ss-token-pair">
        <label>
          From
          <select
            value={input.from}
            onChange={(e) => update({ from: e.target.value as Token })}
          >
            {Object.keys(TOKENS).map((token) => (
              <option key={token}>{token}</option>
            ))}
          </select>
        </label>
        <button
          className="ss-flip"
          type="button"
          aria-label="Reverse swap direction"
          onClick={() => update({ from: input.to, to: input.from })}
        >
          ⇄
        </button>
        <label>
          To
          <select
            value={input.to}
            onChange={(e) => update({ to: e.target.value as Token })}
          >
            {Object.keys(TOKENS).map((token) => (
              <option key={token}>{token}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="ss-amount-label">
        {input.exactOut
          ? `Receive exactly (${input.to})`
          : `You pay (${input.from})`}
        <input
          className="ss-amount"
          inputMode="decimal"
          value={input.amount}
          onChange={(e) => update({ amount: e.target.value })}
        />
      </label>
      <label className="ss-checkbox">
        <input
          type="checkbox"
          checked={input.exactOut}
          onChange={(e) => update({ exactOut: e.target.checked })}
        />
        Exact output
      </label>
      <div className="ss-fields">
        <label>
          Slippage (bps)
          <input
            type="number"
            min="0"
            max="1000"
            value={input.slippage}
            onChange={(e) => update({ slippage: e.target.value })}
          />
        </label>
        <label>
          Deadline (sec)
          <input
            type="number"
            min="30"
            max="1200"
            value={input.deadline}
            onChange={(e) => update({ deadline: e.target.value })}
          />
        </label>
      </div>
      <div className="ss-quote">
        <span>
          {preview
            ? `${preview.source.toUpperCase()} · NOT AN EXECUTION`
            : "NO CURRENT QUOTE"}
        </span>
        <strong>{preview ? `${preview.output} ${input.to}` : "—"}</strong>
        {preview && (
          <dl>
            <div>
              <dt>{input.exactOut ? "Maximum input" : "Minimum received"}</dt>
              <dd>
                {input.exactOut
                  ? `${preview.maximum} ${input.from}`
                  : `${preview.minimum} ${input.to}`}
              </dd>
            </div>
            <div>
              <dt>Route</dt>
              <dd>{preview.route}</dd>
            </div>
            <div>
              <dt>Execution</dt>
              <dd>Local simulation only</dd>
            </div>
          </dl>
        )}
      </div>
      <div className="ss-actions">
        <button
          type="button"
          disabled={loading}
          onClick={() => void getQuote(true)}
        >
          {loading ? "Quoting…" : "Get live testnet quote"}
        </button>
        <button
          type="button"
          className="ss-secondary"
          disabled={loading}
          onClick={() => void getQuote(false)}
        >
          Use demo price
        </button>
      </div>
      <button
        className="ss-primary"
        type="button"
        disabled={!preview || loading}
        onClick={() => {
          if (!preview) return;
          log(
            `SIMULATED swap: ${preview.input} ${input.from} → ${preview.output} ${input.to}. No transaction ID: nothing was submitted.`,
          );
          setStatus(
            "Swap rehearsed locally. No tokens moved and no transaction was submitted.",
          );
        }}
      >
        Simulate swap →
      </button>
      <p className="ss-fine">
        HTS output requires token association. Token input needs a router
        allowance. This page does neither.
      </p>
    </section>
  );
  const bot = (
    <section className="ss-panel ss-bot" id="paper-bot">
      <div className="ss-panel-heading">
        <h2>Paper bot</h2>
        <span className="ss-badge">
          {paper.running ? "Running locally" : "Simulation"}
        </span>
      </div>
      <p>
        Repeat this pair using illustrative prices. Leave the target empty for
        DCA.
      </p>
      <div className="ss-fields">
        {(
          [
            ["count", "Checks (max 10)"],
            ["interval", "Interval (seconds)"],
            ["budget", `Budget (${input.from})`],
            ["minimumRate", `Target ${input.to} / ${input.from}`],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              inputMode="decimal"
              value={strategy[key]}
              placeholder={key === "minimumRate" ? "Any rate · DCA" : undefined}
              onChange={(e) => {
                setPaper((old) => ({ ...old, running: false }));
                setStrategy((old) => ({ ...old, [key]: e.target.value }));
              }}
            />
          </label>
        ))}
      </div>
      <div className="ss-progress">
        <span>{paper.checks} checks</span>
        <span>{paper.fills} simulated fills</span>
      </div>
      <button
        type="button"
        className={paper.running ? "ss-secondary" : "ss-primary"}
        onClick={() => {
          if (paper.running) {
            setPaper((old) => ({ ...old, running: false }));
            log("Paper bot stopped.");
          } else startPaper();
        }}
      >
        {paper.running ? "Stop paper bot" : "Start paper bot →"}
      </button>
      <p className="ss-fine">
        No background service. Reload clears the session. Target checks use
        minimum output after slippage.
      </p>
    </section>
  );
  const activity = (
    <section className="ss-panel ss-activity">
      <div className="ss-panel-heading">
        <h2>Session activity</h2>
        <span className="ss-badge">{entries.length} entries</span>
      </div>
      {entries.length === 0 ? (
        <div className="ss-empty">
          <span>↗</span>
          <h3>Your experiment starts here.</h3>
          <p>Preview a quote, simulate a swap, or start the paper bot.</p>
        </div>
      ) : (
        <ol>
          {entries.map((entry) => (
            <li key={entry.id}>
              <time>{entry.time}</time>
              <p>{entry.message}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
  const summary = (
    <div className="ss-summary">
      <div>
        <span>Network</span>
        <strong>Hedera testnet</strong>
      </div>
      <div>
        <span>Signing</span>
        <strong>Disabled</strong>
      </div>
      <div>
        <span>Pair</span>
        <strong>
          {input.from} / {input.to}
        </strong>
      </div>
      <p>
        Live quotes are read-only. Demo rates are fictional. No wallet, keys, or
        actual funds.
      </p>
    </div>
  );
  const state = {
    variant,
    input,
    preview,
    strategy,
    paper,
    status,
    activity: entries,
  };
  const panels = { swap, bot, activity, summary };
  return (
    <div className={`ss-prototype ss-variant-${variant}`}>
      <header className="ss-header">
        <a className="ss-brand" href="/">
          swarmex<span>/</span>
          <b>saucer lab</b>
        </a>
        <span className="ss-header-label">FRONTEND PROTOTYPE</span>
        <a href="/">← Building demo</a>
      </header>
      <div className="ss-banner">
        <span className="ss-dot" />
        HEDERA TESTNET ONLY<span className="ss-banner-divider">/</span>Quotes
        can be live. All swaps and bot trades are simulated.
      </div>
      <main className="ss-body">
        {variant === "A" ? (
          <VariantA {...panels} />
        ) : variant === "B" ? (
          <VariantB {...panels} />
        ) : (
          <VariantC {...panels} />
        )}
        <output className="ss-status">{status}</output>
        <details className="ss-inspector">
          <summary>
            Prototype state · {variant} ·{" "}
            {paper.running ? "paper bot running" : "no live execution"}
          </summary>
          <pre>{JSON.stringify(state, null, 2)}</pre>
        </details>
      </main>
      <PrototypeSwitcher current={variant} onChange={changeVariant} />
    </div>
  );
}

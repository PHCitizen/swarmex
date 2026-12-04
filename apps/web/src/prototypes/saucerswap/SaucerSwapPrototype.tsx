import type { TransactionUpdate } from "@swarmex/saucerswap";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useLiveSession } from "./live-session";
import {
  illustrativeQuote,
  liveQuote,
  type Preview,
  type SwapInput,
  swapTerms,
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
  interval: "15",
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

function SwapDesk(p: Panels) {
  return (
    <div className="ss-desk">
      <section className="ss-intro">
        <span className="ss-eyebrow">SWAP DESK</span>
        <h1>
          Less clicking.
          <br />
          More possibilities.
        </h1>
        <p>Take a quote on Hedera testnet, or automate trades with the bot.</p>
        {p.summary}
        <a href="#live-bot">Explore automation ↓</a>
      </section>
      {p.swap}
      <div className="ss-desk-secondary">
        {p.bot}
        {p.activity}
      </div>
    </div>
  );
}

function TransactionActivity({ update }: { update: TransactionUpdate }) {
  return (
    <p>
      {update.action} · {update.status} ·{" "}
      <a href={update.hashscan} target="_blank" rel="noreferrer">
        HashScan ↗
      </a>
    </p>
  );
}

export default function SaucerSwapPrototype() {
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
  const live = useLiveSession();
  const { job, manualSwap } = live;
  const botActive = job?.status === "running" || job?.status === "stopping";
  const swapPending = manualSwap?.status === "pending";
  const signing = botActive || swapPending;
  const quotedSwap = preview?.source === "live testnet" ? preview.quote : null;
  const requestId = useRef(0);
  const entryId = useRef(0);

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
        `${live ? "Live testnet" : "Illustrative"} quote ready. Previewing does not submit a transaction.`,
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

  useEffect(() => {
    document.title = "SaucerSwap · Swap desk";
    return () => {
      document.title = "Swarmex";
    };
  }, []);

  const swap = (
    <section className="ss-panel ss-swap">
      <div className="ss-panel-heading">
        <h2>Swap</h2>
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
            {quotedSwap && (
              <div>
                <dt>Quote expires</dt>
                <dd>{new Date(quotedSwap.expiresAt).toLocaleTimeString()}</dd>
              </div>
            )}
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
      <div className="ss-fields" id="testnet-signing">
        <label>
          Testnet account ID
          <input
            disabled={signing}
            value={live.accountId}
            placeholder="0.0.123456"
            onChange={(event) => live.setAccountId(event.target.value)}
          />
        </label>
        <label>
          Testnet private key
          <input
            ref={live.keyInput}
            type="password"
            autoComplete="off"
            disabled={signing}
          />
        </label>
      </div>
      {live.actionError && <p role="alert">{live.actionError}</p>}
      <button
        className="ss-primary"
        type="button"
        disabled={
          !quotedSwap || loading || signing || manualSwap?.quote === quotedSwap
        }
        onClick={() => {
          if (!quotedSwap) return;
          if (Date.now() >= Date.parse(quotedSwap.expiresAt)) {
            setPreview(null);
            setStatus("Quote expired. Get a fresh live testnet quote.");
            return;
          }
          const terms =
            quotedSwap.mode === "exact-out"
              ? `Receive ${quotedSwap.amountOut} ${quotedSwap.to} for at most ${quotedSwap.maxAmountIn} ${quotedSwap.from}`
              : `Pay ${quotedSwap.amountIn} ${quotedSwap.from} and receive at least ${quotedSwap.minAmountOut} ${quotedSwap.to}`;
          if (
            window.confirm(
              `Submit this swap on Hedera testnet? ${terms}. Network fees apply, including any required token association or allowance approval.`,
            )
          ) {
            void live.swap(quotedSwap);
          }
        }}
      >
        {swapPending ? "Submitting swap…" : "Confirm testnet swap →"}
      </button>
      <p className="ss-fine">
        Use a funded testnet account only. Your key is never saved and is
        cleared from the field when signing starts. Demo prices cannot be
        traded.
      </p>
      {manualSwap && (
        <p role={manualSwap.status === "failed" ? "alert" : "status"}>
          {manualSwap.status === "pending"
            ? "Submitting your swap on Hedera testnet…"
            : manualSwap.status === "confirmed"
              ? "Swap confirmed on Hedera testnet."
              : `Swap not confirmed: ${manualSwap.error} ${manualSwap.updates.length ? "Check the HashScan links before trying again." : "Get a fresh live quote before trying again."}`}
        </p>
      )}
    </section>
  );
  const bot = (
    <section className="ss-panel ss-bot" id="live-bot">
      <div className="ss-panel-heading">
        <h2>Live testnet bot</h2>
        <span className="ss-badge">{job?.status ?? "Idle"}</span>
      </div>
      <p>
        Trades use fresh testnet quotes and spend real testnet tokens. Leave the
        target empty to trade on a schedule (DCA). The bot uses the same{" "}
        <a href="#testnet-signing">testnet signing fields</a> as manual swaps.
      </p>
      <div className="ss-fields">
        {(
          [
            ["count", "Checks (max 10)"],
            ["interval", "Interval (seconds, min 15)"],
            ["budget", `Budget (${input.from}, excluding fees)`],
            ["minimumRate", `Target ${input.to} / ${input.from}`],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              disabled={signing}
              inputMode="decimal"
              value={strategy[key]}
              placeholder={key === "minimumRate" ? "Any rate · DCA" : undefined}
              onChange={(e) =>
                setStrategy((old) => ({ ...old, [key]: e.target.value }))
              }
            />
          </label>
        ))}
      </div>
      {job && (
        <p className="ss-progress">
          {job.pair} ·{" "}
          {job.updates.filter((update) => "iteration" in update).length}
          {" / "}
          {job.count} checks
        </p>
      )}
      <button
        type="button"
        className={botActive ? "ss-secondary" : "ss-primary"}
        disabled={
          swapPending ||
          job?.status === "stopping" ||
          (!botActive && input.exactOut)
        }
        onClick={() => {
          if (botActive) {
            live.stop();
          } else if (
            window.confirm(
              `Start real testnet trading? ${input.amount} ${input.from} → ${input.to} per eligible check, up to ${strategy.count} checks and ${strategy.budget} ${input.from} plus transaction fees. Closing or reloading this page stops the bot.`,
            )
          ) {
            void live.start({
              ...swapTerms(input),
              count: Number(strategy.count),
              intervalSeconds: Number(strategy.interval),
              budget: strategy.budget,
              minimumRate: strategy.minimumRate.trim() || undefined,
            });
          }
        }}
      >
        {job?.status === "stopping"
          ? "Stopping…"
          : botActive
            ? "Stop live bot"
            : "Start live testnet bot"}
      </button>
      {input.exactOut && !botActive && (
        <p>Switch off exact output to start the bot.</p>
      )}
      {job?.status === "failed" && (
        <p role="alert">
          The job stopped on an error. Check account funding and any HashScan
          links before starting again. Transactions are not automatically
          retried by the bot.
        </p>
      )}
      <p className="ss-fine">
        Use only a dedicated, funded testnet account. The key is not saved;
        enter it again after reload. Stop, close, or reload prevents future
        trades but cannot cancel transactions already sent.
      </p>
    </section>
  );
  const activity = (
    <section className="ss-panel ss-activity">
      <div className="ss-panel-heading">
        <h2>Session activity</h2>
      </div>
      {!!manualSwap?.updates.length && (
        <ol aria-label="Manual testnet swap activity">
          {[...manualSwap.updates].reverse().map((update) => (
            <li key={`${update.txId}-${update.status}`}>
              <TransactionActivity update={update} />
            </li>
          ))}
        </ol>
      )}
      {job && (
        <ol aria-label="Live testnet bot activity">
          {[...job.updates].reverse().map((update) => (
            <li
              key={
                "iteration" in update
                  ? `${job.id}-check-${update.iteration}`
                  : `${update.txId}-${update.status}`
              }
            >
              {"iteration" in update ? (
                <p>
                  Check {update.iteration}: {update.quote.amountIn}{" "}
                  {update.quote.from} → {update.quote.amountOut}{" "}
                  {update.quote.to} ·{" "}
                  {update.eligible ? "eligible" : "below target"}
                </p>
              ) : (
                <TransactionActivity update={update} />
              )}
            </li>
          ))}
        </ol>
      )}
      {entries.length === 0 && !job && !manualSwap ? (
        <div className="ss-empty">
          <span>↗</span>
          <h3>Your experiment starts here.</h3>
          <p>
            Get a live quote, confirm a swap, or start the live testnet bot.
          </p>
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
        <strong>In browser · testnet only</strong>
      </div>
      <div>
        <span>Pair</span>
        <strong>
          {input.from} / {input.to}
        </strong>
      </div>
      <p>
        Quotes do not spend tokens. Confirming a swap or starting the bot can
        submit transactions on testnet.
      </p>
    </div>
  );
  const state = {
    input,
    preview,
    strategy,
    live: job,
    manualSwap,
    status,
    activity: entries,
  };
  const panels = { swap, bot, activity, summary };
  return (
    <div className="ss-prototype">
      <header className="ss-header">
        <a className="ss-brand" href="/">
          swarmex<span>/</span>
          <b>saucer lab</b>
        </a>
        <span className="ss-header-label">SWAP DESK</span>
        <a href="/">← Building demo</a>
      </header>
      <div className="ss-banner">
        <span className="ss-dot" />
        HEDERA TESTNET ONLY<span className="ss-banner-divider">/</span>
        Confirmed swaps and bot trades are on-chain.
      </div>
      <main className="ss-body">
        <SwapDesk {...panels} />
        <output className="ss-status">{status}</output>
        <details className="ss-inspector">
          <summary>Session state · {job?.status ?? "no live job"}</summary>
          <pre>{JSON.stringify(state, null, 2)}</pre>
        </details>
      </main>
    </div>
  );
}

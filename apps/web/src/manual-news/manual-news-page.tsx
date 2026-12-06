import { type FormEvent, useState } from "react";
import "./style.css";

export default function ManualNewsPage() {
  const [sourceDisplayName, setSourceDisplayName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [title, setTitle] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const url = sourceUrl.trim();
  const parsed = URL.parse(url);
  const canSend = Boolean(
    !sending &&
      sourceDisplayName.trim() &&
      title.trim() &&
      /^https?:\/\//i.test(url) &&
      parsed &&
      !parsed.username &&
      !parsed.password &&
      !url.includes("#"),
  );

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;
    setSending(true);
    setMessage("Sending…");
    try {
      const response = await fetch("/api/news/manual", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Swarmex-Manual-News": "1",
        },
        body: JSON.stringify({
          sourceDisplayName: sourceDisplayName.trim(),
          sourceUrl: url,
          title: title.trim(),
        }),
      });
      if (response.status === 201) {
        setMessage("News Item saved.");
      } else if (response.status === 404) {
        setMessage("Manual submission is not enabled on this API.");
      } else {
        setMessage(
          `The API did not confirm the save (HTTP ${response.status}).`,
        );
      }
    } catch {
      setMessage(
        "Could not confirm the save. Check the API before sending again.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="manual-news">
      <a href="/">Back to the game</a>
      <h1>Manual News</h1>
      <p>Send simulated news to an isolated test instance.</p>
      <form onSubmit={send}>
        <label>
          Source display name
          <input
            required
            value={sourceDisplayName}
            onChange={(event) => setSourceDisplayName(event.target.value)}
          />
        </label>
        <label>
          Source URL
          <input
            required
            type="url"
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
          />
        </label>
        <label>
          Headline
          <input
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <button type="submit" disabled={!canSend}>
          Send
        </button>
        <output>{message}</output>
      </form>
    </main>
  );
}

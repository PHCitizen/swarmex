import { expect, test } from "@playwright/test";
import { canSendPreset, NewsPresets } from "../src/manual-news/news-presets";

function browserStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

const complete = {
  sourceDisplayName: " Harbor Wire ",
  sourceUrl: " https://wire.example/news ",
  title: " Port reopens ",
};
const incomplete = {
  sourceDisplayName: "Market Desk",
  sourceUrl: "",
  title: "Still drafting",
};

test("restores edited and incomplete News Presets without sending them", () => {
  const storage = browserStorage();
  const requests: string[] = [];
  const request: typeof fetch = async (input) => {
    requests.push(String(input));
    return new Response(null, { status: 201 });
  };
  const page = new NewsPresets(storage, request);
  const first = page.add();
  page.edit(first, complete);
  const second = page.add();
  page.edit(second, incomplete);
  const obsolete = page.add();
  page.edit(obsolete, { title: "Obsolete" });
  page.delete(obsolete);

  const restored = new NewsPresets(storage, request);
  expect(restored.current().presets.map(({ draft }) => draft)).toEqual([
    complete,
    incomplete,
  ]);
  for (const { id } of restored.current().presets) restored.delete(id);
  expect(new NewsPresets(storage, request).current().presets).toEqual([]);
  expect(requests).toEqual([]);
});

test("sends only the selected valid restored News Preset", async () => {
  const storage = browserStorage();
  const original = new NewsPresets(storage);
  original.edit(original.add(), { ...complete, title: "Another headline" });
  original.edit(original.add(), complete);
  original.edit(original.add(), {
    ...incomplete,
    sourceUrl: "https://wire.example/#",
  });

  const requests: Request[] = [];
  const page = new NewsPresets(storage, async (input, init) => {
    requests.push(
      new Request(new URL(String(input), "https://game.example"), init),
    );
    return new Response(null, { status: 201 });
  });
  const [, selected, invalid] = page.current().presets;
  await page.send(invalid.id);
  await page.send(selected.id);

  expect(requests).toHaveLength(1);
  expect(requests[0].url).toBe("https://game.example/api/news/manual");
  expect(requests[0].method).toBe("POST");
  expect(requests[0].headers.get("X-Swarmex-Manual-News")).toBe("1");
  expect(await requests[0].json()).toEqual({
    sourceDisplayName: "Harbor Wire",
    sourceUrl: "https://wire.example/news",
    title: "Port reopens",
  });
  expect(new NewsPresets(storage).current().presets[1].draft).toEqual(complete);
});

test("tracks pending requests and results per News Preset and keeps both drafts reusable", async () => {
  const storage = browserStorage();
  let resolvePending!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    resolvePending = resolve;
  });
  const sent: string[] = [];
  const page = new NewsPresets(storage, async (_input, init) => {
    const { title } = JSON.parse(String(init?.body));
    sent.push(title);
    return title === "Port reopens"
      ? pending
      : new Response(null, { status: 503 });
  });
  const first = page.add();
  page.edit(first, complete);
  const second = page.add();
  page.edit(second, { ...complete, title: "Port closes" });

  const inFlight = page.send(first);
  expect(page.current().presets.map(canSendPreset)).toEqual([false, true]);
  void page.send(first);
  await page.send(second);
  expect(sent).toEqual(["Port reopens", "Port closes"]);
  expect(page.current().presets.map(({ message }) => message)).toEqual([
    "Sending…",
    "The API did not confirm the save (HTTP 503).",
  ]);

  resolvePending(new Response(null, { status: 201 }));
  await inFlight;
  expect(page.current().presets.map(({ message }) => message)).toEqual([
    "News Item saved.",
    "The API did not confirm the save (HTTP 503).",
  ]);
  expect(page.current().presets.map(canSendPreset)).toEqual([true, true]);
  expect(
    new NewsPresets(storage).current().presets.map(({ draft }) => draft),
  ).toEqual([complete, { ...complete, title: "Port closes" }]);

  await page.send(first);
  expect(sent).toEqual(["Port reopens", "Port closes", "Port reopens"]);
});

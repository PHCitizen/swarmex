# CoinGecko news as a News Source

Status: wontfix

Type: research

## Question

The News module ingests BBC and a second publisher. Can the second publisher be CoinGecko
itself, so the operator sees CoinGecko news alongside BBC?

## Acceptance

- Answer whether CoinGecko exposes a keyless news feed this module can poll.
- If it does, extend the News module; if it does not, record why and keep the module unchanged.

## Answer

No. CoinGecko news is not reachable keylessly, and the News module stays RSS/Atom-only.

- `https://www.coingecko.com/en/news` sits behind a Cloudflare challenge: HTTP 403 to any
  non-browser client. There is no RSS on the site — `news.rss`, `/en/news/feed`,
  `/learn/feed`, and the blog feed all answer 403 or redirect into the challenge.
- The only structured feed is `https://pro-api.coingecko.com/api/v3/news`, which is
  Analyst plan and above. The free Demo tier returns 401; a Pro key is the price of entry.
- Both the endpoint reference and CoinGecko's own tutorial say the same thing:
  <https://docs.coingecko.com/reference/news>,
  <https://www.coingecko.com/learn/crypto-news-api-python>.

Since the operator prefers keyless ingestion, the crypto signal comes from a keyless
publisher feed instead (CoinDesk, already in `apps/api/config.example.json`). No production
code was added for CoinGecko: a `kind: "coingecko"` source with an `apiKeyEnv` API key was
prototyped and then removed, because a paid key was declined and the RSS path already covers
the need. `docs/features/news.md` records the finding so nobody retries the free tier.

If a key ever appears, the change is small and self-contained: a per-source format
discriminator, a JSON article mapper identifying each article by its URL, and a header
resolved from a named environment variable before any worker starts.

## Comments

Switching to a different keyless crypto publisher later is a config edit only — `sources`
takes any RSS or Atom URL with its own display name and interval.

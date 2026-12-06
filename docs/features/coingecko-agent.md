# CoinGecko wallet review in Council chat

## Enable market data

Set `COINGECKO_API_KEY` to a CoinGecko **Demo API key**. For local development, create `apps/api/.env` (ignored by Git), then restart the API:

```dotenv
COINGECKO_API_KEY=your-demo-api-key
```

The API's `dev` and `start` commands load this optional file using Node's built-in environment-file support. An exported value takes precedence over the file. To run without an `.env` file in Bash:

```sh
read -rsp 'CoinGecko Demo API key: ' COINGECKO_API_KEY; printf '\n'
export COINGECKO_API_KEY
pnpm dev
```

Use your deployment's server secret mechanism in production. Do not put this key in `VITE_*`, browser settings, or source control. Without the key the market snapshot endpoint is unavailable; Council chat, swaps, and other API features do not require it.

Look for `[CoinGecko]` in the API terminal. Startup reports whether a key was loaded; the first snapshot request uses the saved snapshot if fresh, otherwise it triggers a refresh. The logs show refresh results, upstream HTTP errors, and whether cached data was served after a failure. They never print the key.

## Review your testnet wallet

Configure a completion provider and select a Hedera testnet account in Settings. A signing key is not needed. In [Council chat](council-chat.md), ask “Review my wallet with CoinGecko” or “Give me a CoinGecko review of my selected Hedera testnet wallet.” A follow-up can also request a review when your earlier questions make the action clear. Character dialogue and previous review results are not used to choose actions.

The browser reads balances from the public Hedera testnet lookup and matches supported token IDs, not symbols. HBAR and WHBAR are separate balances that share HBAR signals. SAUCE is reviewed separately, BTC is only the benchmark, and testnet USDC is shown as a token, not fiat buying power. Unsupported holdings and missing market coverage are shown as exclusions or unavailable evidence.

The server shares a wallet-independent CoinGecko snapshot at `/api/coingecko/snapshot`, reusing it for 15 minutes from its original observation time, even across API restarts. If refresh fails, it serves the last successful observation with a stale notice through one hour from its original timestamp. Without usable data, or if the observation expires before the review finishes, chat reports market data unavailable. A review is also discarded if the selected account changes, including switching away and back.

The API saves the last successful snapshot to `apps/api/coingecko-cache.json` (ignored by Git). Set `COINGECKO_CACHE_PATH` to use a different file, for example on a persistent volume in production. The file contains only public market observations, not wallet data or the API key. If the file is missing or unreadable, the API fetches a fresh snapshot.

## City activity

CoinGecko has a dedicated green-accented building east of the SaucerSwap station, on the south side of the avenue. Each browser CoinGecko spot-price request or wallet-review snapshot request spawns a car there. It drives along the avenue, north up the driveway, and west along the park road into Coin Park's south entrance. It pauses on the south approach outside the central statue dais, then returns to its starting bay. This depicts request activity, including failed requests and snapshots served from the API cache, not a successful upstream refresh. Coinbase fallback requests do not spawn CoinGecko cars. Market cars do not add news to the Mailbox or call a Council.

News and CoinGecko cars can be on the road together. A car pauses if the road ahead is occupied or if entering a crossing or narrow approach would trap another car. It resumes as soon as there is room. Cars waiting for a clear loading bay stay inside their provider building; cars that have already departed stay visible when stopped. API calls continue immediately regardless of traffic.

CoinGecko cars follow right-hand traffic: northbound on the east half of the driveway, southbound on the west half, westbound above the park road's center line, and eastbound below it. The avenue likewise uses separate outbound and return lanes. The narrow park entrance is a shared approach, not a two-lane road.

The report shows completed-day evidence (SMA50/SMA200, Wilder RSI, 30-day return relative to BTC, and mean absolute daily move) where available. Prices are public-market references, not testnet quotes. BUY requires a qualifying rule-based candidate and an explicit, valid approval from the separate reviewer. A held asset can get a deterministic SELL only below SMA200 and with negative relative return. All other cases show `NO_SIGNAL` with a reason. The review omits entry-price and open-order checks and supplies no trade sizes or stops. A review never starts a swap. Request a separate quote with the desired assets and amount, then review and confirm it manually.

## What is shared or stored

Your configured model provider may receive token names or IDs, quantities, calculated decisions, market references, and notes read by the reviewer. The review does not send the locally selected account ID, signing key, note namespace, or raw price series to that provider. The CoinGecko endpoint takes no wallet input.

Requesting a review allows the reviewer to read and replace a short plain-text note in this browser. Notes are untrusted context, not trade instructions or evidence that can change the rules. They persist across reloads separately from **Remember credentials** and are isolated by a hash of the reviewer and account. This hash avoids storing the raw account ID in the key; it is not encryption or anonymization. Clear the site's browser data to remove notes.

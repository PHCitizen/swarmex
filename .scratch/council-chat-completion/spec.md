# Council Room chat completion POC

Status: ready-for-agent

## Problem Statement

The building demo can seat Characters and play scripted lines, but an Agent cannot request a live completion and turn its result into Character speech. The parallel chat prototype demonstrates browser-side Pi conversations and a local provider proxy, but it is separate from the game. The game needs a configurable completion path that fits its existing event feed, while leaving room for the backend to host other APIs.

## Solution

Add a debugger-style **Completion Settings** popup for choosing an OpenAI-compatible endpoint and model. Run Pi and Pi Durable in the browser and send provider traffic through an allowlisted route in a general Node.js API. Expose chat completion to game extensions as an awaitable method backed by correlated events. Prove the integration with a Council Room joke extension: on a council start, choose one Character, wait until that Character is seated at their assigned chair, and have their Agent request a short joke. The same Character says the result. The existing scripted dialogue is unchanged.

## User Stories

1. As a player, I want a Completion Settings popup, so that I can configure a provider without leaving the game.
2. As a player, I want to set the protocol, host and optional port, API base path, model, and API key, so that I can connect to my OpenAI-compatible provider.
3. As a player, I want non-secret connection settings to survive reload, so that I don't have to re-enter them.
4. As a player, I want my API key forgotten on reload and kept out of saved conversations and event logs, so that it isn't retained or displayed by the game.
5. As a player, I want saved settings to apply to new requests without changing a request already in progress, so that switching providers doesn't reroute an active turn.
6. As a player, I want a warning for remote HTTP, so that I know my API key will travel unencrypted on the provider leg.
7. As an API operator, I want an exact-origin server allowlist, so that a browser cannot forward requests to arbitrary destinations.
8. As an API operator, I want configured HTTP and HTTPS providers to work, including explicitly allowed loopback destinations, so that I can use local or remote providers.
9. As an API operator, I want redirects rejected, so that an allowed target cannot send a request elsewhere.
10. As a backend maintainer, I want the provider proxy to be one route in a general API, so that other features can add routes independently.
11. As an Agent caller, I want to await a completion on an injected instance, so that I don't have to manage event subscriptions myself.
12. As an Agent caller, I want overlapping requests to match their own responses, so that responses arriving out of order cannot settle the wrong call.
13. As an Agent caller, I want provider failures and timeouts to terminate a request, so that my extension does not wait indefinitely.
14. As a game extension author, I want a success or error acknowledgment for each accepted move, so that I can react to actual arrival or an invalid destination instead of using a delay.
15. As a spectator, I want one Character randomly chosen per eligible council start, so that different Characters can tell the joke.
16. As a spectator, I want only the chosen Character's arrival to gate the request, so that the joke doesn't wait on the rest of the roster.
17. As a spectator, I want the Character whose Agent requested the joke to say it through normal speech, so that it behaves like the other lines in the game.
18. As a spectator, I want scripted dialogue to work even with no completion settings or a failed request, so that the demo remains playable offline.
19. As a developer, I want the debugger's Council Start to exercise the joke extension too, so that I can try it without running the script.
20. As a developer, I want repeated council starts to leave an active joke attempt alone, so that they don't create simultaneous joke requests.
21. As a developer, I want teardown to prevent late replies from producing speech, so that disposed game sessions cannot affect a new session.
22. As a developer, I want to test the extension with an echo completion mock, so that tests verify the behavior without credentials or network calls to a provider.

## Implementation Decisions

- **API application.** Use Node.js, TypeScript, TypeBox, `tsx`, and Elysia. Keep `/api/provider-proxy` as a dedicated provider passthrough inside the general API, not a standalone proxy application. Use same-origin browser calls as in the prototype. There is no separate managed completion endpoint, server-side Pi runtime, or server-owned provider credential for this POC.
- **Proxy policy.** Validate server allowlist config. Allow only configured exact origins (scheme, host, and port); there is no implicit loopback exception. Permit both HTTP and HTTPS for configured remote and loopback destinations. Do not follow upstream redirects. Preserve streaming for OpenAI-compatible Chat Completions. Retain the prototype's same-origin request guard and restricted header forwarding; do not return upstream cookies or executable content. Keep the unauthenticated POC local rather than exposing it as a public proxy.
- **Settings and secrets.** The popup saves the protocol, host and optional port, API base path (such as `/v1`), and model locally. It keeps the key only in memory and forwards it only through the provider request path, never in game events, debugger logs, or Pi Durable storage. Warn when selecting remote HTTP. Snapshot the settings for an accepted completion so later edits affect only new calls.
- **Browser runtime.** Keep Pi model integration and Pi Durable in a dedicated browser module that subscribes to completion requests on the injected application-owned `AppEvent`. Pi Durable owns conversations and runs, with browser IndexedDB persistence following the prototype. Don't add a parallel Pi Agent loop for the same turn. The model adapter calls the backend proxy; provider streaming stays internal to the runtime.
- **Completion events and class.** Define TypeBox request and terminal response contracts in the shared events package and register them in its public schema and type unions. Each call has a fresh `requestId`; `sessionId` identifies its Pi Durable conversation. Neither ID grants access. The injected completion class exposes `createChatCompletion(messages, options)`, registers pending callbacks before dispatching the request, and uses one response subscription. It matches `requestId` and `sessionId`, resolves on success, and rejects on error. The runtime publishes the terminal outcome; the game bus does not carry token deltas. Matching terminal outcomes, completion timeouts, and teardown clear pending entries. Duplicates and late or unrelated responses cannot settle a call. Error events must not expose credentials.
- **Move acknowledgment.** A Character owns the move outcome and emits a correlated acknowledgment for each move it processes. Success is emitted only after the Character reaches the requested destination and updates its state; include the addressed Agent, final position, and whether the Character sat. Invalid or unreachable destinations emit an error acknowledgment rather than disappearing silently. Acknowledgments identify the originating move, so a previous or unrelated move cannot stand in for the current council seating move. Keep existing movement and speech queue ownership unchanged.
- **Joke extension.** Register a standalone extension that receives the roster, the completion instance, and the application event bus. On `council:start`, select one roster entry at random. Request a short joke immediately if that Character is already seated in their assigned Council Room chair; otherwise wait for the selected Character's corresponding seating success. Do not wait for the other Characters. A matching move error ends the attempt without speech; there is no separate movement timeout. Use the selected Character's Agent conversation and dispatch one `character:speak` addressed to that Agent only after completion succeeds. Missing settings or a failed completion produces no joke speech and does not change the script.
- **Lifecycle.** While an attempt is waiting for movement or completion, the extension ignores further council starts. A later start can trigger a new attempt after the current one ends. This applies to both Run Demo and the debugger's Council Start. Register listeners before events can be sent; remove them at teardown and prevent disposed work from emitting speech. Keep the existing one-shot Run Demo and scripted lines unchanged.

## Testing Decisions

- **Primary seam: the game session and its event bus.** Follow the existing council tests: dispatch a council cue through the injected feed and advance the game in plain TypeScript, without Phaser or React. Inject an echo completion class and a fixed random choice. Assert there is no request while the chosen Character is en route, then exactly one request and one speech event addressed to that Character with the echoed prompt as text. Don't assert private state or mock out the Character's queue.
- At the same seam, cover a selected Character already seated, a matching move error, unrelated or stale acknowledgments, repeats during a pending attempt, a new start after an attempt ends, and teardown before a reply. Verify invalid or unreachable movement acknowledges an error rather than seating the Character. Retain the existing scripted-dialogue assertions.
- **Completion seam: the class on a real event feed.** Send concurrent requests and return responses out of order. Verify both IDs are matched, success resolves, error and timeout reject, and duplicate or late outcomes do not settle another call. For the browser runtime, use a fake model transport or an intercepted streaming response, following the prototype's provider tests. No live provider credentials in automated tests.
- **HTTP seam: the proxy route.** Exercise the API through HTTP against controlled upstreams. Cover exact allowlist matching, explicitly allowed loopback, rejection of unlisted origins, redirect rejection without following the target, and streaming. Use the prototype's proxy tests as prior art.
- Test settings normalization and the saved-versus-in-memory boundary directly. Don't add automated tests just for popup layout or opening and closing it.

## Out of Scope

- Codex OAuth, sign-in, and token refresh.
- A managed completion API, backend Agent execution, or server-side conversation persistence.
- Publishing a public proxy, production authentication or deployment, or migrating the game feed to WebSockets.
- Streaming token events to game consumers, a new chat page, the prototype's dice tool, or changes to scripted dialogue and seating rules.

## Further Notes

Use `prototype/parallel-pi-web-chat` as reference for browser persistence, streaming transport, and proxy behavior; this is not a merge of the throwaway chat UI. The `ready-for-agent` status means the spec is ready, not that implementation is authorized. Wait for explicit go-ahead before changing application code.

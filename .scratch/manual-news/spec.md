# Manual News Presets

Status: ready-for-agent

## Problem Statement

I want to test how the Council handles a particular headline and source without waiting for an RSS or Atom feed. The browser debugger can inject a local event, but it uses a synthetic source URL and bypasses the backend. The timed fake-news generator sends live events from the backend but doesn't write them to the News database. Neither lets me edit the source URL, save a set of test examples, and replay one through the same commit-and-wake-up path as a feed item.

## Solution

Add a dedicated test page with a grid of **News Presets**. A preset is one card with a source name, source URL, headline, and **Send** button. Cards are saved automatically in this browser and can be added or deleted without sending anything. An explicitly enabled, isolated test backend accepts each send over HTTP and commits it as a **News Item** before waking subscribers. A later send of the same card creates another item.

## User Stories

1. As a test operator, I want a dedicated page, so that I can prepare test news without using the event debugger.
2. As a test operator, I want to add multiple News Presets, so that I can keep several scenarios ready at once.
3. As a test operator, I want each card to show one preset and its own Send button, so that I know exactly which headline will be submitted.
4. As a test operator, I want to edit the source display name, so that I can test the effect of attribution.
5. As a test operator, I want to edit the source URL, so that I can model both trusted and untrusted sources rather than always supplying the synthetic domain.
6. As a test operator, I want to edit the headline, so that I can test both routine and potentially market-moving news.
7. As a test operator, I want edits to save automatically, so that I don't have to manage a separate Save action.
8. As a test operator, I want unfinished drafts to survive a reload, so that I can finish a preset later.
9. As a test operator, I want to delete an obsolete preset, so that I can keep the grid useful.
10. As a test operator, I want adding, editing, and deleting cards to be local actions, so that only an explicit Send creates a server-side item.
11. As a test operator, I want Send unavailable until all required values are valid, so that I can correct an incomplete card before submitting.
12. As a test operator, I want Send disabled on a card while that request is pending, so that a rapid second click doesn't submit it twice.
13. As a test operator, I want per-card success or failure feedback, so that I know whether the server acknowledged the submission.
14. As a test operator, I want to keep the preset unchanged after sending, so that I can reuse it without retyping anything.
15. As a test operator, I want to resend the same preset later, so that I can replay a scenario even when its previous item is already stored or displayed.
16. As a test operator, I want to run manual ingestion without any feed workers configured, so that unrelated headlines don't interfere with a test.
17. As a test operator, I want to run manual and polled ingestion together on a test instance, so that I can test how both appear in the normal News flow.
18. As an instance operator, I want manual ingestion disabled by default, so that a live deployment doesn't accept simulated inputs.
19. As a News subscriber, I want the item committed before the wake-up, so that I can read it from the existing cursor stream immediately.
20. As a test operator, I want the committed item to reach the running game through the normal live stream, so that the Council evaluates the same source fields it would get from a feed.

## Implementation Decisions

- One News Preset is one draft, not a collection or a batch. The dedicated page uses a simple card grid with Add and per-card Delete and Send. Keep the grid in browser-local storage; a successful send is not required to save a draft. Deleting a card does not delete News Items already submitted from it.
- The HTTP submission accepts one source display name, source URL, and headline. Validate server-side even if the page validates first. Require nonblank text and an absolute HTTP(S) source URL without credentials or a fragment, consistent with configured feeds. The URL is attribution data, not a URL for the backend to fetch.
- The backend generates a fresh identity per accepted submission; SQLite assigns the cursor. Do not expose these fields or an upstream verification override as editable inputs. Within the isolated test instance, send the operator's attribution through the standard News Event without rewriting it to the synthetic domain.
- Gate the write endpoint on explicit server configuration, not merely page visibility. Use a separate test instance and its normal News SQLite database, isolated from any live News database and event stream. Identify the workflow as simulated to the operator. Allow zero configured feed sources when manual ingestion is enabled; otherwise preserve the existing feed configuration requirements.
- Feed polling and HTTP submission share the News module's transaction and post-commit notification path. A successful manual commit emits one payload-free `news:added` wake-up followed by one `news:item` for the committed row. Both origins use the same insertion-ordered cursor stream. Keep feed deduplication and existing subscriber contracts unchanged.
- A send reports success only after commit. Failed validation or a failed write produces no News Event. A successful HTTP response means the item was saved, not that a Council meeting started or reached a particular verdict.

## Testing Decisions

- Use the running API host as the primary integration seam. Submit over HTTP and check that the existing wake-up consumer can read the committed row, then verify the existing server-sent event stream delivers that same item. Use the host lifecycle, News wake-up, and live-stream tests as prior art; don't assert private calls or SQL implementation details.
- Exercise a manual-only configuration, a disabled endpoint, and invalid submissions. Verify disabled or invalid requests create no rows or live events. Resend the same valid fields and verify distinct identities and increasing cursors. Keep the existing feed tests green to protect feed deduplication and commit behavior.
- Test preset data and submission decisions directly at the browser-side state/storage and request boundary: multiple drafts survive restoration, including incomplete ones; edits and deletion don't send; only the selected valid draft supplies the request fields; success and failure leave the saved draft intact. Use browser settings persistence and debugger draft validation as prior art. Do not test card layout or DOM order.
- Check the Council integration by asserting that the existing live News Event receives the configured attribution unchanged, not by asserting a nondeterministic model verdict.

## Out of Scope

- Named collections of multiple headlines, bulk submission, scheduled replay, and preset import or export.
- Server-side preset storage, accounts, sharing, or cross-device sync.
- Fetching or publishing articles, changing Council verification policy, or submitting simulated items to a live deployment.
- Replacing the debugger, removing the timed fake-news generator, or adding historical replay to the live stream.
- Automatic retries or exactly-once delivery across network failures.

## Further Notes

Keep the game open separately when observing live delivery: the current stream is live-only, so opening the game after a send does not replay the committed row. The usual News Reader relevance checks and Council flow still apply.

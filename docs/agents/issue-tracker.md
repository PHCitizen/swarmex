# Issue tracker: Local Markdown

Issues and specs live in `.scratch/`, one directory per feature.

- Spec: `.scratch/<feature-slug>/spec.md`.
- Implementation tickets: `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, one file per ticket, numbered from `01`.
- Triage: record a `Status:` line near the top of each ticket using the strings in [Triage labels](triage-labels.md).
- Comments: append conversation history under `## Comments`.

To publish, create the file at the appropriate path, creating directories as needed. To fetch a ticket, read the referenced file; if given a ticket number, resolve it within the relevant feature.

## Wayfinding

- Map: `.scratch/<effort>/map.md`, with Notes, Decisions-so-far, and Fog sections.
- Child tickets: `.scratch/<effort>/issues/<NN>-<slug>.md`, numbered from `01`. Put the question in the body and record the `Type:` (`research`, `prototype`, `grilling`, or `task`).
- Dependencies: record `Blocked by: NN, NN` near the top. A ticket is unblocked when every listed ticket is `resolved`.
- Frontier: pick the lowest-numbered open, unblocked, unclaimed ticket.
- Claim: save `Status: claimed` before starting work.
- Resolve: append the answer under `## Answer`, save `Status: resolved`, then add a summary and link to Decisions-so-far in the map.

# Domain docs

This repo uses a multi-context layout:

- `GLOSSARY-MAP.md` at the repo root links to each context's `GLOSSARY.md`.
- `docs/adr/` records system-wide decisions.
- `src/<context>/docs/adr/` records context-specific decisions.

Before exploring, read the map and the glossaries it links to for the relevant contexts. Read ADRs that touch the work, both system-wide and within those contexts. If any of these files or directories are absent, proceed silently. Use the `domain-modeling` skill to add them when terms or decisions are settled.

Use glossary terms in issue titles, proposals, hypotheses, and test names. If a needed term is missing, check whether an existing term fits; otherwise note the gap for `domain-modeling`.

If a proposal conflicts with an ADR, name the ADR and explain why the decision should be reopened.

## Record what we learn

After a discussion settles something that future work will rely on, update its existing home in `docs/` or the relevant context glossary. Keep one authoritative home per topic and link to it from related docs.

- **Features:** Record agreed behavior in `docs/features/<feature-slug>.md` if no feature doc already exists. Keep tickets and draft specs in `.scratch/`.
- **Domain entities and terms:** Define them in the relevant context’s `GLOSSARY.md`. Update `GLOSSARY-MAP.md` when adding a context.
- **Architecture decisions:** Record the decision and rationale in the applicable `docs/adr/` directory.
- **Other durable information:** Update the relevant topic doc under `docs/`. Leave passing discussion and unresolved ideas in the ticket or spec.

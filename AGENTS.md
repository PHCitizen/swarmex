## Main rule
Do not dump tons of code. Be strategical, tactical and focus on long term state of the project. In short care to the project.
Make Strategical decision before writing code to help us gain better architecture and easy to maintain project.

## Frontend testing

Test core logic directly, including in TDD: assert what data or decisions the UI receives, using expected values grounded in a requirement or worked example.

Add presentation-only tests only when explicitly requested. This includes React parent/child structure, DOM order, layout or pixel positions, and simple UI state like opening or closing a toggle.

## Agent skills

### Events

Read [event conventions](.agents/skills/event-conventions/SKILL.md) before working on event contracts, registration, dispatch, or handlers.

### Issue tracker

Issues and specs live in `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Triage uses the five default status strings. See `docs/agents/triage-labels.md`.

### Domain docs

This repo uses a multi-context layout. See `docs/agents/domain.md` before exploring the codebase.

### Agent tools

Read [agent tools](docs/features/agent-tools.md) when defining an AI chat tool, adapting a domain session as a tool handler, or wiring tools into a completion runtime.

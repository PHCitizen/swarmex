# Choose the SaucerSwap prototype layout

Status: needs-info
Type: prototype

## Question

Which frontend structure makes quote → swap rehearsal → paper automation clearest?

- A: swap-first desk.
- B: automation-first workbench with session activity.
- C: guided three-step flow.

Run `pnpm prototype`, open `/prototype/saucerswap`, and switch layouts with the
bottom bar or `?variant=A|B|C`. Quote source, simulated mutations and disabled
signing are explicit. Expand **Prototype state** to inspect the full session.

## Context pointer

Prototype source: `apps/web/src/prototypes/saucerswap/`.
Shared development switcher: `apps/web/src/prototypes/PrototypeSwitcher.tsx`.
The existing `/` building demo and `apps/saucerswap-bot` CLI remain intact.

## Verdict and capture

Pending user feedback; no layout is validated yet. Once a layout wins, record
the verdict here, capture the full prototype on a throwaway branch and link that
branch here. Rewrite the chosen design for the real page and remove the
throwaway variants from the main implementation. Do not commit unrelated
existing CLI/research changes as part of prototype capture.

## Validation

- Typecheck, Biome and production build passed.
- The browser-only adapter returned a real HBAR → SAUCE testnet quote.
- Mirror Node CORS preflight permits browser POST requests.
- The existing Vite server serves the new route and prototype module on port 5173.
- No automated prototype tests were added. Browser visual review and the layout
  verdict remain pending.

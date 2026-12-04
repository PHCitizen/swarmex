# Choose the SaucerSwap prototype layout

Status: resolved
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
The layout experiment left the existing `/` building demo and CLI untouched.

## Verdict and capture

The user selected A, the swap-first desk. B, C, and the switcher were removed
from the active page. The committed three-layout prototype is preserved at
`44afcfb` (`prototype/saucerswap-layouts`).

## Validation

- Typecheck, Biome and production build passed.
- The browser-only adapter returned a real HBAR → SAUCE testnet quote.
- Mirror Node CORS preflight permits browser POST requests.
- The existing Vite server serves the new route and prototype module on port 5173.
- No presentation-only tests were added.

# SWARMEX front door

The site opens on a pixel-art main menu instead of dropping a first-time
visitor straight onto the city. It is an overlay, not a page: the city mounts,
streams news, and animates exactly as before, so pressing **Explore the city**
only removes a layer. Nothing is rebuilt, re-fetched, or re-initialised.

## What the visitor sees

| Part | Content |
| --- | --- |
| Kicker | `WELCOME TO THE CITY OF` |
| Wordmark | `SWARMEX` in the city cream with a mint pixel shadow |
| Tagline | "A city where crypto meets entertainment." |
| Copy | The Web3 / attractions / establishments introduction |
| Action | `EXPLORE THE CITY` - a mint pixel button with a hard ink shadow |
| Footer | `SWARMEX` badge plus a one-line description |

Behind the panel the real city is visible through a teal scrim, kept slightly
zoomed in (`main.welcome-open .floor`) so entering settles the world into place.
Decorative layers are CSS and inline SVG only: a pixel skyline with winking
windows, drifting `₿ / Ξ / ◎` glyphs, and CRT scanlines.

## Entering and returning

`src/welcome/welcome-gate.ts` owns the decision, apart from React:

- `shouldShowWelcome(storage, search)` - true on a first visit, false once
  `swarmex:entered` is stored, and always true while `?welcome` is in the URL.
- `rememberEntry(storage, search)` - records the visit, except during a
  `?welcome` replay so a preview never burns the first-visit state.
- A browser that refuses `localStorage` still gets the front door: reads fall
  back to "show it" and a refused write is ignored.

`main.tsx` keeps two pieces of state: whether the door is up, and whether it is
leaving. Clicking Explore writes the visit, starts the 620 ms fade, and then
unmounts `WelcomeScreen`. The game effect that mounts the city is untouched, so
the canvas element and every system behind it survive the transition.

## Layout and motion

- The card is `min(48rem, 100%)` with `box-sizing: border-box`, so it fits a
  360 px phone without horizontal scroll.
- Under 640 px the footer hides and the wordmark tightens; under 620 px tall the
  skyline and the long copy drop out so the button stays above the fold.
- Motion is stepped, not eased, to stay in the pixel-art idiom, and every
  animation is disabled under `prefers-reduced-motion: reduce`.

## Tests

`tests/welcome.spec.ts` covers the gate's decisions directly (fake and refusing
storage, the `?welcome` replay) plus the handover in the browser: the overlay
covers the city, exploring leaves the *same* canvas element mounted, a reload
goes straight to the city, and the button answers `Enter`.

`playwright.config.ts` seeds `swarmex:entered` as the default browser state, so
the other 40 city specs start as returning visitors with no welcome in the way.

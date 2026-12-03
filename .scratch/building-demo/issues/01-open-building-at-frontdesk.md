# 01: Open the building and see the Characters at the Frontdesk

**What to build:** Open the frontend without a backend and see three idle Characters at their Frontdesk tables in a top-down pixel view of a single floor.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] One web app runs in a pnpm workspace with pinned Node.js and pnpm, Vite, React, Phaser, strict TypeScript 7, and Biome. Biome and TypeScript checks pass.
- [x] The bottom-left Treasury shows three Frontdesk tables outside the Vault and visible gold bars behind the Vault door.
- [x] The top-left Council Room has a round table and one chair per Character. Two visibly inaccessible rooms under construction occupy the middle/right. A one-lane driveway runs along the right edge, with the sole entrance at the upper-right.
- [x] Three Characters begin idle at their assigned Frontdesk tables. React hosts the game, Phaser renders it, and plain TypeScript owns shared game state and individual Character state.
- [x] A browser smoke check verifies the app opens without a backend and shows the expected floor and starting positions.

## Answer

The frontend-only floor runs from `apps/web`. React hosts Phaser, while plain TypeScript owns the game and idle Character states. The web app's Playwright smoke check opens the floor without a backend and verifies all three Frontdesk starting positions. The browser walkthrough also confirmed the Treasury, Vault, Council Room, construction sites, driveway, and single entrance.

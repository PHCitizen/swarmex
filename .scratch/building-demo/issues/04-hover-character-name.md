# 04: Reveal a Character’s name on hover

**What to build:** Hover over a Character to see their name without clicking or taking control.

**Blocked by:** 01 — Open the building and see the Characters at the Frontdesk.

**Status:** resolved

- [x] Hovering each Character shows that Character’s name, and moving away hides the label.
- [x] Hover reveals only the name. Clicking does not open an inspection panel or issue any game command.
- [x] Have a reviewer verify the hover interaction in a browser without running the council scenario. Report what was observed; use a screenshot as evidence if helpful.

## Answer

An independent `agy` reviewer opened the Frontdesk in Chromium at 960×720 and 1440×900 without starting the council scenario. Hovering Mira, Orin, and Sable showed only their respective names, beside the sprites so neighboring Characters remained visible. Moving to empty floor or off the canvas hid the label. Clicking any Character left the floor unchanged, opened no inspection panel, and left **Run Demo** available.
/**
 * The welcome screen is the city's front door. It shows on a first visit and
 * then steps aside, so returning visitors land straight in the city. The city
 * itself is already mounted behind the screen: entering only drops an overlay
 * and never rebuilds the world.
 */
export const enteredKey = "swarmex:entered";

/** `?welcome` replays the screen without clearing the stored visit. */
const replayParam = "welcome";

type WelcomeStorage = Pick<Storage, "getItem" | "setItem">;

function replaying(search: string): boolean {
  return new URLSearchParams(search).has(replayParam);
}

/** True when the front door should be shown for this visit. */
export function shouldShowWelcome(
  storage: WelcomeStorage,
  search: string,
): boolean {
  if (replaying(search)) return true;
  try {
    return storage.getItem(enteredKey) !== "1";
  } catch {
    // Private modes can refuse storage; the welcome still has to work.
    return true;
  }
}

/** Remember that this browser has already been inside the city. */
export function rememberEntry(storage: WelcomeStorage, search: string): void {
  if (replaying(search)) return;
  try {
    storage.setItem(enteredKey, "1");
  } catch {
    // A refused write only means the welcome returns next time.
  }
}

import type { SyntheticEventFeed } from "./game/event-feed";
import { Game } from "./game/game";

export function mountDemo(
  feed: SyntheticEventFeed,
  mountScene: (game: Game, onReady: () => void) => () => void,
  onReady: () => void,
): () => void {
  const game = new Game();
  const disconnect = game.connect(feed);
  let disposed = false;

  const destroy = mountScene(game, () => {
    if (disposed) return;
    feed.start();
    onReady();
  });

  return () => {
    if (disposed) return;
    disposed = true;
    feed.stop();
    disconnect();
    destroy();
  };
}

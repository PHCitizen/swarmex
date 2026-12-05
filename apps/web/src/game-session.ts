import type { SyntheticEventFeed } from "./game/events/event-feed";
import { Game, type GameOptions } from "./game/game";

export function mountGame(
  feed: SyntheticEventFeed,
  mountScene: (game: Game, onReady: () => void) => () => void,
  onReady: () => void,
  gameOptions?: GameOptions,
): () => void {
  const game = new Game(gameOptions);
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

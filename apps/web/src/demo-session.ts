import { createDemoRunner } from "./demo-runner";
import type { SyntheticEventFeed } from "./game/event-feed";
import { Game } from "./game/game";

export function mountDemo(
  feed: SyntheticEventFeed,
  mountScene: (game: Game, onReady: () => void) => () => void,
  onReady: (runDemo: () => boolean) => void,
): () => void {
  const demo = createDemoRunner(feed);
  const game = new Game();
  const disconnect = game.connect(feed);
  let disposed = false;

  const destroy = mountScene(game, () => {
    if (disposed) return;
    feed.start();
    onReady(demo.run);
  });

  return () => {
    if (disposed) return;
    disposed = true;
    demo.cancel();
    feed.stop();
    disconnect();
    destroy();
  };
}

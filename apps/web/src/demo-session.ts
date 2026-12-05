import { createDemoRunner, type Schedule } from "./demo-runner";
import type { SyntheticEventFeed } from "./game/events/event-feed";
import { Game, type GameOptions } from "./game/game";

export function mountDemo(
  feed: SyntheticEventFeed,
  mountScene: (game: Game, onReady: () => void) => () => void,
  onReady: (runDemo: () => boolean) => void,
  schedule?: Schedule,
  gameOptions?: GameOptions,
): () => void {
  const demo = createDemoRunner(feed, undefined, schedule);
  const game = new Game(gameOptions);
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

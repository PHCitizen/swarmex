import type Phaser from "phaser";

const logos = {
  BTC: "btc.svg",
  ETH: "eth.svg",
  HBAR: "hbar.svg",
  SAUCE: "sauce.png",
} as const;

export function preloadTokenLogos(scene: Phaser.Scene) {
  for (const [symbol, file] of Object.entries(logos)) {
    const key = `token-${symbol}`;
    const url = `${import.meta.env.BASE_URL}logos/${file}`;
    if (file.endsWith(".svg")) {
      scene.load.svg(key, url, { width: 96, height: 96 });
    } else {
      scene.load.image(key, url);
    }
  }
}

export function drawTokenLogo(
  scene: Phaser.Scene,
  symbol: keyof typeof logos,
  x: number,
  y: number,
  size: number,
) {
  return scene.add
    .image(x, y, `token-${symbol}`)
    .setDisplaySize(size, size)
    .setDepth(1);
}

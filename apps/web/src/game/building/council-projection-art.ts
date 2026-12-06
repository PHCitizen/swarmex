import type Phaser from "phaser";
import type { Position } from "./building";

/** Scene-owned layers keep the table still while its hologram comes alive. */
export function drawCouncilProjection(scene: Phaser.Scene, { x, y }: Position) {
  const layer = () => scene.add.graphics({ x, y }).setDepth(1);
  const glow = layer()
    .fillStyle(0x74ead8, 0.04)
    .fillCircle(0, 0, 16)
    .fillStyle(0x74ead8, 0.08)
    .fillCircle(0, 0, 11)
    .fillStyle(0x74ead8, 0.12)
    .fillCircle(0, 0, 7);
  const dial = layer().lineStyle(1, 0x74ead8, 0.3);
  for (let tick = 0; tick < 12; tick++) {
    const angle = (tick * Math.PI) / 6;
    const inner = tick % 3 === 0 ? 14.5 : 15.5;
    dial
      .beginPath()
      .moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner)
      .lineTo(Math.cos(angle) * 16.5, Math.sin(angle) * 16.5)
      .strokePath();
  }
  const ripple = layer().lineStyle(1, 0x9affeb, 0.45).strokeCircle(0, 0, 6);
  const orbit = layer()
    .lineStyle(1, 0x68bebd, 0.65)
    .strokeEllipse(0, 0, 26, 10)
    .lineStyle(1, 0x9affeb, 0.4)
    .strokeEllipse(0, 0, 11, 23);
  const tiltedOrbit = layer()
    .setRotation(-Math.PI / 4)
    .lineStyle(1, 0x86bfff, 0.4)
    .strokeEllipse(0, 0, 27, 12)
    .fillStyle(0xc5e5ff)
    .fillCircle(-13.5, 0, 1.1);
  const satellite = layer();
  // Short fading trails read clearly at pixel scale without flashing.
  for (let step = 10; step >= 0; step--) {
    const angle = -0.16 - step * 0.075;
    satellite
      .fillStyle(0xffbf53, (1 - step / 11) * 0.85)
      .fillCircle(
        Math.cos(angle) * 13,
        Math.sin(angle) * 13,
        step === 0 ? 2 : 0.8,
      );
  }
  satellite
    .fillStyle(0xfff0bf)
    .fillCircle(Math.cos(-0.16) * 13, Math.sin(-0.16) * 13, 0.8);
  const counterOrbit = layer()
    .lineStyle(1, 0x74ead8, 0.45)
    .beginPath()
    .arc(0, 0, 15.5, 0.2, 1.5)
    .strokePath()
    .fillStyle(0xb7fff0)
    .fillCircle(Math.cos(1.5) * 15.5, Math.sin(1.5) * 15.5, 1.2);
  const core = layer()
    .fillStyle(0x103c43)
    .fillCircle(0, 0, 5.5)
    .lineStyle(1, 0x74ead8, 0.8)
    .strokeCircle(0, 0, 5.5)
    .fillStyle(0x24a99f)
    .fillCircle(0, 0, 4.5)
    .fillStyle(0x6ad7c4)
    .fillCircle(-0.6, -0.6, 3.5)
    .lineStyle(0.7, 0xb7fff0, 0.75)
    .strokeEllipse(0, 0, 4, 10)
    .lineStyle(0.7, 0x103c43, 0.65)
    .strokeEllipse(0, 0, 10, 4)
    .fillStyle(0xc6fff0, 0.8)
    .fillCircle(-1.2, -1.2, 1.5);
  const glint = layer().lineStyle(1, 0xe4fff7, 0.85);
  for (const angle of [0, Math.PI / 2]) {
    glint
      .beginPath()
      .moveTo(Math.cos(angle) * -2, Math.sin(angle) * -2)
      .lineTo(Math.cos(angle) * 2, Math.sin(angle) * 2)
      .strokePath();
  }

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // Transform existing geometry rather than rebuilding the floor every frame.
  for (const [target, duration, direction] of [
    [core, 4800, 1],
    [orbit, 14000, 1],
    [tiltedOrbit, 19000, -1],
    [satellite, 3600, 1],
    [counterOrbit, 6400, -1],
  ] as const) {
    scene.tweens.add({
      targets: target,
      rotation: target.rotation + direction * Math.PI * 2,
      duration,
      ease: "Linear",
      repeat: -1,
    });
  }
  scene.tweens.add({
    targets: ripple,
    scale: 2.6,
    alpha: 0,
    duration: 2600,
    repeatDelay: 500,
    ease: "Sine.Out",
    repeat: -1,
  });
  scene.tweens.add({
    targets: glint,
    angle: 90,
    alpha: 0.2,
    scale: 0.65,
    duration: 2200,
    ease: "Sine.InOut",
    yoyo: true,
    repeat: -1,
  });
  scene.tweens.add({
    targets: glow,
    scale: 1.12,
    alpha: 0.55,
    duration: 1600,
    ease: "Sine.InOut",
    yoyo: true,
    repeat: -1,
  });
  scene.tweens.add({
    targets: core,
    scale: 1.12,
    duration: 1600,
    ease: "Sine.InOut",
    yoyo: true,
    repeat: -1,
  });
}

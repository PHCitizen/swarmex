import type Phaser from "phaser";

type OrbitSpec = Readonly<{
  radius: number;
  tiltBase: number;
  tiltAmp: number;
  tiltFreq: number;
  rollBase: number;
  rollSpeed: number;
  orbitSpeed: number;
  phaseOffset: number;
  color: number;
}>;

type ProjectedPoint = Readonly<{
  x: number;
  y: number;
  z: number;
  scale: number;
}>;

const MINT = 0x74ead8;
const MINT_DARK = 0x0f5e59;
const MINT_MID = 0x1ca89a;
const MINT_BRIGHT = 0xc8fff4;
const AMBER = 0xffbf53;
const WHITE = 0xffffff;

const FOCAL_LENGTH = 38;
const RING_SEGMENTS = 36;
const TRAIL_STEPS = 12;

const ORBITS: readonly OrbitSpec[] = [
  {
    radius: 11.4,
    tiltBase: 0.58,
    tiltAmp: 0.22,
    tiltFreq: 0.7,
    rollBase: -0.35,
    rollSpeed: 0.55,
    orbitSpeed: (Math.PI * 2) / 2.0,
    phaseOffset: 0,
    color: MINT,
  },
  {
    radius: 10.6,
    tiltBase: -0.62,
    tiltAmp: 0.24,
    tiltFreq: 0.55,
    rollBase: 0.95,
    rollSpeed: -0.45,
    orbitSpeed: -(Math.PI * 2) / 2.5,
    phaseOffset: 2.1,
    color: AMBER,
  },
  {
    radius: 9.0,
    tiltBase: 0.85,
    tiltAmp: 0.2,
    tiltFreq: 0.85,
    rollBase: 2.1,
    rollSpeed: 0.38,
    orbitSpeed: (Math.PI * 2) / 1.65,
    phaseOffset: 4.2,
    color: MINT_BRIGHT,
  },
];

function project3D(
  px: number,
  py: number,
  pz: number,
  tilt: number,
  roll: number,
): ProjectedPoint {
  // Rotate around X (tilt toward/away from viewer)
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const ty = py * cosT - pz * sinT;
  const tz = py * sinT + pz * cosT;

  // Rotate around Z (precession)
  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);
  const rx = px * cosR - ty * sinR;
  const ry = px * sinR + ty * cosR;

  // Perspective foreshortening: closer (tz > 0) appears larger, farther (tz < 0) smaller.
  const scale = FOCAL_LENGTH / (FOCAL_LENGTH - tz);
  return {
    x: rx * scale,
    y: ry * scale,
    z: tz,
    scale,
  };
}

function drawTableBase(
  g: Phaser.GameObjects.Graphics,
  timeSec: number,
): void {
  // Subtle perspective-squashed hologram emitter rings on the table floor
  for (const offset of [0, 0.5]) {
    const pulse = (timeSec * 0.85 + offset) % 1;
    const rx = 4 + pulse * 11.5;
    const ry = rx * 0.62;
    const alpha = (1 - pulse) * (1 - pulse) * 0.55;
    if (alpha > 0.03) {
      g.lineStyle(1, offset === 0 ? MINT : AMBER, alpha).strokeEllipse(
        0,
        2,
        rx * 2,
        ry * 2,
      );
    }
  }

  // Elliptical base scanner ring grounding the 3D hologram onto the table
  g.lineStyle(1, 0x4fb8b2, 0.38).strokeEllipse(0, 2, 29, 18);
  const baseAngle = -timeSec * 1.1;
  for (let i = 0; i < 3; i++) {
    const a = baseAngle + (i * Math.PI * 2) / 3;
    const bx = Math.cos(a) * 14.5;
    const by = 2 + Math.sin(a) * 9;
    g.fillStyle(i % 2 === 0 ? MINT : AMBER, 0.9).fillCircle(bx, by, 1.0);
  }
}

function draw3DSphereCore(
  g: Phaser.GameObjects.Graphics,
  timeSec: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.8);
  const r = 4.9;

  // Outer volumetric glow
  g.fillStyle(MINT, 0.16 + pulse * 0.12).fillCircle(0, 0, 8.8 + pulse * 1.6);
  g.fillStyle(MINT, 0.28 + pulse * 0.14).fillCircle(0, 0, 6.2 + pulse * 0.8);

  // Shaded 3D sphere body (dark ambient -> mid lit dome -> bright upper-left highlight)
  g.fillStyle(MINT_DARK, 1).fillCircle(0, 0, r);
  g.fillStyle(MINT_MID, 1).fillCircle(-0.6, -0.7, r * 0.84);
  g.fillStyle(MINT, 1).fillCircle(-1.1, -1.2, r * 0.62);

  // Rotating 3D meridian & equator curves across the front hemisphere
  const spin = timeSec * 1.6;
  const tilt = 0.35;
  g.lineStyle(0.9, MINT_BRIGHT, 0.6);
  for (let m = 0; m < 2; m++) {
    const lonOffset = spin + (m * Math.PI) / 2;
    let drawing = false;
    for (let i = 0; i <= 24; i++) {
      const lat = (i / 24) * Math.PI * 2;
      const sx = r * Math.cos(lat) * Math.sin(lonOffset);
      const sy = r * Math.sin(lat);
      const sz = r * Math.cos(lat) * Math.cos(lonOffset);
      const p = project3D(sx, sy, sz, tilt, -0.2);
      if (p.z >= 0) {
        if (!drawing) {
          g.beginPath();
          g.moveTo(p.x, p.y);
          drawing = true;
        } else {
          g.lineTo(p.x, p.y);
        }
      } else if (drawing) {
        g.strokePath();
        drawing = false;
      }
    }
    if (drawing) g.strokePath();
  }

  // Crisp 3D specular highlight + subtle bottom-right rim bounce light
  g.fillStyle(MINT_BRIGHT, 0.9).fillCircle(-1.7, -1.8, 1.3);
  g.fillStyle(WHITE, 0.95).fillCircle(-1.9, -2.0, 0.7);
}

function drawOrbitPass(
  g: Phaser.GameObjects.Graphics,
  orbit: OrbitSpec,
  timeSec: number,
  pass: "back" | "front",
): ProjectedPoint | null {
  const tilt =
    orbit.tiltBase + Math.sin(timeSec * orbit.tiltFreq) * orbit.tiltAmp;
  const roll = orbit.rollBase + timeSec * orbit.rollSpeed;
  const isFront = pass === "front";

  for (let i = 0; i < RING_SEGMENTS; i++) {
    const t0 = (i / RING_SEGMENTS) * Math.PI * 2;
    const t1 = ((i + 1) / RING_SEGMENTS) * Math.PI * 2;
    const p0 = project3D(
      orbit.radius * Math.cos(t0),
      0,
      orbit.radius * Math.sin(t0),
      tilt,
      roll,
    );
    const p1 = project3D(
      orbit.radius * Math.cos(t1),
      0,
      orbit.radius * Math.sin(t1),
      tilt,
      roll,
    );
    const midZ = (p0.z + p1.z) * 0.5;
    if (midZ >= 0 !== isFront) continue;

    const depthAlpha = isFront ? 0.55 + Math.min(0.4, midZ / 25) : 0.18;
    const width = isFront ? 1.25 : 0.8;
    g.lineStyle(width, orbit.color, depthAlpha);
    g.beginPath();
    g.moveTo(p0.x, p0.y);
    g.lineTo(p1.x, p1.y);
    g.strokePath();
  }

  const headTheta = timeSec * orbit.orbitSpeed + orbit.phaseOffset;
  const dir = orbit.orbitSpeed >= 0 ? 1 : -1;
  for (let i = TRAIL_STEPS; i >= 1; i--) {
    const th = headTheta - dir * i * 0.1;
    const p = project3D(
      orbit.radius * Math.cos(th),
      0,
      orbit.radius * Math.sin(th),
      tilt,
      roll,
    );
    if (p.z >= 0 !== isFront) continue;
    const fade = (1 - i / (TRAIL_STEPS + 1)) * (isFront ? 0.92 : 0.3);
    g.fillStyle(orbit.color, fade).fillCircle(p.x, p.y, 0.9 * p.scale);
  }

  const head = project3D(
    orbit.radius * Math.cos(headTheta),
    0,
    orbit.radius * Math.sin(headTheta),
    tilt,
    roll,
  );
  if (head.z >= 0 === isFront) {
    g.fillStyle(orbit.color, isFront ? 0.4 : 0.14).fillCircle(
      head.x,
      head.y,
      2.6 * head.scale,
    );
    g.fillStyle(orbit.color, isFront ? 1 : 0.5).fillCircle(
      head.x,
      head.y,
      1.45 * head.scale,
    );
    if (isFront) {
      g.fillStyle(WHITE, 0.95).fillCircle(head.x, head.y, 0.75 * head.scale);
      return head;
    }
  }
  return null;
}

function drawEnergyArcs(
  g: Phaser.GameObjects.Graphics,
  timeSec: number,
  targets: readonly ProjectedPoint[],
): void {
  if (targets.length === 0) return;
  const tick = Math.floor(timeSec * 12);
  for (let i = 0; i < targets.length; i++) {
    const hash = ((tick * 1103515245 + i * 12345) >>> 16) & 0xff;
    if (hash > 76) continue;
    const target = targets[i];
    const nx = -target.y;
    const ny = target.x;
    const len = Math.hypot(nx, ny) || 1;
    const jitter = ((hash % 5) - 2) * 0.85;
    const mx = target.x * 0.5 + (nx / len) * jitter;
    const my = target.y * 0.5 + (ny / len) * jitter;

    g.lineStyle(1, i % 2 === 0 ? WHITE : MINT_BRIGHT, 0.8);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(mx, my);
    g.lineTo(target.x, target.y);
    g.strokePath();
  }
}

function renderProjection(
  g: Phaser.GameObjects.Graphics,
  timeSec: number,
  allowArcs: boolean,
): void {
  g.clear();
  drawTableBase(g, timeSec);
  for (const orbit of ORBITS) drawOrbitPass(g, orbit, timeSec, "back");
  draw3DSphereCore(g, timeSec);

  const frontHeads: ProjectedPoint[] = [];
  for (const orbit of ORBITS) {
    const head = drawOrbitPass(g, orbit, timeSec, "front");
    if (head) frontHeads.push(head);
  }
  if (allowArcs) drawEnergyArcs(g, timeSec, frontHeads);
}

export function drawCouncilProjection(
  scene: Phaser.Scene,
  x: number,
  y: number,
) {
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const graphics = scene.add.graphics().setPosition(x, y).setDepth(1);
  renderProjection(graphics, 0, false);
  if (reducedMotion) return;

  let elapsedSec = 0;
  const onUpdate = (_time: number, delta: number) => {
    elapsedSec += delta / 1000;
    renderProjection(graphics, elapsedSec, true);
  };
  scene.events.on("update", onUpdate);
  scene.events.once("shutdown", () => {
    scene.events.off("update", onUpdate);
  });
}

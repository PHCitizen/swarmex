import type { Area } from "./building";

export const gpuFarmBounds = {
  x: -168,
  y: 36,
  width: 156,
  height: 196,
} as const satisfies Area;

export const solarFarmBounds = {
  x: -168,
  y: 260,
  width: 156,
  height: 112,
} as const satisfies Area;

const defaultGpuFarmName = "GPU FARM";

function parseHostname(baseUrl: string): string | null {
  const trimmed = baseUrl.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.hostname.replace(/\.+$/, "") || null;
  } catch {
    return null;
  }
}

function isIpLiteral(hostname: string): boolean {
  if (hostname.startsWith("[") || hostname.includes(":")) return true;
  return /^\d+(?:\.\d+){3}$/.test(hostname);
}

function sanitizeSignText(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9/ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Builds the GPU Farm sign text from an API base URL's second-level domain,
 * sanitized to glyphs supported by `pixelLettering`.
 */
export function gpuFarmName(baseUrl: string): string {
  const hostname = parseHostname(baseUrl);
  if (!hostname || isIpLiteral(hostname)) return defaultGpuFarmName;

  const labels = hostname.split(".").filter(Boolean);
  if (labels.length === 0) return defaultGpuFarmName;

  const secondLevel =
    labels.length === 1 ? labels[0] : labels[labels.length - 2];
  const sanitized = sanitizeSignText(secondLevel);
  return sanitized ? `${sanitized} GPU FARM` : defaultGpuFarmName;
}

/**
 * Selects pixel size and safely clips a GPU Farm sign so it stays inside its
 * plaque width using only `pixelLettering`-supported glyphs.
 */
export function fitGpuFarmSign(
  label: string,
  maxWidth: number,
): Readonly<{ text: string; size: number; width: number }> {
  const sanitized = sanitizeSignText(label) || defaultGpuFarmName;
  const size =
    [1.5, 1].find(
      (candidate) => (sanitized.length * 4 - 1) * candidate <= maxWidth,
    ) ?? 1;
  const maxCharacters = Math.max(1, Math.floor((maxWidth + size) / (4 * size)));

  let text = sanitized;
  if (text.length > maxCharacters) {
    const suffix = ` ${defaultGpuFarmName}`;
    if (maxCharacters > suffix.length + 1 && text.endsWith(suffix)) {
      const prefix = text.slice(0, maxCharacters - suffix.length).trimEnd();
      text = prefix
        ? `${prefix}${suffix}`
        : text.slice(0, maxCharacters).trim();
    } else {
      text = text.slice(0, maxCharacters).trim();
    }
  }

  return {
    text,
    size,
    width: (text.length * 4 - 1) * size,
  };
}

export const solarSupplyRange = {
  minKwh: 24,
  maxKwh: 240,
} as const;

export type SolarFarmTelemetry = Readonly<{
  supplyRatio: number;
  kwh: number;
  kwhLabel: string;
  spectrumColor: number;
  trackerTilt: number;
  activitySpeed: number;
}>;

export type SolarSpectrumSegment = Readonly<{
  index: number;
  ratio: number;
  color: number;
  lit: boolean;
  activeEdge: boolean;
}>;

const spectrumStops: readonly { ratio: number; color: number }[] = [
  { ratio: 0, color: 0xe84848 },
  { ratio: 0.25, color: 0xf5843d },
  { ratio: 0.5, color: 0xffbf53 },
  { ratio: 0.75, color: 0x9ce05a },
  { ratio: 1, color: 0x46e38a },
];

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function interpolateHexColor(from: number, to: number, t: number): number {
  const r1 = (from >> 16) & 0xff;
  const g1 = (from >> 8) & 0xff;
  const b1 = from & 0xff;
  const r2 = (to >> 16) & 0xff;
  const g2 = (to >> 8) & 0xff;
  const b2 = to & 0xff;
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return (r << 16) | (g << 8) | b;
}

/**
 * Maps a normalized supply ratio in [0, 1] along a red-to-green spectrum.
 */
export function supplySpectrumColor(ratio: number): number {
  const clamped = clamp01(ratio);
  for (let i = 1; i < spectrumStops.length; i++) {
    const prev = spectrumStops[i - 1];
    const next = spectrumStops[i];
    if (clamped <= next.ratio) {
      const span = next.ratio - prev.ratio;
      const localT = span > 0 ? (clamped - prev.ratio) / span : 0;
      return interpolateHexColor(prev.color, next.color, localT);
    }
  }
  return spectrumStops[spectrumStops.length - 1].color;
}

/**
 * Computes discrete red-to-green gauge segments for the current supply ratio.
 */
export function solarSpectrumSegments(
  supplyRatio: number,
  segmentCount = 22,
): SolarSpectrumSegment[] {
  const count = Math.max(1, Math.floor(segmentCount));
  const clamped = clamp01(supplyRatio);
  const litCount = Math.round(clamped * count);

  return Array.from({ length: count }, (_, index) => {
    const ratio = count === 1 ? 1 : index / (count - 1);
    return {
      index,
      ratio,
      color: supplySpectrumColor(ratio),
      lit: index < litCount,
      activeEdge: litCount > 0 && index === litCount - 1,
    };
  });
}

/**
 * Computes live Solar Farm telemetry (variable KWH, supply ratio, spectrum color,
 * sun-tracker tilt, and mechanical speed) for a given elapsed simulation time.
 */
export function solarFarmTelemetry(elapsedMs: number): SolarFarmTelemetry {
  const seconds = Math.max(0, elapsedMs) / 1000;
  const wave =
    0.5 +
    0.35 * Math.sin(seconds * 0.42) +
    0.11 * Math.sin(seconds * 1.3 + 0.9) +
    0.04 * Math.sin(seconds * 3.1 + 2.0);
  const supplyRatio = clamp01(wave);
  const kwh = Math.round(
    solarSupplyRange.minKwh +
      supplyRatio * (solarSupplyRange.maxKwh - solarSupplyRange.minKwh),
  );

  return {
    supplyRatio,
    kwh,
    kwhLabel: `${kwh} KWH`,
    spectrumColor: supplySpectrumColor(supplyRatio),
    trackerTilt: Math.sin(seconds * 0.65),
    activitySpeed: 0.45 + supplyRatio * 1.15,
  };
}

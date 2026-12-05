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

import { characterPortrait } from "../game/character/character-art";

export function CharacterAvatar({ name }: { name: string }) {
  const portrait = characterPortrait(name);
  if (!portrait) return null;
  const { rows, colors } = portrait;

  return (
    <svg
      className="council-character-avatar"
      viewBox={`0 0 ${rows[0].length} ${rows.length}`}
      aria-hidden="true"
      focusable="false"
      shapeRendering="crispEdges"
    >
      {rows.flatMap((row, y) =>
        [...row].map((pixel, x) => {
          const color = colors[pixel as keyof typeof colors];
          return color === undefined ? null : (
            <rect
              // biome-ignore lint/suspicious/noArrayIndexKey: Pixel coordinates are stable identities in a fixed stencil.
              key={`${x}-${y}`}
              x={x}
              y={y}
              width={1}
              height={1}
              fill={`#${color.toString(16).padStart(6, "0")}`}
            />
          );
        }),
      )}
    </svg>
  );
}

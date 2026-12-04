let sequence = 0;

export function createMoveId(): string {
  sequence += 1;
  return `move-${sequence}`;
}

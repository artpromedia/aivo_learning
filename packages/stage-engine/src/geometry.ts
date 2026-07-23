/**
 * Stage geometry (ADR-002): a fixed 1280×800 design space uniformly
 * scaled to fit the viewport. Positions are percentages of that space,
 * exactly as the design prototype lays them out.
 */

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 800;

/** `fitStage()` — uniform scale that letterboxes the design space. */
export function fitStageScale(viewportWidth: number, viewportHeight: number): number {
  if (viewportWidth <= 0 || viewportHeight <= 0) return 1;
  return Math.min(viewportWidth / STAGE_WIDTH, viewportHeight / STAGE_HEIGHT);
}

export interface StagePoint {
  /** Percent of stage width (0–100). */
  x: number;
  /** Percent of stage height (0–100). */
  y: number;
}

/**
 * Drop-zone centers for an N-slot container row (hero scene layout —
 * ported from the prototype's `zoneXY`).
 */
export function zoneCenter(index: number, total: number): StagePoint {
  return { x: 66 - (total - 1) * 4 + index * 8, y: 57 };
}

/** Home positions for the two addend groups (prototype layout). */
const GROUP_A_HOMES: StagePoint[] = [
  { x: 13, y: 58 },
  { x: 25, y: 66 },
  { x: 16, y: 74 },
  { x: 31, y: 57 },
];
const GROUP_B_HOMES: StagePoint[] = [
  { x: 39, y: 30 },
  { x: 47, y: 36 },
  { x: 33, y: 35 },
];

/** Home position for the j-th item of an addend group (0 = A, 1 = B). */
export function homePosition(groupIndex: number, itemIndex: number): StagePoint {
  const table = groupIndex === 0 ? GROUP_A_HOMES : GROUP_B_HOMES;
  const base = table[itemIndex % table.length];
  // Overflow items fan out slightly so they never stack invisibly.
  const extra = Math.floor(itemIndex / table.length);
  return { x: base.x + extra * 5, y: base.y + extra * 4 };
}

/**
 * Nearest empty zone within reach of (x, y), or -1. `aspect` corrects the
 * y-distance for the stage's aspect ratio (prototype: rect.height/width).
 */
export function nearestZone(
  x: number,
  y: number,
  zones: StagePoint[],
  occupied: ReadonlySet<number>,
  aspect = STAGE_HEIGHT / STAGE_WIDTH,
  radius = 6.5,
): number {
  for (let i = 0; i < zones.length; i++) {
    if (occupied.has(i)) continue;
    const zone = zones[i];
    if (Math.hypot(x - zone.x, (y - zone.y) * aspect) < radius) return i;
  }
  return -1;
}

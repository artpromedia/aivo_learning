/**
 * Polygon geometry helpers for the learner geometry work surface — pure functions
 * (UI-agnostic) so the interactive canvas in LearnerSurfaces.tsx and its unit tests
 * share one implementation. All angles are in degrees; coordinates are canvas units
 * (works in y-up math coords and y-down screen coords alike — orientation-aware).
 */

/** 2-D point in canvas coordinates. */
export interface Pt {
  x: number;
  y: number;
}

const TWO_PI = 2 * Math.PI;

/**
 * Signed shoelace area. Positive when the vertex order is counter-clockwise in the
 * coordinate system used (so clockwise-looking polygons in y-down screen coords are positive).
 */
export function signedArea(points: Pt[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

/** Absolute polygon area (shoelace formula). 0 for fewer than 3 points. */
export function polygonArea(points: Pt[]): number {
  return Math.abs(signedArea(points));
}

/** Perimeter of the closed polygon (sum of all edge lengths, incl. last→first). */
export function polygonPerimeter(points: Pt[]): number {
  if (points.length < 2) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return sum;
}

/**
 * Interior angle (degrees, 0–360) at every vertex of a simple polygon. Handles reflex
 * corners of concave polygons (> 180°) by measuring on the interior side, which is
 * derived from the polygon's winding orientation. Returns 0s for fewer than 3 points.
 */
export function interiorAngles(points: Pt[]): number[] {
  const n = points.length;
  if (n < 3) return points.map(() => 0);
  const ccw = signedArea(points) > 0;
  return points.map((p, i) => {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    // Rotation from the outgoing edge (→ next) to the incoming edge (→ prev), CCW-positive.
    let ang = Math.atan2(prev.y - p.y, prev.x - p.x) - Math.atan2(next.y - p.y, next.x - p.x);
    ang = ((ang % TWO_PI) + TWO_PI) % TWO_PI; // normalize to [0, 2π)
    const deg = (ang * 180) / Math.PI;
    return ccw ? deg : 360 - deg;
  });
}

/** Snap a value to the nearest multiple of `grid` (grid ≤ 0 returns the value unchanged). */
export function snapTo(value: number, grid: number): number {
  return grid > 0 ? Math.round(value / grid) * grid : value;
}

/** Clamp a value into [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

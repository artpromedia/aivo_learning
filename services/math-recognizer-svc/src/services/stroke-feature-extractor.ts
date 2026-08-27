export interface InkStrokePoint {
  x: number;
  y: number;
  t?: number;
}

export interface InkStrokeLike {
  id?: string;
  /** Full point arrays, or a privacy-minimized point count (what
   * learning-svc's scratch-pad delegation actually sends). */
  points: InkStrokePoint[] | number;
  tool?: string;
}

export interface StrokeFeatures {
  strokeCount: number;
  totalPoints: number;
  isBlank: boolean;
  hasErasers: boolean;
  averageStrokeLength: number;
}

export function extractStrokeFeatures(strokes: InkStrokeLike[] | undefined): StrokeFeatures {
  if (!strokes || strokes.length === 0) {
    return {
      strokeCount: 0,
      totalPoints: 0,
      isBlank: true,
      hasErasers: false,
      averageStrokeLength: 0,
    };
  }
  let totalPoints = 0;
  let totalLength = 0;
  let hasErasers = false;
  for (const stroke of strokes) {
    if (stroke.tool === "eraser") {
      hasErasers = true;
    }
    if (typeof stroke.points === "number") {
      totalPoints += Number.isFinite(stroke.points) ? Math.max(0, stroke.points) : 0;
      continue;
    }
    totalPoints += stroke.points.length;
    for (let i = 1; i < stroke.points.length; i++) {
      const dx = stroke.points[i].x - stroke.points[i - 1].x;
      const dy = stroke.points[i].y - stroke.points[i - 1].y;
      totalLength += Math.hypot(dx, dy);
    }
  }
  return {
    strokeCount: strokes.length,
    totalPoints,
    isBlank: totalPoints === 0,
    hasErasers,
    averageStrokeLength: strokes.length > 0 ? totalLength / strokes.length : 0,
  };
}

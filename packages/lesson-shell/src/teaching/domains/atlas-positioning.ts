import { z } from "zod";

export const atlasBeaconSchema = z.object({ id: z.string().min(1).max(40), name: z.string().min(1).max(40), col: z.number().int().nonnegative(), row: z.number().int().nonnegative(), radiusSquared: z.number().int().nonnegative() }).strict();
export type AtlasBeacon = z.infer<typeof atlasBeaconSchema>;

export function gridPlacement(features: readonly { id: string; col: number; row: number }[], clues: readonly { reference: string; deltaCol: number; deltaRow: number }[]): { col: number; row: number } {
  if (!clues.length) throw new Error("Placement needs a reference clue");
  const positions = clues.map(clue => {
    const reference = features.find(f => f.id === clue.reference);
    if (!reference) throw new Error("Unknown placement reference");
    return { col: reference.col + clue.deltaCol, row: reference.row + clue.deltaRow };
  });
  if (positions.some(p => p.col !== positions[0]!.col || p.row !== positions[0]!.row)) throw new Error("Placement clues disagree");
  return positions[0]!;
}

/** Exact intersection restricted to integer grid locations. Squared distances
 * avoid rounding irrational radii. This is not an Earth/clock GPS solver. */
export function gridRangeCandidates(cols: number, rows: number, beacons: readonly AtlasBeacon[]): { col: number; row: number }[] {
  if (!beacons.length) throw new Error("At least one range is required");
  const candidates: { col: number; row: number }[] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    if (beacons.every(b => (col - b.col) ** 2 + (row - b.row) ** 2 === b.radiusSquared)) candidates.push({ col, row });
  }
  return candidates;
}

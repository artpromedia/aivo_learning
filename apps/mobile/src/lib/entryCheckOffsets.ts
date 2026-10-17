/** Pure tap-offset math shared by the sound check and timing tasks.
 * Kept dependency-free so node --test can exercise it without expo-audio. */

/** Tap offsets (ms) relative to each scheduled tap-beat time. */
export function offsetsForTaps(taps: number[], beatTimes: number[], leadInBeats: number): number[] {
  const tapBeats = beatTimes.slice(leadInBeats);
  return taps.map((p) => {
    const nearest = tapBeats.reduce((best, b) => (Math.abs(b - p) < Math.abs(best - p) ? b : best), tapBeats[0] ?? 0);
    return Math.round(p - nearest);
  });
}

/** Median |tap − nearest beat| in ms, or null when there is nothing to score. */
export function medianOffsetMs(taps: number[], beatTimes: number[]): number | null {
  if (taps.length === 0 || beatTimes.length === 0) return null;
  const offsets = taps
    .map((p) => {
      const nearest = beatTimes.reduce((best, b) => (Math.abs(b - p) < Math.abs(best - p) ? b : best), beatTimes[0]);
      return p - nearest;
    })
    .sort((a, b) => Math.abs(a) - Math.abs(b));
  const mid = Math.floor(offsets.length / 2);
  const median = offsets.length % 2 === 0 ? (offsets[mid - 1] + offsets[mid]) / 2 : offsets[mid];
  return Math.round(median);
}

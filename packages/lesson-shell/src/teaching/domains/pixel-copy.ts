import type { PixelGradeBand } from "./pixel-schema.js";

export function pixelChoicePosition(segmentId: string, taskId: string): number {
  let hash = 2166136261;
  for (const char of `${segmentId}:${taskId}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash % 3;
}

export function pixelCopy(text: string, band: PixelGradeBand): string {
  if (band !== "prek2") return text;
  const simpler: Record<string, string> = { initialize: "start", execute: "run", iteration: "turn", condition: "rule" };
  return text.replace(/\b(initialize|execute|iteration|condition)\b/gi, word => {
    const replacement = simpler[word.toLowerCase()]!;
    return /^[A-Z]/.test(word) ? replacement[0]!.toUpperCase() + replacement.slice(1) : replacement;
  });
}

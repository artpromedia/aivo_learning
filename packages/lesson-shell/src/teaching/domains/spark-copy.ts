import type { SparkGradeBand } from "./spark-schema.js";

export function sparkChoicePosition(segmentId: string, taskId: string): number {
  let hash = 2166136261;
  for (const char of `${segmentId}:${taskId}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash % 3;
}

export function sparkCopy(text: string, band: SparkGradeBand): string {
  if (band === "35") return text.replace(/\bmeans?\b/gi, m => m.toLowerCase() === "means" ? "averages" : "average");
  if (band !== "prek2") return text;
  return text.replace(/\ban inference\b/gi, "a guess about why").replace(/\ban observation\b/gi, "what we saw")
    .replace(/\btrials\b/gi, m => /^[A-Z]/.test(m) ? "Tries" : "tries").replace(/\btrial\b/gi, m => /^[A-Z]/.test(m) ? "Try" : "try")
    .replace(/\binferences?\b/gi, "a guess about why").replace(/\bobservations?\b/gi, "what we saw")
    .replace(/\bfactors?\b/gi, "what we changed").replace(/\bmeans\b/gi, "typical results")
    .replace(/\bmean\b/gi, "typical result").replace(/\branges?\b/gi, "spread");
}

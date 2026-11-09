import type { VigorGradeBand } from "./vigor-schema.js";
import type { Lesson } from "../../types.js";

export function vigorChoicePosition(segment: string, task: string): number {
  let h = 2166136261;
  for (const c of `${segment}:${task}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h % 3;
}
export function vigorCopy(text: string, band: VigorGradeBand): string {
  return band === "prek2" ? text.replace(/Compare/g, "Look at").replace(/Determine/g, "Find") : text;
}
export const normalizeVigorAnswerToken = (s: string): string => s.normalize("NFKC").trim().toLowerCase().replace(/[.!?]+$/, "");
export function vigorScoredAnswerTokens(lesson: Lesson): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown, answer = false) => {
    if ((typeof v === "string" || typeof v === "number") && answer) out.add(normalizeVigorAnswerToken(String(v)));
    else if (Array.isArray(v)) v.forEach(x => walk(x, answer));
    else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => walk(x, answer || /^(answer|correct|solution|target|expected)$/i.test(k)));
  };
  for (const step of lesson.steps) {
    if (step.stage === "learn" || step.kind === "teach" || /reteach/i.test(step.id)) continue;
    for (const choice of step.choices ?? []) if (choice.correct) out.add(normalizeVigorAnswerToken(choice.t));
    walk(step.scene?.answer);
  }
  return out;
}

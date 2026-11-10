import type { Lesson } from "../../types.js";

export function cadenceChoicePosition(segment: string, task: string): number {
  let h = 2166136261;
  for (const c of `${segment}:${task}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h % 3;
}
export const normalizeCadenceAnswerToken = (s: string): string => s.normalize("NFKC").trim().toLowerCase().replace(/[.!?]+$/, "").replace(/^(\d+(?:\.\d+)?) (second|beat)s?$/, "$1 $2s");
export const cadenceQuantity = (value: number, unit: string): string => `${value} ${unit}${value === 1 ? "" : "s"}`;
export function cadenceScoredAnswerTokens(lesson: Lesson): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown, answer = false) => {
    if ((typeof v === "string" || typeof v === "number") && answer) out.add(normalizeCadenceAnswerToken(String(v)));
    else if (Array.isArray(v)) v.forEach(x => walk(x, answer));
    else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => walk(x, answer || /^(answer|correct|solution|target|expected)$/i.test(k)));
  };
  for (const step of lesson.steps) {
    if (step.stage === "learn" || step.kind === "teach" || /reteach/i.test(step.id)) continue;
    for (const choice of step.choices ?? []) if (choice.correct) out.add(normalizeCadenceAnswerToken(choice.t));
    walk(step.scene?.answer, true);
  }
  return out;
}

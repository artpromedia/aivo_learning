import type { Lesson } from "../../types.js";

export const normalizeCompassAnswerToken = (s: string): string => s.normalize("NFKC").trim().toLowerCase().replace(/[.!?]+$/, "");
export function compassScoredAnswerTokens(lesson: Lesson): Set<string> {
  const out = new Set<string>();
  const collect = (value: unknown): void => {
    if (typeof value === "string" || typeof value === "number") {
      const token = normalizeCompassAnswerToken(String(value)); if (token) out.add(token);
    } else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  const walk = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(walk); return; }
    for (const [key, item] of Object.entries(value)) {
      if (/^(answer|correctAnswer|expected|solution|target)$/i.test(key)) collect(item);
      else if (key !== "teaching" && key !== "teachingModel") walk(item);
    }
  };
  for (const step of lesson.steps) {
    if (step.stage === "learn" || step.kind === "teach" || /reteach/i.test(step.id)) continue;
    for (const choice of step.choices ?? []) if (choice.correct) collect(choice.t);
    // An ordering task's `answer` is a list of POSITIONS into its items
    // ([1, 0, 3, 2]). The scored answer is the items in that order, not the
    // digits 0-3: collecting the positions refused every Compass model that
    // showed a small number (compass.study-plan-builder.v1 at 8907560b).
    if ((step.kind === "order" || step.kind === "pads") && step.items?.length && step.answer) {
      for (const position of step.answer) collect(step.items[position]?.t);
      const { answer: _positions, ...rest } = step;
      walk(rest);
      continue;
    }
    walk(step);
  }
  return out;
}
export function compassLearnerCopy(value: unknown): string[] {
  const out: string[] = [];
  const walk = (item: unknown): void => {
    if (typeof item === "string" || typeof item === "number") out.push(String(item));
    else if (Array.isArray(item)) item.forEach(walk);
    else if (item && typeof item === "object") for (const [key, child] of Object.entries(item)) {
      if (!["id", "kind", "family", "focus", "ask", "type", "variant", "correct", "targetId", "targetStepId", "after", "done", "needs", "proposedOrder", "met", "examined", "safestId", "reason"].includes(key)) walk(child);
    }
  };
  walk(value);
  return out;
}
export function compassCopyContainsAnswer(copy: readonly string[], answers: ReadonlySet<string>): boolean {
  return copy.some(text => {
    const normalized = normalizeCompassAnswerToken(text);
    return [...answers].some(answer => {
      const token = normalizeCompassAnswerToken(answer);
      if (!token) return false;
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "u").test(normalized);
    });
  });
}

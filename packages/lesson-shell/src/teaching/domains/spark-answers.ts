import type { Lesson } from "../../types.js";

export function normalizeSparkAnswerToken(value: string | number): string {
  return String(value).normalize("NFKC").replace(/[−–]/g, "-").trim().toLowerCase().replace(/,/g, "").replace(/\s+/g, "").replace(/[.!?;:]+$/g, "");
}

export function sparkScoredAnswerTokens(lesson: Lesson): ReadonlySet<string> {
  const tokens = new Set<string>();
  const add = (value: unknown): void => {
    if (typeof value !== "string" && typeof value !== "number") return;
    const normalized = normalizeSparkAnswerToken(value);
    if (normalized) tokens.add(normalized);
    if (typeof value === "string") for (const match of value.matchAll(/[-−]?\d+(?:\.\d+)?(?:\/\d+)?/g)) tokens.add(normalizeSparkAnswerToken(match[0]));
  };
  const collect = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
    else add(value);
  };
  const named = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(named);
    else if (value && typeof value === "object") for (const [key, child] of Object.entries(value)) {
      if (/^(target|expected|correct)$/i.test(key)) collect(child);
      else named(child);
    }
  };
  for (const step of lesson.steps) {
    if (step.stage === "learn" || step.kind === "teach" || /reteach/i.test(step.id) || !["mcq", "guided", "order", "speak", "exit", "manipulate"].includes(step.kind)) continue;
    for (const choice of step.choices ?? []) if (choice.correct) add(choice.t);
    if (step.scene?.answer) named(step.scene.answer);
  }
  return tokens;
}

import type { Lesson } from "../../types.js";

export function cadenceChoicePosition(segment: string, task: string): number {
  let h = 2166136261;
  for (const c of `${segment}:${task}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h % 3;
}
export const normalizeCadenceAnswerToken = (s: string): string => s.normalize("NFKC").trim().toLowerCase().replace(/[.!?]+$/, "").replace(/^(\d+(?:\.\d+)?) (second|beat)s?$/, "$1 $2s");
export const cadenceQuantity = (value: number, unit: string): string => {
  const plural = `${unit}${unit.endsWith("box") ? "es" : "s"}`;
  if (Number.isInteger(value)) return `${value} ${value === 1 ? unit : plural}`;
  const whole = Math.floor(value), fraction = value - whole;
  for (const [part, name] of [[1 / 6, "sixth"], [5 / 6, "five sixths"], [1 / 12, "twelfth"], [0.5, "half"], [0.25, "quarter"], [0.75, "three quarters"], [1 / 3, "third"], [2 / 3, "two thirds"], [0.125, "eighth"], [0.375, "three eighths"], [0.0625, "sixteenth"], [0.1875, "three sixteenths"]] as const) {
    if (Math.abs(fraction - part) > 0.000001) continue;
    const piece = name.includes(" ") ? name : `${name === "eighth" ? "an" : "a"} ${name}`;
    return whole ? `${whole} and ${piece} ${plural}` : name === "half" ? `half a ${unit}` : `${piece} of a ${unit}`;
  }
  return `${value} ${plural}`;
};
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
    // A pad task's answer is the SEQUENCE of pads ({ kind: "echo", pattern:
    // [0, 1, 0, 1] }). Its `kind` names the scene type and its entries are
    // pad positions, so neither is an answer by itself: collecting "echo",
    // "0" and "1" refused every model with a small number in it. The
    // sequence is kept as one token; other scene answers are walked as before.
    const answer = step.scene?.answer as { kind?: unknown; pattern?: unknown } | undefined;
    if (answer && Array.isArray(answer.pattern) && answer.pattern.every((entry) => typeof entry === "number")) {
      out.add(normalizeCadenceAnswerToken(answer.pattern.join(" ")));
      const { kind: _sceneKind, pattern: _positions, ...rest } = answer as Record<string, unknown>;
      walk(rest, true);
    } else {
      walk(step.scene?.answer, true);
    }
  }
  return out;
}

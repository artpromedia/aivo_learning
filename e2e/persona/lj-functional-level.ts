/**
 * LJ WS1 Persona 1 (docs/redteam-learner-journeys-2026-11-28/README.md 6.6): an
 * enrolled grade-7 learner who works at grade 5 in math is taught the grade-7
 * objective presented at grade 5.
 *
 * The served contract fields below are the learning-svc lane's LJ WS1 step 0
 * (`targetObjective`, `bridgeSkills`, `deliveryLevel`, `placementStatus`,
 * `levelNotice`). They are read defensively from the prepare response, so a
 * build that does not serve them yet fails with a message naming the missing
 * field instead of a type error. The spec runs these checks only with
 * AIVO_LJ_ACCEPTANCE=1.
 */
import { expect, type Page, type Response } from "@playwright/test";
import { openToday, type LjPersonaOne, type MathLoadBand } from "./fixtures";

export const PLACEMENT_STATUSES = ["measured", "provisional", "pending_consent", "parent_approved"] as const;
export type PlacementStatus = (typeof PLACEMENT_STATUSES)[number];

/** The shape this spec expects learning-svc to serve with a lesson. */
export interface ServedLessonContract {
  targetObjective: { skillId: string; grade: string; title?: string };
  bridgeSkills: { skillId: string; grade: string }[];
  deliveryLevel: string;
  placementStatus: PlacementStatus | null;
  levelNotice: string | null;
  /** The served readability measurement, when the build exposes one. */
  measuredReadabilityFk: number | null;
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);

/** "7", "Grade 7", "grade_7", 7 -> "7"; "K" stays "K". */
export function gradeOf(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  if (/^k(indergarten)?$/i.test(s)) return "K";
  const m = s.match(/(\d{1,2})/);
  return m ? String(Number(m[1])) : null;
}

const PREPARE_PATHS = [
  "/api/bff/learning/api/learning/lesson-shell/prepare",
  "/api/bff/learning/api/learning/lesson-studio/prepare",
];

/** Open the lesson from Today and return the body of whichever prepare call served it. */
export async function openPreparedLesson(p: Page, lesson: string): Promise<Json> {
  const [prepared] = await Promise.all([
    p.waitForResponse((r: Response) => r.request().method() === "POST" && PREPARE_PATHS.includes(new URL(r.url()).pathname)),
    openToday(p, lesson),
  ]);
  expect(prepared.ok(), `Preparing "${lesson}" returned HTTP ${prepared.status()}`).toBe(true);
  return (await prepared.json()) as Json;
}

/**
 * The contract from a prepare body. Looked up, in order, under `lessonContract`,
 * `contract`, the top level, then the served envelope (`objective`, `bridgeSkills`,
 * `deliveryLevel`). Missing fields stay null so the assertions can name them.
 */
export function readServedContract(body: Json): Partial<ServedLessonContract> {
  const envelope = obj(body.envelope);
  const sources = [obj(body.lessonContract), obj(body.contract), body, envelope].filter((s): s is Json => s !== null);
  const pick = (key: string) => sources.map((s) => s[key]).find((v) => v !== undefined && v !== null);

  const objective = obj(pick("targetObjective")) ?? obj(envelope?.objective);
  const targetObjective = objective
    ? {
        skillId: str(objective.skillId ?? objective.skillCode ?? objective.id) ?? "",
        grade: gradeOf(objective.grade ?? objective.gradeBand ?? objective.targetGrade) ?? "",
        title: str(objective.title) ?? undefined,
      }
    : undefined;
  const bridges = pick("bridgeSkills");
  const bridgeSkills = Array.isArray(bridges)
    ? bridges.map((b) => obj(b)).filter((b): b is Json => b !== null)
        .map((b) => ({ skillId: str(b.skillId ?? b.skillCode) ?? "", grade: gradeOf(b.grade ?? b.gradeBand) ?? "" }))
    : undefined;
  const status = str(pick("placementStatus"));
  const readability = obj(pick("readability"));
  const measured = Number(readability?.measuredGrade ?? readability?.fleschKincaid ?? NaN);
  return {
    targetObjective,
    bridgeSkills,
    deliveryLevel: gradeOf(pick("deliveryLevel")) ?? undefined,
    placementStatus: (PLACEMENT_STATUSES as readonly string[]).includes(status ?? "") ? (status as PlacementStatus) : null,
    levelNotice: str(pick("levelNotice")),
    measuredReadabilityFk: Number.isFinite(measured) ? measured : null,
  };
}

const TEXT_KEYS = new Set([
  "prompt", "text", "question", "stem", "instructions", "body", "explanation", "hint", "hints",
  "title", "label", "content", "choices", "options", "example", "workedExample", "narration", "caption",
]);

/** The learner-facing prose of the served lesson steps (ids, keys and URLs left out). */
export function lessonStepText(body: Json): string {
  const lesson = obj(body.lesson) ?? obj(obj(body.state)?.lesson);
  const steps = (obj(body.envelope)?.steps ?? lesson?.steps ?? body.steps) as unknown;
  const out: string[] = [];
  const walk = (v: unknown, keep: boolean) => {
    if (typeof v === "string") {
      if (keep && !/^(https?:|\/api\/|[a-z0-9_-]+:[a-z0-9_-]+$)/i.test(v)) out.push(v);
    } else if (Array.isArray(v)) {
      v.forEach((x) => walk(x, keep));
    } else if (obj(v)) {
      for (const [k, x] of Object.entries(v as Json)) walk(x, TEXT_KEYS.has(k) || (keep && !/id$|key$|code$/i.test(k)));
    }
  };
  walk(steps, false);
  return out.join("\n");
}

function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

/**
 * Flesch-Kincaid grade of English text. A test-side measurement, independent of
 * the server's gate: numbers and symbols are not words, and each line counts as
 * at least one sentence (step prompts often have no final period).
 */
export function fleschKincaidGrade(text: string): number {
  const sentences = text.split(/[.!?]+|\n+/).map((s) => s.trim()).filter((s) => /[a-z]/i.test(s));
  const words = text.split(/\s+/).map((w) => w.replace(/[^A-Za-z'-]/g, "")).filter((w) => /[a-z]/i.test(w));
  if (words.length === 0 || sentences.length === 0) return 0;
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  return 0.39 * (words.length / sentences.length) + 11.8 * (syl / words.length) - 15.59;
}

/** Every number in the text that breaks the band, with the rule it breaks. Empty means within band. */
export function mathLoadViolations(text: string, band: MathLoadBand): string[] {
  const out: string[] = [];
  const rest = text.replace(/(\d+)\s*\/\s*(\d+)/g, (m, _n: string, d: string) => {
    if (band.allowedDenominators && !band.allowedDenominators.includes(Number(d))) out.push(`${m}: denominator ${d} not allowed`);
    return " ";
  });
  for (const m of rest.matchAll(/\d[\d,]*(?:\.(\d+))?/g)) {
    const value = Number(m[0].replace(/,/g, ""));
    const places = m[1]?.length ?? 0;
    if (band.maxDecimalPlaces !== undefined && places > band.maxDecimalPlaces) out.push(`${m[0]}: ${places} decimal places`);
    if (band.maxOperand !== undefined && value > band.maxOperand) out.push(`${m[0]}: above ${band.maxOperand}`);
  }
  return out;
}

/** README 6.6 Persona 1: the first math lesson teaches grade 7 at grade 5. Returns the contract read. */
export async function assertFirstMathLessonAtFunctionalLevel(p: Page, cfg: LjPersonaOne) {
  const expected = cfg.expected ?? { targetGrade: "7", deliveryLevel: "5", readabilityCeilingFk: 6.5 };
  const body = await openPreparedLesson(p, cfg.mathLesson);
  const contract = readServedContract(body);

  expect(contract.targetObjective, "the served contract must carry targetObjective (LJ WS1 step 0)").toBeDefined();
  expect(contract.targetObjective!.grade, "targetObjective.grade is the enrolled grade").toBe(expected.targetGrade);
  expect(contract.targetObjective!.skillId, "targetObjective.skillId names a grade-7 skill").not.toBe("");
  expect(contract.deliveryLevel, "deliveryLevel is the measured math level").toBe(expected.deliveryLevel);
  expect(contract.bridgeSkills, "the served contract must carry bridgeSkills (may be empty)").toBeDefined();
  for (const bridge of contract.bridgeSkills!) {
    expect(Number(bridge.grade), `bridge ${bridge.skillId} sits below the target grade`).toBeLessThan(Number(expected.targetGrade));
  }
  expect(contract.placementStatus, "after discovery and onboarding consent the level is measured or approved")
    .toMatch(/^(measured|parent_approved)$/);

  const text = lessonStepText(body);
  expect(text.length, "the prepare response must carry the lesson's step text").toBeGreaterThan(40);
  const measured = fleschKincaidGrade(text);
  expect(measured, `measured Flesch-Kincaid grade of the served steps: ${measured.toFixed(2)}`).toBeLessThanOrEqual(expected.readabilityCeilingFk);
  if (contract.measuredReadabilityFk !== null) {
    expect(contract.measuredReadabilityFk, "served readability measurement").toBeLessThanOrEqual(expected.readabilityCeilingFk);
  }
  expect(cfg.mathLoadBand.deliveryLevel, "the fixture band is the grade-5 band").toBe(expected.deliveryLevel);
  expect(mathLoadViolations(text, cfg.mathLoadBand), "numbers stay within the grade-5 math-load band").toEqual([]);
  return contract as ServedLessonContract;
}

/**
 * The parent's view of the same learner says what was served: the grade-7 goal,
 * presented at grade 5, the level notice when there is one, and never "on grade
 * level" for math (A-06, A-08). English or Spanish.
 */
export async function assertParentSummaryTruthful(p: Page, learnerId: string, contract: ServedLessonContract) {
  await p.goto(`/parent/learners/${encodeURIComponent(learnerId)}`);
  const main = p.locator("main");
  await expect(main).toContainText(new RegExp(`(?:grade|grado)\\s*${contract.targetObjective.grade}\\b`, "i"));
  await expect(main).toContainText(new RegExp(`(?:grade|grado)\\s*${contract.deliveryLevel}\\b`, "i"));
  if (contract.levelNotice) await expect(main).toContainText(contract.levelNotice);
  // List items only: a wider block can hold the ELA line, which is on grade.
  const mathBlocks = main.locator("li").filter({ hasText: /\bmath|matemáticas/i });
  for (const block of await mathBlocks.all()) {
    await expect(block).not.toContainText(/on grade level|a nivel de grado/i);
  }
}

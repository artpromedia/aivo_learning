/**
 * CC-4 step 6 (E2E closure): per tutor and per grade (K to 12), where a
 * learner can reach a SCORABLE lesson, authored or generated, and which cells
 * only the hosted window covers.
 *
 * The matrix is computed from the real serving modules, not from a list kept
 * by hand:
 *
 *   - `decideLessonReadiness` (services/lesson-readiness.ts): the ONE decision
 *     the `/api/learning/lesson-shell/tutors` hub and `/prepare` share. It runs
 *     the same skill walk, grade guard (`allowedGradeRange`), authored binding
 *     and studio-practice rule the serve runs.
 *   - `getTemplatesForTutor`, `isScoredKind` (@aivo/lesson-shell): what the
 *     authored rotation holds and which step kinds the scoring ladder grades.
 *   - the production values files, for the configured lesson mode and the
 *     hosted-window end date.
 *
 * "Scorable" (the definition the report uses): the lesson /prepare would serve
 * a fresh, on-grade learner (enrolled grade = delivery level, no mastery,
 * baseline complete, consent ready, entitled) contains at least one step whose
 * kind the scoring ladder grades (`isScoredKind`) and that has no
 * `unscoredReason`, and its template writes graph-skill evidence
 * (`evidenceRole` is not `practice_only`, not a studio practice lesson).
 *
 * Cell states:
 *   authored_aligned    an authored scored lesson in the learner's grade range
 *                       teaches the walk's target
 *   authored_bridge     no authored lesson teaches the target, but one teaches
 *                       an in-lesson bridge (a prerequisite, usually below the
 *                       grade); objective-first selection is not grade-gated,
 *                       so /prepare serves it, scored
 *   authored_unaligned  an authored scored lesson is in the grade range but
 *                       teaches another skill (readiness `practice_only`,
 *                       `objective_unaligned`); scored, writes evidence for
 *                       ITS skill, not the walk's target
 *   generated_hosted    no authored scored lesson; only a generated lesson can
 *                       be scored, and in production generation runs only
 *                       through the Anthropic test bridge (llm_test_bridge),
 *                       which ends with the hosted window
 *   practice_only       no authored scored lesson and, without generation,
 *                       only an unscored studio practice lesson is served
 *   none                nothing to serve at this grade without generation
 *
 * Usage (from services/learning-svc):
 *   pnpm exec tsx scripts/scorable-lesson-coverage.ts            # print markdown table
 *   pnpm exec tsx scripts/scorable-lesson-coverage.ts --csv      # print CSV
 *   pnpm exec tsx scripts/scorable-lesson-coverage.ts --write    # write the CSV under docs/e2e-closure
 *   pnpm exec tsx scripts/scorable-lesson-coverage.ts --check    # exit 1 when the committed CSV is stale
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { TutorKey } from "@aivo/billing-entitlements";
import { allowedGradeRange, getTemplatesForTutor, isScoredKind, listTutorShells, type LessonTemplate } from "@aivo/lesson-shell";
import { decideLessonReadiness, type LessonReadinessInput } from "../src/services/lesson-readiness.js";
import type { LessonScriptMode } from "../src/services/lesson-script-mode.js";

export const GRADES = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;
export type Grade = (typeof GRADES)[number];

export const CELL_STATES = [
  "authored_aligned",
  "authored_bridge",
  "authored_unaligned",
  "generated_hosted",
  "practice_only",
  "none",
] as const;
export type CellState = (typeof CELL_STATES)[number];

export interface CoverageCell {
  tutor: TutorKey;
  subject: string;
  grade: Grade;
  state: CellState;
  /** The authored template /prepare would bind or band-pick, when one exists. */
  templateId: string | null;
  /** The lesson title the hub would publish (for a bridge cell, the bridge lesson's). */
  lessonTitle: string | null;
  /** Authored, scorable templates in the learner's allowed grade range (band group). */
  scorableInBand: number;
  /** Of those, how many are written for this exact grade (span includes it). */
  scorableAtGrade: number;
  /** Readiness under authored_only (no generation), as the hub would publish it. */
  authoredOnlyReadiness: string;
  /** Inventory under llm_test_bridge for a bridge tenant (generation on). */
  bridgeInventory: string;
}

export interface ServingConfig {
  /** AIVO_LESSON_SCRIPT_MODE in values-production-learning-svc.yaml. */
  productionLessonMode: string | null;
  /** AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL in values-production-ai-svc.yaml. */
  hostedWindowUntil: string | null;
  /** AIVO_FEATURE_STUDIO_PRACTICE_LESSONS in the production feature-flag base. */
  studioPracticeLessons: boolean;
  /** AIVO_FEATURE_SCORED_LESSONS in the production feature-flag base. */
  scoredLessons: boolean;
}

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const CSV_PATH = resolve(REPO_ROOT, "docs/e2e-closure/cc-4-scorable-lesson-coverage.csv");

function readValue(file: string, key: string): string | null {
  const text = readFileSync(resolve(REPO_ROOT, file), "utf8");
  const line = text.split("\n").find((l) => new RegExp(`^\\s*${key}:\\s*`).test(l));
  if (!line) return null;
  return line.replace(new RegExp(`^\\s*${key}:\\s*`), "").replace(/["']/g, "").trim();
}

/** The production configuration the matrix is read against. */
export function readProductionServingConfig(): ServingConfig {
  const flags = "infra/k8s/base/enterprise/feature-flags-configmap.yaml";
  return {
    productionLessonMode: readValue("infra/helm/aivo-service/values-production-learning-svc.yaml", "AIVO_LESSON_SCRIPT_MODE"),
    hostedWindowUntil: readValue("infra/helm/aivo-service/values-production-ai-svc.yaml", "AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL"),
    studioPracticeLessons: readValue(flags, "AIVO_FEATURE_STUDIO_PRACTICE_LESSONS") === "true",
    scoredLessons: readValue(flags, "AIVO_FEATURE_SCORED_LESSONS") === "true",
  };
}

/** True when the template is scorable under the definition above. */
export function isScorableTemplate(template: LessonTemplate): boolean {
  if (template.studioPractice) return false;
  if (template.evidenceRole === "practice_only") return false;
  return template.lesson.steps.some(
    (step) => isScoredKind(step.kind) && !(step as { unscoredReason?: string }).unscoredReason,
  );
}

function gradeIndex(label: string): number | null {
  const t = label.trim().toUpperCase();
  if (t === "K") return 0;
  const n = Number(t);
  return Number.isInteger(n) ? n : null;
}

function spanOf(t: LessonTemplate): { lo: number; hi: number } | null {
  const [loRaw, hiRaw] = String(t.gradeBand ?? "").split("-");
  const lo = gradeIndex(loRaw ?? "");
  const hi = gradeIndex(hiRaw ?? loRaw ?? "");
  return lo === null || hi === null ? null : { lo, hi };
}

/**
 * Authored, scorable templates the band pick may serve at `grade`: those whose
 * span meets the learner's allowed range (`allowedGradeRange`, the same band
 * group rule `/prepare` applies to an on-grade learner).
 */
function scorableTemplatesInRange(tutor: TutorKey, grade: Grade, teachingPrograms: boolean): LessonTemplate[] {
  const range = allowedGradeRange({ targetGrade: grade, deliveryLevel: grade }, "on_grade");
  return getTemplatesForTutor(tutor).filter((t) => {
    if (!teachingPrograms && t.teaching) return false;
    if (!isScorableTemplate(t)) return false;
    const span = spanOf(t);
    return span !== null && range !== null && span.lo <= range.hi && span.hi >= range.lo;
  });
}

/** True when the template's own span includes `grade` (not only its band group). */
function spansGrade(t: LessonTemplate, grade: Grade): boolean {
  const span = spanOf(t);
  const g = gradeIndex(grade)!;
  return span !== null && span.lo <= g && g <= span.hi;
}

function readinessInput(tutor: TutorKey, subject: string, grade: Grade, scriptMode: LessonScriptMode, studioPractice: boolean): LessonReadinessInput {
  return {
    tutorSlug: tutor,
    subject,
    learner: { gradeLevel: grade, curriculumAlignment: { grade_band: grade, delivery_level: grade } },
    masteredSkillIds: new Set<string>(),
    hasEvidence: false,
    evidenceFingerprint: null,
    scriptMode,
    studioPracticeLessons: studioPractice,
    servingDecision: null,
    entitlement: "entitled",
    baselineCompleted: true,
    consentReady: true,
    certifiedAvailable: null,
    preparation: null,
    now: new Date("2026-11-29T00:00:00Z"),
  };
}

/**
 * The matrix. `teachingPrograms` mirrors AIVO_FEATURE_TEACHING_PROGRAMS
 * (false in the production base): compiled teaching programs are not in the
 * rotation then, so they are not counted.
 */
export function computeScorableLessonCoverage(config: Pick<ServingConfig, "studioPracticeLessons"> & { teachingPrograms?: boolean }): CoverageCell[] {
  const teachingPrograms = config.teachingPrograms === true;
  const cells: CoverageCell[] = [];
  for (const shell of listTutorShells()) {
    const tutor = shell.slug as TutorKey;
    for (const grade of GRADES) {
      const authored = decideLessonReadiness(readinessInput(tutor, shell.subject, grade, "authored_only", config.studioPracticeLessons));
      const bridge = decideLessonReadiness(readinessInput(tutor, shell.subject, grade, "llm_test_bridge", config.studioPracticeLessons));
      const inRange = scorableTemplatesInRange(tutor, grade, teachingPrograms);
      const bound = authored.boundTemplate;
      let state: CellState;
      let templateId: string | null = null;
      const v2 = authored.readinessV2;
      if (v2.state === "ready" && v2.inventory === "authored" && bound && isScorableTemplate(bound)) {
        state = "authored_aligned";
        templateId = bound.id;
      } else if (v2.state === "ready" && v2.inventory === "authored" && !bound) {
        state = "authored_bridge";
      } else if (v2.state === "practice_only" && authored.inBandCount > 0 && inRange.length > 0) {
        state = "authored_unaligned";
        templateId = (inRange.find((t) => spansGrade(t, grade)) ?? inRange[0]!).id;
      } else if (bridge.readinessV2.inventory === "generated_eligible") {
        state = "generated_hosted";
      } else if (v2.state === "practice_only") {
        state = "practice_only";
      } else {
        state = "none";
      }
      cells.push({
        tutor,
        subject: shell.subject,
        grade,
        state,
        templateId,
        lessonTitle: authored.nextLessonTitle,
        scorableInBand: inRange.length,
        scorableAtGrade: inRange.filter((t) => spansGrade(t, grade)).length,
        authoredOnlyReadiness: `${v2.state}${v2.reasons.length ? `:${v2.reasons.join("+")}` : ""}`,
        bridgeInventory: bridge.readinessV2.inventory,
      });
    }
  }
  return cells;
}

/**
 * What the same cell is after the hosted window, with no owned model serving
 * (activeTrafficBindings 0): a generated_hosted cell falls back to studio
 * practice when the tutor has one for the grade, else to nothing.
 */
export function afterHostedWindow(cell: CoverageCell): CellState {
  if (cell.state !== "generated_hosted") return cell.state;
  return cell.authoredOnlyReadiness.startsWith("practice_only") ? "practice_only" : "none";
}

export function renderCsv(cells: CoverageCell[]): string {
  const header = "tutor,subject,grade,state,state_after_hosted_window,template_id,lesson_title,scorable_in_band,scorable_at_grade,authored_only_readiness,bridge_inventory";
  const rows = cells.map((c) =>
    [c.tutor, `"${c.subject}"`, c.grade, c.state, afterHostedWindow(c), c.templateId ?? "", `"${(c.lessonTitle ?? "").replace(/"/g, "'")}"`, c.scorableInBand, c.scorableAtGrade, c.authoredOnlyReadiness, c.bridgeInventory].join(","),
  );
  return `${[header, ...rows].join("\n")}\n`;
}

const SHORT: Record<CellState, string> = {
  authored_aligned: "A",
  authored_bridge: "b",
  authored_unaligned: "a",
  generated_hosted: "H",
  practice_only: "p",
  none: "-",
};

export function renderMarkdownMatrix(cells: CoverageCell[]): string {
  const tutors = [...new Set(cells.map((c) => c.tutor))];
  const lines = [`| Tutor (subject) | ${GRADES.join(" | ")} |`, `| --- | ${GRADES.map(() => "---").join(" | ")} |`];
  for (const tutor of tutors) {
    const row = cells.filter((c) => c.tutor === tutor);
    lines.push(`| ${tutor} (${row[0]!.subject}) | ${row.map((c) => SHORT[c.state]).join(" | ")} |`);
  }
  return lines.join("\n");
}

function main(argv: string[]): void {
  const config = readProductionServingConfig();
  const cells = computeScorableLessonCoverage({ studioPracticeLessons: config.studioPracticeLessons });
  const csv = renderCsv(cells);
  if (argv.includes("--check")) {
    let current = "";
    try {
      current = readFileSync(CSV_PATH, "utf8");
    } catch {}
    if (current !== csv) {
      console.error("scorable lesson coverage CSV is stale: run `pnpm exec tsx scripts/scorable-lesson-coverage.ts --write` in services/learning-svc");
      process.exit(1);
    }
    console.log("scorable lesson coverage CSV is current");
    return;
  }
  if (argv.includes("--write")) {
    writeFileSync(CSV_PATH, csv);
    console.log(`wrote ${CSV_PATH}`);
    return;
  }
  if (argv.includes("--csv")) {
    process.stdout.write(csv);
    return;
  }
  console.log(JSON.stringify(config));
  console.log(renderMarkdownMatrix(cells));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}

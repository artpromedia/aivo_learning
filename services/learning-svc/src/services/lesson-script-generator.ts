/**
 * Generated leveled lesson scripts (Phase 2, G1) — the heart of the promise.
 *
 * The authored shell inventory is one on-grade script per tutor, so a
 * 4th-grader reading at grade 2 got the same words as everyone else. This
 * service fills the cells the authored inventory cannot: for a
 * (tutor, skill, gradeTarget, deliveryLevel) cell where the two grades
 * DIFFER, it asks ai-svc for a complete shell script — grade-target
 * objectives, delivery-level language — and the result must survive three
 * independent gates before a learner ever sees it:
 *
 *   1. ai-svc's quality gates (safety, PII, real Flesch-Kincaid readability
 *      against the delivery level, with one corrective regeneration);
 *   2. strict schema validation against @aivo/lesson-shell `lessonSchema`
 *      (welcome-first, reflect stage, scored steps — anything malformed is
 *      discarded, never patched);
 *   3. the cache row's `status` — operators/reviewers retire a script with
 *      a DB update, no deploy.
 *
 * Every failure path returns null and the caller serves the static authored
 * template exactly as before — generation can only ever ADD leveling, never
 * take a working lesson away. Scripts are cached per cell, so the LLM cost
 * is paid once per (tutor, skill, gradeTarget, deliveryLevel), not per
 * session.
 */
import { and, desc, eq } from "drizzle-orm";
import { generatedLessonScripts } from "@aivo/db";
import { lessonSchema, type LessonTemplate } from "@aivo/lesson-shell";
import { canonicalSubjectKey } from "@aivo/scoring";
import { generateLessonContent } from "./content-generator.js";

export function generatedLessonsEnabled(): boolean {
  const v = String(process.env.AIVO_FEATURE_GENERATED_LESSONS ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on" || v === "enabled";
}

export interface LeveledCell {
  tutorSlug: string;
  subject: string;
  skillCode: string;
  /** Topic anchor for generation (the authored template's title works well). */
  topic: string;
  gradeTarget: string;
  deliveryLevel: string;
  functioningLevel: string;
  difficultyBand: LessonTemplate["difficultyBand"];
  brainContext: Record<string, unknown>;
  currentMastery?: number;
  masteryTrend?: string;
}

export interface GeneratedScriptRow {
  template: unknown;
}

/** Injectable persistence + generation, so the orchestration is unit-testable. */
export interface ScriptStore {
  loadActive(cell: LeveledCell): Promise<GeneratedScriptRow | null>;
  save(cell: LeveledCell, row: {
    subjectKey: string;
    template: LessonTemplate;
    model: string;
    qualityLog: Record<string, unknown>;
  }): Promise<void>;
}

type Generate = typeof generateLessonContent;

interface LogLike {
  warn(obj: unknown, msg: string): void;
  info?(obj: unknown, msg: string): void;
}

/** Strip markdown fences some models wrap around JSON. */
function extractJson(content: string): string {
  const trimmed = content.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return fenced ? fenced[1]! : trimmed;
}

function templateId(cell: LeveledCell): string {
  const slug = cell.skillCode.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `gen-${cell.tutorSlug}-${slug}-g${cell.gradeTarget}-d${cell.deliveryLevel}`;
}

/** Validate an untrusted template payload into a shell-safe LessonTemplate. */
export function validateGeneratedTemplate(
  raw: unknown,
  cell: LeveledCell,
): LessonTemplate | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;
  const lessonRaw = (candidate.lesson ?? candidate) as Record<string, unknown>;
  const parsed = lessonSchema.safeParse({ ...lessonRaw, skillCode: cell.skillCode });
  if (!parsed.success) return null;
  return {
    id: templateId(cell),
    tutorSlug: cell.tutorSlug as LessonTemplate["tutorSlug"],
    version: 1,
    skillCode: cell.skillCode,
    difficultyBand: cell.difficultyBand,
    lesson: parsed.data,
  };
}

/**
 * Resolve the leveled template for a cell: cache → generate → validate →
 * persist. Null on ANY failure (flag off, same-grade cell, gate failure,
 * invalid JSON) — the caller falls back to the authored static template.
 */
export async function resolveLeveledTemplate(
  store: ScriptStore,
  cell: LeveledCell,
  log: LogLike,
  generate: Generate = generateLessonContent,
): Promise<LessonTemplate | null> {
  if (!generatedLessonsEnabled()) return null;
  // Cell policy (which cells warrant generation — differing grades, or an
  // exhausted authored skill on the prerequisite walk) lives in the prepare
  // route; this module generates whatever cell it is asked for.

  try {
    const cached = await store.loadActive(cell);
    if (cached) {
      const template = validateGeneratedTemplate(cached.template, cell);
      if (template) return template;
      log.warn(
        { event: "lesson_gen.cached_invalid", cell: templateId(cell) },
        "cached generated script failed schema validation; serving static template",
      );
      return null;
    }

    const result = await generate({
      subject: cell.subject,
      topic: `${cell.topic} (skill ${cell.skillCode})`,
      gradeTarget: cell.gradeTarget,
      deliveryLevel: cell.deliveryLevel,
      functioningLevel: cell.functioningLevel,
      brainContext: cell.brainContext,
      contentType: "LESSON_SHELL",
      ...(cell.currentMastery !== undefined ? { currentMastery: cell.currentMastery } : {}),
      ...(cell.masteryTrend !== undefined ? { masteryTrend: cell.masteryTrend } : {}),
    });

    if (!result.qualityGatePassed) {
      log.warn(
        { event: "lesson_gen.quality_gate_failed", cell: templateId(cell), score: result.qualityScore },
        "generated script failed the quality gate; serving static template",
      );
      return null;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(extractJson(result.content));
    } catch {
      log.warn(
        { event: "lesson_gen.invalid_json", cell: templateId(cell) },
        "generated script was not valid JSON; serving static template",
      );
      return null;
    }

    const template = validateGeneratedTemplate(payload, cell);
    if (!template) {
      log.warn(
        { event: "lesson_gen.schema_invalid", cell: templateId(cell) },
        "generated script failed lessonSchema validation; serving static template",
      );
      return null;
    }

    await store.save(cell, {
      subjectKey: canonicalSubjectKey(cell.subject) ?? cell.subject,
      template,
      model: result.model,
      qualityLog: result.qualityGateLog,
    });
    log.info?.(
      { event: "lesson_gen.generated", cell: templateId(cell), model: result.model },
      "generated + cached a leveled lesson script",
    );
    return template;
  } catch (err) {
    log.warn(
      { event: "lesson_gen.failed", cell: templateId(cell), err: String(err) },
      "leveled-script generation failed; serving static template",
    );
    return null;
  }
}

/** Real Drizzle-backed store. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function dbScriptStore(db: any): ScriptStore {
  return {
    async loadActive(cell) {
      const [row] = await db
        .select({ template: generatedLessonScripts.template })
        .from(generatedLessonScripts)
        .where(
          and(
            eq(generatedLessonScripts.tutorSlug, cell.tutorSlug),
            eq(generatedLessonScripts.skillCode, cell.skillCode),
            eq(generatedLessonScripts.gradeTarget, cell.gradeTarget),
            eq(generatedLessonScripts.deliveryLevel, cell.deliveryLevel),
            eq(generatedLessonScripts.status, "active"),
          ),
        )
        .orderBy(desc(generatedLessonScripts.createdAt))
        .limit(1);
      return row ?? null;
    },
    async save(cell, row) {
      await db.insert(generatedLessonScripts).values({
        tutorSlug: cell.tutorSlug,
        subjectKey: row.subjectKey,
        skillCode: cell.skillCode,
        gradeTarget: cell.gradeTarget,
        deliveryLevel: cell.deliveryLevel,
        template: row.template,
        model: row.model,
        qualityLog: row.qualityLog,
        status: "active",
      });
    },
  };
}

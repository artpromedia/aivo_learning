/**
 * Generated leveled lesson scripts (Phase 2, G1 → ADR 0014 Decision 6) —
 * the heart of the promise.
 *
 * The deterministic planner picks curriculum target, skill, grade target,
 * delivery level and access plan; this service asks ai-svc for a complete
 * shell script inside that plan. A result must survive three independent
 * gates before a learner ever sees it:
 *
 *   1. ai-svc's quality gates (safety, PII, real Flesch-Kincaid readability
 *      against the delivery level, with one corrective regeneration);
 *   2. strict schema validation against @aivo/lesson-shell `lessonSchema`
 *      (welcome-first, reflect stage, scored steps — anything malformed is
 *      discarded, never patched);
 *   3. the cache row's `status`/`retired_at` — operators/reviewers retire a
 *      script with a DB update, no deploy.
 *
 * HONESTY CONTRACT (Decision 6): resolveLeveledTemplate never returns a
 * bare null. Every failure is a TYPED outcome with a machine reason; the
 * caller decides — per AIVO_LESSON_SCRIPT_MODE — whether that reason becomes
 * an authored_fallback serve (persisted + evented, never silent) or an
 * explicit 503 "preparing" state.
 *
 * Scripts are cached per CELL, keyed by
 * (tutorSlug, skillCode, gradeTarget, deliveryLevel, readingDemand,
 *  accessPlanClass, locale, promptVersion, modelPolicyVersion,
 *  status='active') — cross-learner by design; the key may NEVER contain
 * learner ids/PII. readingDemand (four-area Discovery P04) keeps a cell
 * written at a higher reading demand from being re-served to a learner with
 * a lower reading access at the same delivery band. Bumping
 * LESSON_PROMPT_VERSION or MODEL_POLICY_VERSION naturally invalidates cells.
 */
import { createHash } from "node:crypto";
import { contentInstructionKey } from "@aivo/aivo-intelligence-contracts";
import { and, desc, eq, isNull } from "drizzle-orm";
import { generatedLessonScripts } from "@aivo/db";
import { conformLessonToInstruction, lessonSchema, type LessonTemplate } from "@aivo/lesson-shell";
import { canonicalSubjectKey } from "@aivo/scoring";
import type { AccessPlan } from "@aivo/pedagogy";
import { generateLessonContent } from "./content-generator.js";
import {
  recordLessonGenerationFailure,
  recordLessonGenerationLatency,
} from "../lib/metrics.js";
import { lessonScriptMode } from "./lesson-script-mode.js";
import { INSTRUCTIONAL_CONTENT_LOCALES } from "./instructional-locale.js";
import { LESSON_PROMPT_VERSION, MODEL_POLICY_VERSION } from "./lesson-script-versions.js";
import {
  extractCitedSourceChunks,
  extractModelDeclaredTarget,
  runGroundingGates,
  type PinnedSourceChunk,
} from "./grounding-gates.js";
import { buildGroundingReceipt, type GroundingReceipt } from "./grounding-receipt.js";
import { contentCacheIdentity, contentCacheKey, digest, generationInputs, validIndependentEvaluation } from "./lesson-content-identity.js";
import { verifyGroundingBundle, type CurriculumGroundingBundle } from "./curriculum-grounding-client.js";

export { LESSON_PROMPT_VERSION, MODEL_POLICY_VERSION };

/**
 * Back-compat view of the kill switch + mode: true iff the effective mode
 * allows generation at all. Prefer lessonScriptMode() at new call sites.
 */
export function generatedLessonsEnabled(): boolean {
  return lessonScriptMode() !== "authored_only";
}

/**
 * Access-plan CLASS for the cache key — a coarse presentation bucket, never
 * a learner identity. Derived purely from the resolved AccessPlan shape:
 *
 *   aac_first       — the learner responds through AAC or an equivalent
 *                     assisted mode; scripts must lead with symbol-friendly,
 *                     choice-first interactions.
 *   reduced_choices — heavily constrained choice sets / micro-stepped
 *                     pacing; scripts must keep ≤2 options per step.
 *   standard        — everything else.
 */
export type AccessPlanClass = "standard" | "reduced_choices" | "aac_first";

const AAC_FIRST_RESPONSE_MODES: ReadonlySet<string> = new Set([
  "aac",
  "partner_assisted",
  "eye_gaze",
  "switch",
]);

export function classifyAccessPlan(plan: Pick<AccessPlan, "responseMode" | "choiceCount" | "stepSize">): AccessPlanClass {
  if (AAC_FIRST_RESPONSE_MODES.has(plan.responseMode)) return "aac_first";
  if (plan.choiceCount <= 2 || plan.stepSize === "micro") return "reduced_choices";
  return "standard";
}

export interface LeveledCell {
  groundingBundle?: CurriculumGroundingBundle;
  instructionContract?: import("@aivo/aivo-intelligence-contracts").LessonInstructionContract;
  tutorSlug: string;
  subject: string;
  skillCode: string;
  /** Topic anchor for generation (the authored template's title works well). */
  topic: string;
  gradeTarget: string;
  deliveryLevel: string;
  functioningLevel: string;
  difficultyBand: LessonTemplate["difficultyBand"];
  /** BCP-47-ish language tag of the script text (generation is en-only today). */
  locale: string;
  /** Access-plan CLASS (classifyAccessPlan) — never a learner id. */
  accessPlanClass: AccessPlanClass;
  /** Published curriculum version the objectives are grounded in, when any. */
  curriculumVersionRef?: string | null;
  /**
   * Curriculum-svc's own version+digest pin (Workstream 8, point 4) — see
   * curriculum-version-client.ts. Distinct from `curriculumVersionRef`
   * above (a standard-code-derived stopgap set by the caller today):
   * this, when present, is the REAL curriculum-svc snapshot binding the
   * GroundingReceipt cites as `curriculumVersionId`/`curriculumSource`.
   */
  curriculumVersionId?: string | null;
  /**
   * Curriculum source chunks the request pinned for this generation, with
   * their content digests — the source-integrity gate verifies every
   * citation the served artifact makes against exactly this list. Empty
   * (the default) when no chunk-level curriculum retrieval was bound to
   * this request, which is honestly the case for every caller today (see
   * grounding-gates.ts `runSourceIntegrityGate`).
   */
  pinnedSources?: PinnedSourceChunk[];
  /**
   * The access plan's reading-demand band for this cell, when known — the
   * readability gate's comparison target. Optional and additive: omitting
   * it makes the gate honestly report "not-run" rather than guessing.
   */
  readingDemand?: string | null;
  brainContext: Record<string, unknown>;
  currentMastery?: number;
  masteryTrend?: string;
}

export interface GeneratedScriptRow {
  cacheKey?: string | null;
  cacheIdentity?: unknown;
  id: string;
  template: unknown;
  model: string | null;
  qualityLog: Record<string, unknown> | null;
  safetyGateResult: Record<string, unknown> | null;
  contentHash: string | null;
  createdAt: Date | null;
}

/** Injectable persistence + generation, so the orchestration is unit-testable. */
export interface ScriptStore {
  loadActive(cell: LeveledCell): Promise<GeneratedScriptRow | null>;
  save(cell: LeveledCell, row: {
    subjectKey: string;
    template: LessonTemplate;
    model: string;
    qualityLog: Record<string, unknown>;
    safetyGateResult: Record<string, unknown> | null;
    contentHash: string;
  }): Promise<{ id: string }>;
}

type Generate = typeof generateLessonContent;

interface LogLike {
  warn(obj: unknown, msg: string): void;
  info?(obj: unknown, msg: string): void;
}

/** Typed failure reasons — persisted as fallbackReason, evented, never silent. */
export type LessonGenerationFailureReason =
  | "flag_off"
  | "quality_gate_failed"
  | "invalid_json"
  | "schema_invalid"
  | "ai_unreachable"
  | "cached_invalid"
  /**
   * Workstream 8 — a deterministic grounding gate (exact-target,
   * answer-key structure/arithmetic, or source-integrity) reported "fail".
   * Applies equally to a freshly generated artifact (never cached, never
   * served) and to a previously cached row a re-run of the (pure,
   * deterministic) gates now catches — mirroring the existing
   * `cached_invalid` precedent for schema failures on cached rows.
   */
  | "grounding_gate_failed";

export type ResolveLeveledOutcome =
  | {
      outcome: "generated";
      template: LessonTemplate;
      /** generated_lesson_scripts row id backing this serve. */
      scriptId: string;
      model: string | null;
      promptVersion: string;
      modelPolicyVersion: string;
      /** sha256:<hex> over the served template. */
      contentHash: string;
      cacheHit: boolean;
      qualityGateResult: Record<string, unknown> | null;
      safetyGateResult: Record<string, unknown> | null;
      generatedAt: Date;
      /** Original generation proof. Cache hits verify and return it unchanged. */
      groundingReceipt: GroundingReceipt;
    }
  | {
      outcome: "failed";
      reason: LessonGenerationFailureReason;
      detail?: string;
    };

/** Strip markdown fences some models wrap around JSON. */
function extractJson(content: string): string {
  const trimmed = content.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return fenced ? fenced[1]! : trimmed;
}

/**
 * The locale a generated script may be STORED under: the requested one when
 * the pipeline can author it, English otherwise. One registry
 * ({@link INSTRUCTIONAL_CONTENT_LOCALES}) decides, so the serve decision and
 * the cache key can never disagree about which languages exist.
 */
export function generatedScriptLocaleFor(requested: string | null | undefined): string {
  const normalized = String(requested ?? "").trim().toLowerCase();
  return (INSTRUCTIONAL_CONTENT_LOCALES as readonly string[]).includes(normalized)
    ? normalized
    : "en";
}

function templateId(cell: LeveledCell): string {
  const slug = cell.skillCode.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `gen-${cell.tutorSlug}-${slug}-g${cell.gradeTarget}-d${cell.deliveryLevel}`;
}

/** Canonical sha256:<hex> over a template payload (stable key order). */
export function lessonContentHash(template: unknown): string {
  return `sha256:${createHash("sha256").update(canonicalJson(template)).digest("hex")}`;
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeysDeep(value));
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

/** Validate an untrusted template payload into a shell-safe LessonTemplate. */
export function validateGeneratedTemplate(
  raw: unknown,
  cell: LeveledCell,
): LessonTemplate | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;
  if (cell.instructionContract && (candidate.instructionKey !== contentInstructionKey(cell.instructionContract) || candidate.skillCode !== cell.instructionContract.target.skillId)) return null;
  const lessonRaw = (candidate.lesson ?? candidate) as Record<string, unknown>;
  if (cell.instructionContract && (candidate.standardCode !== cell.instructionContract.target.standardCode ||
    (lessonRaw.standardCode !== undefined && lessonRaw.standardCode !== cell.instructionContract.target.standardCode))) return null;
  if (lessonRaw.skillCode !== cell.skillCode) return null;
  const parsed = lessonSchema.safeParse(lessonRaw);
  if (!parsed.success) return null;
  const template: LessonTemplate = {
    ...(typeof candidate.standardCode === "string" ? { standardCode: candidate.standardCode } : {}),
    ...(typeof candidate.instructionKey === "string" ? { instructionKey: candidate.instructionKey } : {}),
    id: templateId(cell),
    tutorSlug: cell.tutorSlug as LessonTemplate["tutorSlug"],
    version: 1,
    skillCode: cell.skillCode,
    difficultyBand: cell.difficultyBand,
    lesson: parsed.data,
  };
  if (!cell.instructionContract) return template;
  const conformed = conformLessonToInstruction(template, cell.instructionContract);
  return conformed && digest(conformed) === digest(template) ? template : null;
}

function extractSafetyGateResult(qualityLog: Record<string, unknown>): Record<string, unknown> | null {
  const safety = qualityLog?.safety ?? qualityLog?.safety_gate ?? null;
  return safety && typeof safety === "object" && !Array.isArray(safety)
    ? (safety as Record<string, unknown>)
    : null;
}

/**
 * Workstream 8 — run the deterministic grounding gates over the SERVED
 * template. Cache verification recomputes checks against the ORIGINAL inputs;
 * only the persisted original receipt is returned, never a relabeled one.
 */
function computeGroundingReceipt(
  cell: LeveledCell,
  template: LessonTemplate,
  contentHash: string,
  model: string | null,
  extras: {
    declaredByModel?: { skillCode?: unknown; standardCode?: unknown } | null;
    citedSourceChunkIds?: ReturnType<typeof extractCitedSourceChunks>;
  } = {},
): GroundingReceipt {
  const pinnedSources = cell.pinnedSources ?? [];
  const { verdicts, hardFailure } = runGroundingGates({
    lesson: template.lesson,
    target: { skillCode: cell.skillCode, standardCode: cell.instructionContract?.target.standardCode },
    servedSkillCode: template.skillCode,
    declaredByModel: extras.declaredByModel ?? null,
    requestedReadingDemand: cell.readingDemand ?? null,
    pinnedSources,
    citedSourceChunkIds: extras.citedSourceChunkIds ?? [],
  });
  return buildGroundingReceipt({
    curriculumSource: cell.groundingBundle?.sourceId ?? cell.curriculumVersionId ?? null,
    curriculumVersionId: cell.instructionContract?.scope.curriculum.versionId ?? cell.curriculumVersionId ?? null,
    unitId: cell.instructionContract?.scope.curriculum.unitId,
    objectiveId: cell.instructionContract?.scope.curriculum.objectiveId,
    standardRefs: cell.instructionContract?.scope.curriculum.standardCodes,
    skillRefs: [cell.skillCode],
    sourceChunkIds: pinnedSources.map((s) => s.sourceId),
    sourceDigests: Object.fromEntries(pinnedSources.map((s) => [s.sourceId, s.contentHash])),
    servedArtifactHash: contentHash,
    gradeTarget: cell.gradeTarget,
    readingDemand: cell.readingDemand ?? null,
    modelVersion: cell.instructionContract ? process.env.AIVO_LESSON_MODEL_DIGEST ?? null : model,
    promptVersion: LESSON_PROMPT_VERSION,
    policyVersion: MODEL_POLICY_VERSION,
    validatorVerdicts: verdicts,
    origin: "generated",
    hardFailure: hardFailure || (!!cell.instructionContract && verdicts.some(v =>
      ["source-integrity", "exact-target", "answer-key-structure"].includes(v.validatorKey) && v.verdict !== "pass")),
  });
}

function summarizeHardFailures(receipt: GroundingReceipt): string {
  return receipt.validatorVerdicts
    .filter((v) => v.verdict === "fail")
    .map((v) => `${v.validatorKey}: ${v.note}`)
    .join("; ");
}

export function receiptMatchesOriginal(original: GroundingReceipt, checked: GroundingReceipt): boolean {
  if (original.hardFailure || checked.hardFailure || !Number.isFinite(Date.parse(original.generatedAt))) return false;
  const { generatedAt: _originalTime, ...a } = original;
  const { generatedAt: _checkTime, ...b } = checked;
  return digest(a) === digest(b);
}

/**
 * Resolve the leveled template for a cell: cache → generate → validate →
 * persist. Every failure path is a typed outcome; the CALLER (the prepare
 * route, per AIVO_LESSON_SCRIPT_MODE) decides whether that becomes an
 * authored_fallback serve or an explicit 503 — never a silent substitution.
 */
export async function resolveLeveledTemplate(
  store: ScriptStore,
  requestedCell: LeveledCell,
  log: LogLike,
  generate: Generate = generateLessonContent,
): Promise<ResolveLeveledOutcome> {
  // The cache key's `locale` is a claim about the language of the stored
  // words, and generation authors English only. Clamping here means the claim
  // is true no matter what a caller passes: a cell asking for a locale the
  // pipeline cannot write is served (and cached) as the English cell it
  // actually is, rather than seeding a Spanish-labelled row full of English.
  // Callers state the real language to the learner through the prepare
  // response's `languageState`.
  const servedLocale = generatedScriptLocaleFor(requestedCell.locale);
  if (servedLocale !== requestedCell.locale) {
    log.info?.(
      { event: "lesson_gen.locale_clamped", requested: requestedCell.locale, served: servedLocale },
      "generation cannot author the requested locale; using the English cell",
    );
  }
  const cell: LeveledCell = { ...requestedCell, locale: servedLocale };
  if (cell.instructionContract && (!cell.groundingBundle || !verifyGroundingBundle(cell.instructionContract, cell.groundingBundle) ||
    digest(cell.pinnedSources) !== digest(cell.groundingBundle.chunks.map(({ sourceId, contentHash }) => ({ sourceId, contentHash }))))) {
    return { outcome: "failed", reason: "grounding_gate_failed", detail: "authorized source bundle unresolved" };
  }

  if (lessonScriptMode() === "authored_only") {
    recordLessonGenerationFailure("flag_off");
    return { outcome: "failed", reason: "flag_off", detail: "lesson script mode is authored_only" };
  }
  // Cell policy (which cells warrant generation) lives in the prepare route;
  // this module generates whatever cell it is asked for.

  try {
    const cached = await store.loadActive(cell);
    if (cached) {
      const template = validateGeneratedTemplate(cached.template, cell);
      if (template) {
        const cachedContentHash = lessonContentHash(template);
        const original = cached.qualityLog?.originalGeneration as Record<string, unknown> | undefined;
        const groundingReceipt = cached.qualityLog?.groundingReceipt as GroundingReceipt | undefined;
        // Recheck the ORIGINAL payload/citations. A current request never supplies old proof.
        const verified = original && groundingReceipt && cached.contentHash === cachedContentHash &&
          cached.cacheKey === contentCacheKey(cell) && digest(cached.cacheIdentity) === digest(contentCacheIdentity(cell)) &&
          digest(original.inputs) === digest(generationInputs(cell)) &&
          validIndependentEvaluation(original.evaluation, cell, original.payload) &&
          digest(validateGeneratedTemplate(original.payload, cell)) === digest(template) &&
          receiptMatchesOriginal(groundingReceipt, computeGroundingReceipt(cell, template, cachedContentHash, cached.model, {
            declaredByModel: extractModelDeclaredTarget(original.payload), citedSourceChunkIds: extractCitedSourceChunks(original.payload),
          }));
        if (!verified || !groundingReceipt) {
          log.warn(
            {
              event: "lesson_gen.grounding_gate_failed",
              cell: templateId(cell),
              cacheHit: true,
              verdicts: groundingReceipt?.validatorVerdicts,
            },
            "cached generated script failed a deterministic grounding gate; refusing to re-serve it",
          );
          recordLessonGenerationFailure("grounding_gate_failed");
          return {
            outcome: "failed",
            reason: "grounding_gate_failed",
            detail: "original generation identity or receipt invalid/unresolved",
          };
        }
        return {
          outcome: "generated",
          template,
          scriptId: cached.id,
          model: cached.model ?? null,
          promptVersion: LESSON_PROMPT_VERSION,
          modelPolicyVersion: MODEL_POLICY_VERSION,
          contentHash: cachedContentHash,
          cacheHit: true,
          qualityGateResult: cached.qualityLog ?? null,
          safetyGateResult: cached.safetyGateResult ?? null,
          generatedAt: cached.createdAt ?? new Date(),
          groundingReceipt,
        };
      }
      log.warn(
        { event: "lesson_gen.cached_invalid", cell: templateId(cell) },
        "cached generated script failed schema validation",
      );
      recordLessonGenerationFailure("cached_invalid");
      return { outcome: "failed", reason: "cached_invalid" };
    }

    let result: Awaited<ReturnType<Generate>>;
    // Latency covers exactly one ai-svc generation attempt (never cache hits).
    const generationStartedAtMs = Date.now();
    try {
      result = await generate(generationInputs(cell));
    } catch (err) {
      recordLessonGenerationLatency(generationStartedAtMs);
      log.warn(
        { event: "lesson_gen.ai_unreachable", cell: templateId(cell), err: String(err) },
        "ai-svc generation call failed",
      );
      recordLessonGenerationFailure("ai_unreachable");
      return { outcome: "failed", reason: "ai_unreachable", detail: String(err) };
    }
    recordLessonGenerationLatency(generationStartedAtMs);

    if (!result.qualityGatePassed) {
      log.warn(
        { event: "lesson_gen.quality_gate_failed", cell: templateId(cell), score: result.qualityScore },
        "generated script failed the quality gate",
      );
      recordLessonGenerationFailure("quality_gate_failed");
      return {
        outcome: "failed",
        reason: "quality_gate_failed",
        detail: `qualityScore=${result.qualityScore}`,
      };
    }

    let payload: unknown;
    try {
      payload = JSON.parse(extractJson(result.content));
    } catch {
      log.warn(
        { event: "lesson_gen.invalid_json", cell: templateId(cell) },
        "generated script was not valid JSON",
      );
      recordLessonGenerationFailure("invalid_json");
      return { outcome: "failed", reason: "invalid_json" };
    }

    const template = validateGeneratedTemplate(payload, cell);
    if (!template) {
      log.warn(
        { event: "lesson_gen.schema_invalid", cell: templateId(cell) },
        "generated script failed lessonSchema validation",
      );
      recordLessonGenerationFailure("schema_invalid");
      return { outcome: "failed", reason: "schema_invalid" };
    }

    if (!validIndependentEvaluation(result.qualityGateLog.instructionEvaluation, cell, payload)) {
      return { outcome: "failed", reason: "grounding_gate_failed", detail: "independent instruction evaluation unresolved or failed" };
    }

    const contentHash = lessonContentHash(template);
    const groundingReceipt = computeGroundingReceipt(cell, template, contentHash, result.model, {
      declaredByModel: extractModelDeclaredTarget(payload),
      citedSourceChunkIds: extractCitedSourceChunks(payload),
    });
    if (groundingReceipt.hardFailure) {
      log.warn(
        {
          event: "lesson_gen.grounding_gate_failed",
          cell: templateId(cell),
          cacheHit: false,
          verdicts: groundingReceipt.validatorVerdicts,
        },
        "generated script failed a deterministic grounding gate; not cached, not served",
      );
      recordLessonGenerationFailure("grounding_gate_failed");
      return {
        outcome: "failed",
        reason: "grounding_gate_failed",
        detail: summarizeHardFailures(groundingReceipt),
      };
    }

    const safetyGateResult = extractSafetyGateResult(result.qualityGateLog);
    const saved = await store.save(cell, {
      subjectKey: canonicalSubjectKey(cell.subject) ?? cell.subject,
      template,
      model: result.model,
      qualityLog: { ...result.qualityGateLog, groundingReceipt, originalGeneration: {
        inputs: generationInputs(cell), payload, evaluation: result.qualityGateLog.instructionEvaluation,
      } },
      safetyGateResult,
      contentHash,
    });
    log.info?.(
      { event: "lesson_gen.generated", cell: templateId(cell), model: result.model, scriptId: saved.id },
      "generated + cached a leveled lesson script",
    );
    return {
      outcome: "generated",
      template,
      scriptId: saved.id,
      model: result.model,
      promptVersion: LESSON_PROMPT_VERSION,
      modelPolicyVersion: MODEL_POLICY_VERSION,
      contentHash,
      cacheHit: false,
      qualityGateResult: result.qualityGateLog ?? null,
      safetyGateResult,
      generatedAt: new Date(),
      groundingReceipt,
    };
  } catch (err) {
    // Store/infra errors degrade to a typed failure, never a throw into the
    // lesson flow.
    log.warn(
      { event: "lesson_gen.failed", cell: templateId(cell), err: String(err) },
      "leveled-script generation failed",
    );
    recordLessonGenerationFailure("ai_unreachable");
    return { outcome: "failed", reason: "ai_unreachable", detail: String(err) };
  }
}

/** Real Drizzle-backed store. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function dbScriptStore(db: any): ScriptStore {
  return {
    async loadActive(cell) {
      // Full cache key (ADR 0014): the cell coordinates PLUS access-plan
      // class, locale, and the version pins — a prompt or model-policy bump
      // never serves stale cells. Retired scripts (status flip OR retired_at
      // stamp) never serve again.
      const [row] = await db
        .select({
          id: generatedLessonScripts.id,
          template: generatedLessonScripts.template,
          model: generatedLessonScripts.model,
          qualityLog: generatedLessonScripts.qualityLog,
          safetyGateResult: generatedLessonScripts.safetyGateResult,
          contentHash: generatedLessonScripts.contentHash,
          createdAt: generatedLessonScripts.createdAt,
          cacheKey: generatedLessonScripts.cacheKey,
          cacheIdentity: generatedLessonScripts.cacheIdentity,
        })
        .from(generatedLessonScripts)
        .where(
          and(
            eq(generatedLessonScripts.cacheKey, contentCacheKey(cell)),
            eq(generatedLessonScripts.tutorSlug, cell.tutorSlug),
            eq(generatedLessonScripts.skillCode, cell.skillCode),
            eq(generatedLessonScripts.gradeTarget, cell.gradeTarget),
            eq(generatedLessonScripts.deliveryLevel, cell.deliveryLevel),
            // Reading demand is part of the cross-learner cache key (four-area
            // Discovery P04): a cell written at reading demand 7 must never be
            // re-served to a learner with reading access 3 at the same delivery
            // band. A legacy row (NULL demand) matches only a cell that also
            // carries no demand, so it regenerates honestly when one is set.
            cell.readingDemand == null
              ? isNull(generatedLessonScripts.readingDemand)
              : eq(generatedLessonScripts.readingDemand, cell.readingDemand),
            eq(generatedLessonScripts.accessPlanClass, cell.accessPlanClass),
            eq(generatedLessonScripts.locale, cell.locale),
            eq(generatedLessonScripts.promptVersion, LESSON_PROMPT_VERSION),
            eq(generatedLessonScripts.modelPolicyVersion, MODEL_POLICY_VERSION),
            eq(generatedLessonScripts.status, "active"),
            isNull(generatedLessonScripts.retiredAt),
          ),
        )
        .orderBy(desc(generatedLessonScripts.createdAt))
        .limit(1);
      return row ?? null;
    },
    async save(cell, row) {
      const [inserted] = await db
        .insert(generatedLessonScripts)
        .values({
          tutorSlug: cell.tutorSlug,
          subjectKey: row.subjectKey,
          skillCode: cell.skillCode,
          gradeTarget: cell.gradeTarget,
          deliveryLevel: cell.deliveryLevel,
          readingDemand: cell.readingDemand ?? null,
          template: row.template,
          model: row.model,
          qualityLog: row.qualityLog,
          status: "active",
          locale: cell.locale,
          accessPlanClass: cell.accessPlanClass,
          promptVersion: LESSON_PROMPT_VERSION,
          modelPolicyVersion: MODEL_POLICY_VERSION,
          curriculumVersionRef: cell.curriculumVersionRef ?? null,
          contentHash: row.contentHash,
          safetyGateResult: row.safetyGateResult,
          cacheKey: contentCacheKey(cell),
          cacheIdentity: contentCacheIdentity(cell),
        })
        .returning({ id: generatedLessonScripts.id });
      return { id: inserted.id };
    },
  };
}

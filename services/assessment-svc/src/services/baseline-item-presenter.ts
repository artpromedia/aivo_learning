/**
 * Blueprint-constrained baseline item PRESENTER (ADR 0014 Decision 5).
 *
 * The frozen approved bank stays the MEASUREMENT authority; per served item
 * the LLM may individualize PRESENTATION only (stem wording, scenario,
 * hints, accessible surface directives). This module:
 *
 *   - calls ai-svc POST {AI_SVC_URL}/api/ai/baseline/present-item with the
 *     served bank item as the blueprint (X-Internal-Auth — same contract as
 *     every other assessment-svc → ai-svc call, src/lib/ai-svc-auth.ts).
 *     The request/response contract is owned by services/ai-svc/src/ai_svc/
 *     routes/baseline_presentation.py: choices come back byte-identical to
 *     the blueprint, the response structurally never carries answerKey, and
 *     the model is never told the correct choice. NOTE: ai-svc's
 *     ItemBlueprint REQUIRES answerKey in the REQUEST (it validates the
 *     key-choice binding); ai-svc's prompt builder is the boundary that
 *     refuses to let it reach the model. What this presenter guarantees is
 *     that the FROZEN, LEARNER-FACING payload never contains the key
 *     (assertRenderSafe on every payload).
 *   - freezes every serving into baseline_generated_items BEFORE it reaches
 *     the learner (status frozen → served), with payloadHash (client-tamper
 *     detection), answerSpecHash (blueprint answer binding), per-gate
 *     results, and the honest sourceMode label.
 *   - on failure: llm_preferred serves the reviewed-bank surface but STILL
 *     writes an instance row with sourceMode reviewed_bank_fallback and a
 *     TYPED fallbackReason; llm_required throws a typed error the route
 *     turns into a resumable 503 — no silent bank substitution, ever.
 *   - reviewed_bank mode writes cheap provenance rows (sourceMode
 *     reviewed_bank) for every serve; PRE_SYMBOLIC/observational learners
 *     NEVER reach ai-svc (sourceMode observational).
 *   - EVERY serve (all modes) enqueues EVENTS.ASSESSMENT_ITEM_SOURCE_SERVED
 *     (ContentSourceServedPayload) in the SAME tx as the instance write.
 *
 * Learner interests are loaded and sanitized SERVER-SIDE here (same source
 * the personalization pipeline uses — learner_interest_signals scored via
 * @aivo/special-interest-engine); ai-svc re-sanitizes regardless.
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { baselineGeneratedItems, learnerInterestSignals, enqueueAdaptiveEvent } from "@aivo/db";
import { EVENTS, type ContentSourceServedPayload } from "@aivo/events";
import {
  scoreInterests,
  type LearnerInterestProfile,
  type LearnerInterestSignal,
} from "@aivo/special-interest-engine";
import { aiSvcHeaders } from "../lib/ai-svc-auth.js";
import {
  assessmentGenerationFailureTotal,
  assessmentGenerationLatencySeconds,
  assessmentGenerationTotal,
} from "../lib/metrics.js";
import { canonicalJson, sha256Hex } from "./baseline-readiness.js";
import {
  assertRenderSafe,
  itemContentLanguage,
  type BankSnapshot,
  type RenderSafeItem,
  type ScoredBankItem,
} from "./baseline-bank.js";
import {
  ASSESSMENT_MODEL_POLICY_VERSION,
  BASELINE_PRESENTATION_PROMPT_VERSION,
  type BaselineItemMode,
} from "./baseline-item-mode.js";

export const BASELINE_ITEM_UNAVAILABLE = "baseline_item_generation_unavailable";

/** Typed reasons a generated presentation did not serve. */
export type BaselineItemFallbackReason =
  | "ai_unreachable"
  | "presentation_rejected"
  | "budget_exhausted"
  | "timeout"
  /** WS4: the served blueprint itself is an uncalibrated pool item (legacy
   *  in-flight personalized session) — labeled llm_generated, never
   *  reviewed_bank, and never theta-eligible. */
  | "uncalibrated_pool_item";

export type BaselineItemSourceMode =
  | "llm_generated"
  | "reviewed_bank"
  | "reviewed_bank_fallback"
  | "observational";

/**
 * llm_required could not produce a presentation. The route answers a typed,
 * RESUMABLE 503 — the session (when one exists) stays resumable, nothing is
 * committed, and the reviewed bank is never silently substituted.
 */
export class BaselineItemGenerationUnavailableError extends Error {
  readonly reason: BaselineItemFallbackReason;
  constructor(reason: BaselineItemFallbackReason, message?: string) {
    super(message ?? `baseline item generation unavailable: ${reason}`);
    this.name = "BaselineItemGenerationUnavailableError";
    this.reason = reason;
  }
}

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_INTERESTS = 5;
const MAX_INTEREST_LEN = 60;

/**
 * Server-side interest sanitization: plain topic phrases only. Strips
 * URLs/emails/handles, control characters, and the <<<>>> data-block
 * delimiter characters ai-svc's prompt builder reserves; caps count+length.
 * ai-svc re-sanitizes regardless — defense in depth, not the only line.
 */
export function sanitizeInterestTopics(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    let s = item
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/\S+@\S+\.\S+/g, " ")
      .replace(/[<>{}[\]\\]/g, " ")
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!s) continue;
    s = s.slice(0, MAX_INTEREST_LEN).trim();
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= MAX_INTERESTS) break;
  }
  return out;
}

/**
 * Load + sanitize the learner's top interest topics from the SAME canonical
 * source the personalization pipeline reads (learner_interest_signals scored
 * by @aivo/special-interest-engine). Failure degrades to [] — presentation
 * personalization is an upgrade, never a dependency.
 */
export async function loadSanitizedInterests(db: any, learnerId: string): Promise<string[]> {
  try {
    const rows = await db
      .select()
      .from(learnerInterestSignals)
      .where(eq(learnerInterestSignals.learnerId, learnerId))
      .orderBy(desc(learnerInterestSignals.observedAt))
      .limit(200);
    if (!rows || rows.length === 0) return [];
    const signals: LearnerInterestSignal[] = rows.map((r: any) => ({
      slug: r.slug,
      source: r.source,
      polarity: r.polarity as 1 | 0 | -1,
      confidence: r.confidence,
      observedAt: (r.observedAt instanceof Date
        ? r.observedAt.toISOString()
        : r.observedAt) as string,
    }));
    const profile: LearnerInterestProfile = { learnerId, signals };
    const scored = scoreInterests(profile).slice(0, MAX_INTERESTS);
    return sanitizeInterestTopics(scored.map((s) => s.slug));
  } catch {
    return [];
  }
}

/**
 * Topics the learner (or an adult on their behalf) asked to avoid: slugs
 * whose MOST RECENT signal is an explicit avoid (polarity -1). A later like
 * or neutral signal lifts it. Sent to ai-svc as `prohibitedTopics`, which it
 * re-sanitizes and enforces. Failure degrades to [] like interests — but the
 * reviewed item, which carries no theme, is always the fallback surface.
 */
export function avoidTopicsFromSignals(rows: readonly { slug: string; polarity: number; observedAt: Date | string }[]): string[] {
  const latest = new Map<string, { polarity: number; at: number }>();
  for (const r of rows) {
    const at = new Date(r.observedAt).getTime();
    const prev = latest.get(r.slug);
    if (!prev || at > prev.at) latest.set(r.slug, { polarity: r.polarity, at });
  }
  return sanitizeInterestTopics([...latest.entries()].filter(([, v]) => v.polarity === -1).map(([slug]) => slug));
}

export async function loadSanitizedAvoidTopics(db: any, learnerId: string): Promise<string[]> {
  try {
    const rows = await db
      .select({ slug: learnerInterestSignals.slug, polarity: learnerInterestSignals.polarity, observedAt: learnerInterestSignals.observedAt })
      .from(learnerInterestSignals)
      .where(eq(learnerInterestSignals.learnerId, learnerId))
      .orderBy(desc(learnerInterestSignals.observedAt))
      .limit(200);
    return avoidTopicsFromSignals(rows ?? []);
  } catch {
    return [];
  }
}

/**
 * The purpose-limited access fields a presentation may honor — derived from
 * the governed access context, never the raw IEP. Only fields ai-svc's
 * `AccessPlanContext` defines; reduced audio, AAC and response mode are
 * rendered deterministically by the client and never delegated to a model.
 */
export interface PresentationAccessPlan {
  motionBudget?: "none";
  plainLanguage?: boolean;
}

export function presentationAccessPlan(ctx: { sensory?: { reducedMotion?: boolean } } | null | undefined): PresentationAccessPlan | null {
  if (ctx?.sensory?.reducedMotion) return { motionBudget: "none" };
  return null;
}

/**
 * PRE_SYMBOLIC / observational pathway (Decision 5 exemption): these
 * learners never reach ai-svc. Derived from the server-held access-compat
 * signals (learners.functioningLevel PRE_SYMBOLIC ⇔ assessmentMode
 * OBSERVATIONAL, and learners.communicationMode pre_symbolic — see
 * src/services/legacy-functioning-level.ts).
 */
export function isObservationalLearner(learner: {
  functioningLevel?: string | null;
  communicationMode?: string | null;
}): boolean {
  const level = String(learner.functioningLevel ?? "").toUpperCase();
  const comm = String(learner.communicationMode ?? "").toLowerCase();
  return level === "PRE_SYMBOLIC" || comm === "pre_symbolic";
}

/** `sha256:<hex>` over the canonical JSON of a payload. */
export function hashPayload(payload: unknown): string {
  return `sha256:${sha256Hex(canonicalJson(payload))}`;
}

/** Marker a served item carries when its construct refuses read-aloud (B14). */
export const READ_ALOUD_SUPPRESSED_CONSTRUCT = "construct_restricted" as const;

/**
 * B14 — construct restriction on read-aloud. When the run would read items
 * aloud (the learner asked, or adult evidence requires it) but the item's
 * construct refuses it (a decoding item read aloud no longer measures
 * decoding), the SERVED payload says so explicitly:
 * `readAloudSuppressed: "construct_restricted"` + `readAloudConstruct`.
 * The client must not read the item aloud, and the frozen provenance row
 * records the suppression (`accessibilityResult.readAloudSuppressed`) so
 * nobody later reads the session as "read-aloud throughout". The payload
 * hash is recomputed over the marked payload, so freeze/verify/resume stay
 * consistent. Presentation only — the item, its key and theta are untouched.
 */
export function applyReadAloudSuppression(
  serving: PreparedServing,
  input: { readAloudRequested: boolean; refuses: (construct: string | undefined) => boolean },
): PreparedServing {
  if (!input.readAloudRequested) return serving;
  const construct = typeof serving.payload.area === "string" ? (serving.payload.area as string) : undefined;
  if (!input.refuses(construct)) return serving;
  const payload = {
    ...serving.payload,
    readAloudSuppressed: READ_ALOUD_SUPPRESSED_CONSTRUCT,
    readAloudConstruct: construct,
  };
  return {
    ...serving,
    payload,
    payloadHash: hashPayload(payload),
    gates: {
      ...serving.gates,
      accessibilityResult: {
        ...serving.gates.accessibilityResult,
        readAloudSuppressed: READ_ALOUD_SUPPRESSED_CONSTRUCT,
        readAloudConstruct: construct,
      },
    },
  };
}

/** `sha256:<hex>` over the blueprint's correct-response specification. */
export function computeAnswerSpecHash(item: ScoredBankItem): string {
  return `sha256:${sha256Hex(
    canonicalJson({
      itemKey: item.baseline.id,
      answerKey: item.answerKey,
      choiceIds: item.choices.map((c) => c.id).sort(),
    }),
  )}`;
}

/**
 * baseline_generated_items.bank_version is an INTEGER column (frozen schema,
 * migration 0187) while bank versions are semver-ish strings ("v1.0.0",
 * "itembank-v1"). Derive the leading numeric component for the column; the
 * session state's bankRef keeps the exact string, so provenance is not lost.
 */
export function bankVersionOrdinal(bankVersion: string): number {
  const m = /(\d+)/.exec(bankVersion ?? "");
  const n = m ? Number.parseInt(m[1], 10) : 0;
  return Number.isFinite(n) ? n : 0;
}

/** One prepared (not yet persisted) serving. */
export interface PreparedServing {
  /** Render-safe frozen payload actually served (NEVER contains the key). */
  payload: Record<string, unknown>;
  sourceMode: BaselineItemSourceMode;
  fallbackReason: BaselineItemFallbackReason | null;
  promptVersion: string | null;
  model: string | null;
  provider: string | null;
  payloadHash: string;
  answerSpecHash: string;
  gates: {
    safetyResult: Record<string, unknown>;
    curriculumValidation: Record<string, unknown>;
    semanticEquivalence: Record<string, unknown>;
    accessibilityResult: Record<string, unknown>;
    readabilityResult: Record<string, unknown>;
    biasReview: Record<string, unknown>;
  };
  blueprintItemKey: string;
  /**
   * WS4 psychometric provenance, persisted on the frozen instance row:
   * whether this serving was allowed to update theta (false for any item
   * without a calibrated blueprint) and the blueprint's calibration version
   * when known (null = truthfully unknown, never invented).
   */
  scoredEligible: boolean;
  calibrationVersion: string | null;
}

const EMPTY_GATES: PreparedServing["gates"] = {
  safetyResult: {},
  curriculumValidation: {},
  semanticEquivalence: {},
  accessibilityResult: {},
  readabilityResult: {},
  // Bias is certified OFFLINE by the sealed assessment-generation scorecard
  // (docs/quality/assessment-generation-scorecard.schema.json), not evaluated
  // per instance — recorded honestly rather than fabricated.
  biasReview: { evaluated: false, certifiedBy: "assessment-generation-scorecard" },
};

function bankSurfacePayload(renderItem: RenderSafeItem): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    servedActivityId: renderItem.servedActivityId,
    prompt: renderItem.prompt,
    choices: renderItem.choices.map((c) => ({ id: c.id, label: c.label })),
    surface: renderItem.surface,
    modalities: [...renderItem.modalities],
    lightReading: renderItem.lightReading,
    // Four-area Discovery coverage AREA of this serving (math|ela|speech|sel),
    // so the learner's per-area progress knows which area advanced. Present only
    // on a discovery-v1 serving, so a legacy payload's hash is unchanged.
    ...(renderItem.section ? { section: renderItem.section } : {}),
    // Coarse curriculum area key for the learner-facing chip. Frozen with the
    // rest of the presentation so the served payload and the provenance row
    // describe the same thing.
    ...(renderItem.area ? { area: renderItem.area } : {}),
    ...(renderItem.support ? { support: renderItem.support } : {}),
  };
  assertRenderSafe(payload);
  return payload;
}

interface PresentOk {
  ok: true;
  stem: string;
  scenario: string | null;
  visualDescription: string | null;
  hints: string[] | null;
  gates: Record<string, unknown>;
  model: string;
  promptVersion: string;
}
interface PresentFail {
  ok: false;
  reason: BaselineItemFallbackReason;
  detail?: string;
  gates?: Record<string, unknown>;
  model?: string | null;
  failedGateCodes?: string[];
}

async function callPresentItem(input: {
  item: ScoredBankItem;
  learner: {
    gradeLevel?: string | null;
    functioningLevel?: string | null;
    /** CC-07 follow-up: ai-svc attributes hosted spend to the learner's verified tenant. */
    tenantId?: string | null;
  };
  interests: string[];
  locale: string;
  readingSupport: boolean;
  accessPlan?: PresentationAccessPlan | null;
  prohibitedTopics?: string[];
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  log?: { warn: (obj: object, msg?: string) => void };
}): Promise<PresentOk | PresentFail> {
  const aiSvcUrl = (process.env.AI_SVC_URL || "").trim().replace(/\/+$/, "");
  if (!aiSvcUrl) return { ok: false, reason: "ai_unreachable", detail: "AI_SVC_URL unset" };

  const { item } = input;
  // Blueprint per ai-svc's PresentItemRequest contract. answerKey IS required
  // by ai-svc's ItemBlueprint (it validates the key-choice binding) — ai-svc's
  // prompt builder structurally refuses to pass it to the model, and the
  // response never carries it.
  const body = {
    blueprint: {
      itemKey: item.baseline.id,
      subject: item.baseline.subjectId ?? "general",
      skillId: item.baseline.skillId,
      // The ITEM's own grade and standard. The enrollment grade is the
      // learner's (sent below as learner.gradeBand, for readability only);
      // it was previously sent here as the item's grade, and the standard
      // was hard-coded null even when the reviewed item carried one. A
      // missing value stays explicitly unknown — never inferred.
      gradeBand: item.baseline.gradeBand ?? "unknown",
      standardCode: item.standardCode ?? null,
      prompt: item.prompt,
      choices: item.choices.map((c) => ({ id: c.id, label: c.label })),
      answerKey: item.answerKey,
      hints: item.hints ?? null,
      surface: item.surface,
    },
    learner: {
      interests: input.interests,
      locale: input.locale,
      gradeBand: input.learner.gradeLevel ?? null,
      functioningLevel: input.learner.functioningLevel ?? null,
      readingSupport: input.readingSupport,
    },
    ...(input.accessPlan ? { accessPlan: input.accessPlan } : {}),
    ...(input.prohibitedTopics && input.prohibitedTopics.length > 0 ? { prohibitedTopics: input.prohibitedTopics } : {}),
    promptVersion: BASELINE_PRESENTATION_PROMPT_VERSION,
    tenantId: input.learner.tenantId ?? null,
  };

  const doFetch = input.fetchImpl ?? fetch;
  const timeoutMs =
    input.timeoutMs ?? (Number(process.env.BASELINE_PRESENT_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS);
  const startedAt = process.hrtime.bigint();
  let res: Response;
  try {
    res = await doFetch(`${aiSvcUrl}/api/ai/baseline/present-item`, {
      method: "POST",
      headers: aiSvcHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err: any) {
    const timedOut = err?.name === "TimeoutError" || err?.name === "AbortError";
    return {
      ok: false,
      reason: timedOut ? "timeout" : "ai_unreachable",
      detail: err?.message,
    };
  } finally {
    assessmentGenerationLatencySeconds.record(
      Number(process.hrtime.bigint() - startedAt) / 1e9,
    );
  }

  if (res.status === 429) {
    return { ok: false, reason: "budget_exhausted", detail: `http_${res.status}` };
  }
  if (res.status === 422) {
    let rejection: any = null;
    try {
      rejection = await res.json();
    } catch {
      /* body optional */
    }
    return {
      ok: false,
      reason: "presentation_rejected",
      detail: Array.isArray(rejection?.reasons) ? rejection.reasons.join(",") : undefined,
      gates: rejection?.gates && typeof rejection.gates === "object" ? rejection.gates : undefined,
      model: typeof rejection?.model === "string" ? rejection.model : null,
      failedGateCodes: Array.isArray(rejection?.reasons)
        ? rejection.reasons.filter((r: unknown): r is string => typeof r === "string")
        : undefined,
    };
  }
  if (!res.ok) {
    return { ok: false, reason: "ai_unreachable", detail: `http_${res.status}` };
  }

  let data: any;
  try {
    data = await res.json();
  } catch (err: any) {
    return { ok: false, reason: "ai_unreachable", detail: `invalid_json:${err?.message}` };
  }
  const presentation = data?.presentation;
  const stem = typeof presentation?.stem === "string" ? presentation.stem.trim() : "";
  if (!stem) {
    return { ok: false, reason: "presentation_rejected", detail: "missing stem" };
  }
  // Choice integrity is server-enforced HERE too: the served choices are
  // ALWAYS the blueprint's, byte-identical, regardless of the response body.
  return {
    ok: true,
    stem,
    scenario:
      typeof presentation?.scenario === "string" && presentation.scenario.trim()
        ? presentation.scenario.trim()
        : null,
    visualDescription:
      typeof presentation?.visualDescription === "string" && presentation.visualDescription.trim()
        ? presentation.visualDescription.trim()
        : null,
    hints:
      Array.isArray(presentation?.hints) &&
      presentation.hints.every((h: unknown) => typeof h === "string")
        ? (presentation.hints as string[]).filter((h) => h.trim().length > 0).slice(0, 3)
        : null,
    gates: data?.gates && typeof data.gates === "object" ? data.gates : {},
    model: typeof data?.model === "string" ? data.model : "unknown",
    promptVersion:
      typeof data?.promptVersion === "string"
        ? data.promptVersion
        : BASELINE_PRESENTATION_PROMPT_VERSION,
  };
}

function gatesFromResponse(gates: Record<string, unknown>): PreparedServing["gates"] {
  const g = gates as Record<string, any>;
  return {
    safetyResult: { safety: g.safety ?? null, pii: g.pii ?? null },
    curriculumValidation: {
      schema: g.schema ?? null,
      choiceIntegrity: g.choiceIntegrity ?? null,
      compliance: g.compliance ?? null,
    },
    semanticEquivalence: {
      keyTerms: g.keyTerms ?? null,
      numericInvariance: g.numericInvariance ?? null,
      details: g.deterministicDetails ?? null,
    },
    accessibilityResult: {},
    readabilityResult:
      g.readability && typeof g.readability === "object" ? g.readability : { value: g.readability ?? null },
    biasReview: EMPTY_GATES.biasReview,
  };
}

export interface PrepareServingInput {
  mode: BaselineItemMode;
  learner: {
    id: string;
    gradeLevel?: string | null;
    functioningLevel?: string | null;
    communicationMode?: string | null;
    /** CC-07 follow-up: ai-svc attributes hosted presentation spend to the verified tenant. */
    tenantId?: string | null;
  };
  snapshot: BankSnapshot;
  /** The blueprint (measurement-authority) item being served. */
  item: ScoredBankItem;
  /** Its render-safe surface (support block included on retest servings). */
  renderItem: RenderSafeItem;
  /**
   * Session id when re-serving inside an existing session — enables
   * presentation REUSE: a blueprint item already presented in this session
   * (supported retest) re-serves the SAME frozen presentation instead of
   * regenerating, so the learner retests the exact surface they saw.
   */
  sessionId?: string | null;
  readingSupport?: boolean;
  /** Governed presentation fields (from the run's access context). */
  accessPlan?: PresentationAccessPlan | null;
  log?: { warn: (obj: object, msg?: string) => void };
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Prepare one serving OUTSIDE the DB transaction (the ai-svc HTTP call must
 * not ride inside a tx). Throws BaselineItemGenerationUnavailableError only
 * under llm_required.
 */
export async function prepareItemServing(db: any, input: PrepareServingInput): Promise<PreparedServing> {
  const { item, renderItem } = input;
  const answerSpecHash = computeAnswerSpecHash(item);
  const blueprintItemKey = item.baseline.id;

  const bankServing = (
    sourceMode: BaselineItemSourceMode,
    fallbackReason: BaselineItemFallbackReason | null = null,
    extraGates?: Partial<PreparedServing["gates"]>,
    model: string | null = null,
  ): PreparedServing => {
    const payload = bankSurfacePayload(renderItem);
    return {
      payload,
      sourceMode,
      fallbackReason,
      promptVersion: sourceMode === "reviewed_bank_fallback" ? BASELINE_PRESENTATION_PROMPT_VERSION : null,
      model,
      provider: null,
      payloadHash: hashPayload(payload),
      answerSpecHash,
      gates: { ...EMPTY_GATES, ...(extraGates ?? {}) },
      blueprintItemKey,
      scoredEligible: item.uncalibrated !== true,
      calibrationVersion: item.calibrationVersion ?? null,
    };
  };

  // Decision 5 exemption — the observational pathway never calls ai-svc.
  if (isObservationalLearner(input.learner)) {
    return bankServing("observational");
  }

  if (input.mode === "reviewed_bank") {
    // HONEST LABEL (WS4): a snapshot can hold generated items (legacy
    // in-flight personalized sessions). Serving one of those under the
    // reviewed_bank mode must never be RECORDED as reviewed_bank — the
    // row's own label says what the item actually is.
    if (item.uncalibrated === true || item.baseline.id.startsWith("ai-")) {
      return bankServing("llm_generated", "uncalibrated_pool_item");
    }
    return bankServing("reviewed_bank");
  }

  // Presentation REUSE: the same blueprint item served again inside this
  // session (supported retest) re-serves its original frozen presentation —
  // answered instances are never regenerated, and the retest surface matches
  // what the learner actually saw.
  if (input.sessionId) {
    const [prior] = await db
      .select()
      .from(baselineGeneratedItems)
      .where(
        and(
          eq(baselineGeneratedItems.sessionId, input.sessionId),
          eq(baselineGeneratedItems.blueprintItemKey, blueprintItemKey),
        ),
      )
      .orderBy(desc(baselineGeneratedItems.sequence))
      .limit(1);
    if (prior && prior.sourceMode === "llm_generated") {
      const priorPayload = (prior.generatedPayload ?? {}) as Record<string, unknown>;
      const payload: Record<string, unknown> = {
        ...priorPayload,
        // Refresh serving-specific decoration (support prompt on retest).
        ...(renderItem.support ? { support: renderItem.support } : {}),
      };
      if (!renderItem.support) delete payload.support;
      assertRenderSafe(payload);
      return {
        payload,
        sourceMode: "llm_generated",
        fallbackReason: null,
        promptVersion: prior.promptVersion ?? BASELINE_PRESENTATION_PROMPT_VERSION,
        model: prior.model ?? null,
        provider: prior.provider ?? null,
        payloadHash: hashPayload(payload),
        answerSpecHash,
        gates: {
          safetyResult: (prior.safetyResult ?? {}) as Record<string, unknown>,
          curriculumValidation: (prior.curriculumValidation ?? {}) as Record<string, unknown>,
          semanticEquivalence: (prior.semanticEquivalence ?? {}) as Record<string, unknown>,
          accessibilityResult: (prior.accessibilityResult ?? {}) as Record<string, unknown>,
          readabilityResult: (prior.readabilityResult ?? {}) as Record<string, unknown>,
          biasReview: (prior.biasReview ?? EMPTY_GATES.biasReview) as Record<string, unknown>,
        },
        blueprintItemKey,
        scoredEligible: item.uncalibrated !== true,
        calibrationVersion: item.calibrationVersion ?? null,
      };
    }
  }

  const [interests, prohibitedTopics] = await Promise.all([
    loadSanitizedInterests(db, input.learner.id),
    loadSanitizedAvoidTopics(db, input.learner.id),
  ]);
  // An avoided topic is never also offered as a theme.
  const avoided = new Set(prohibitedTopics.map((t) => t.toLowerCase()));
  const result = await callPresentItem({
    item,
    learner: input.learner,
    interests: interests.filter((t) => !avoided.has(t.toLowerCase())),
    prohibitedTopics,
    accessPlan: input.accessPlan ?? null,
    // K-T4: the item's own language (a reviewed translated placement item
    // states it); else the snapshot's.
    locale: itemContentLanguage(input.snapshot, item) || "en",
    readingSupport: Boolean(input.readingSupport),
    fetchImpl: input.fetchImpl,
    timeoutMs: input.timeoutMs,
    log: input.log,
  });

  if (!result.ok) {
    for (const gate of result.failedGateCodes ?? [result.reason]) {
      assessmentGenerationFailureTotal.increment(1, { gate });
    }
    input.log?.warn(
      {
        reason: result.reason,
        detail: result.detail?.slice(0, 300),
        mode: input.mode,
        item_key: blueprintItemKey,
      },
      "[baseline-item-presenter] presentation failed",
    );
    if (input.mode === "llm_required") {
      throw new BaselineItemGenerationUnavailableError(result.reason, result.detail);
    }
    // llm_preferred: the reviewed-bank surface serves, HONESTLY labeled —
    // instance row + event both carry the typed reason.
    return bankServing(
      "reviewed_bank_fallback",
      result.reason,
      result.gates ? gatesFromResponse(result.gates) : undefined,
      result.model ?? null,
    );
  }

  // Render-safe presented payload: the blueprint's choices verbatim, the
  // generated stem/scenario as the learner-facing prompt, structured
  // presentation fields for richer clients. NEVER psychometrics or the key.
  const promptText = result.scenario ? `${result.scenario}\n\n${result.stem}` : result.stem;
  const payload: Record<string, unknown> = {
    servedActivityId: renderItem.servedActivityId,
    prompt: promptText,
    presentation: {
      stem: result.stem,
      ...(result.scenario ? { scenario: result.scenario } : {}),
      ...(result.visualDescription ? { visualDescription: result.visualDescription } : {}),
      ...(result.hints && result.hints.length > 0 ? { hints: result.hints } : {}),
    },
    choices: item.choices.map((c) => ({ id: c.id, label: c.label })),
    surface: renderItem.surface,
    modalities: [...renderItem.modalities],
    lightReading: renderItem.lightReading,
    // Area is BLUEPRINT metadata, not generated copy — the LLM individualizes
    // presentation, it does not get to relabel what the item measures.
    ...(renderItem.area ? { area: renderItem.area } : {}),
    ...(renderItem.support ? { support: renderItem.support } : {}),
  };
  assertRenderSafe(payload);

  return {
    payload,
    sourceMode: "llm_generated",
    fallbackReason: null,
    promptVersion: result.promptVersion,
    model: result.model,
    provider: null,
    payloadHash: hashPayload(payload),
    answerSpecHash,
    gates: gatesFromResponse(result.gates),
    blueprintItemKey,
    // Presentation individualized, blueprint preserved: theta eligibility is
    // the BLUEPRINT's — the generated presentation inherits it only because
    // choices/key/params are served verbatim from the calibrated item.
    scoredEligible: item.uncalibrated !== true,
    calibrationVersion: item.calibrationVersion ?? null,
  };
}

export interface FreezeAndServeInput {
  learner: { id: string; tenantId: string };
  sessionId: string;
  /** Monotone serving index within the session (unique per session). */
  sequence: number;
  bankRef: { bankId: string; bankVersion: string };
  serving: PreparedServing;
  /** Pre-generated instance id (lets the caller pin it into session state). */
  instanceId?: string;
}

/**
 * Freeze the prepared serving into baseline_generated_items and mark it
 * served — INSIDE the caller's transaction, atomically with the session
 * state change — and enqueue the mandatory assessment.item.source_served
 * event in the same tx.
 */
export async function freezeAndServeInstance(
  tx: any,
  input: FreezeAndServeInput,
): Promise<{ id: string }> {
  const id = input.instanceId ?? randomUUID();
  const { serving } = input;
  // Frozen BEFORE serving: the row exists (status frozen) before the serve
  // marker; both steps commit atomically with the session state change, so a
  // payload can never reach a learner without its frozen row.
  await tx.insert(baselineGeneratedItems).values({
    id,
    tenantId: input.learner.tenantId,
    learnerId: input.learner.id,
    sessionId: input.sessionId,
    sequence: input.sequence,
    bankId: input.bankRef.bankId.slice(0, 60),
    bankVersion: bankVersionOrdinal(input.bankRef.bankVersion),
    blueprintItemKey: serving.blueprintItemKey.slice(0, 160),
    promptVersion: serving.promptVersion,
    model: serving.model,
    provider: serving.provider,
    generatedPayload: serving.payload,
    payloadHash: serving.payloadHash,
    answerSpecHash: serving.answerSpecHash,
    safetyResult: serving.gates.safetyResult,
    curriculumValidation: serving.gates.curriculumValidation,
    semanticEquivalence: serving.gates.semanticEquivalence,
    accessibilityResult: serving.gates.accessibilityResult,
    readabilityResult: serving.gates.readabilityResult,
    biasReview: serving.gates.biasReview,
    sourceMode: serving.sourceMode,
    fallbackReason: serving.fallbackReason,
    calibrationVersion: serving.calibrationVersion,
    scoredEligible: serving.scoredEligible,
    modelPolicyVersion: ASSESSMENT_MODEL_POLICY_VERSION,
    status: "frozen",
  });
  await tx
    .update(baselineGeneratedItems)
    .set({ status: "served", servedAt: new Date() })
    .where(eq(baselineGeneratedItems.id, id));

  const payload: ContentSourceServedPayload = {
    learnerId: input.learner.id,
    sessionId: input.sessionId,
    sourceMode: serving.sourceMode,
    fallbackReason: serving.fallbackReason,
    model: serving.model,
    promptVersion: serving.promptVersion,
    contentHash: serving.payloadHash,
  };
  await enqueueAdaptiveEvent(tx, {
    tenantId: input.learner.tenantId,
    learnerId: input.learner.id,
    eventType: EVENTS.ASSESSMENT_ITEM_SOURCE_SERVED,
    aggregateType: "baseline_generated_item",
    aggregateId: id,
    payload: payload as unknown as Record<string, unknown>,
    sourceService: "assessment-svc",
    // Bus-only observability event (mirrors learning-svc's
    // lesson.source_served): the drain worker publishes jetstream:<subject>
    // rows to the realtime bus — no HTTP audience.
    audience: `jetstream:${EVENTS.ASSESSMENT_ITEM_SOURCE_SERVED}`,
    idempotencyKey: `item-source-served:${id}`,
  });

  assessmentGenerationTotal.increment(1, {
    source_mode: serving.sourceMode,
    model: serving.model ?? "none",
  });

  return { id };
}

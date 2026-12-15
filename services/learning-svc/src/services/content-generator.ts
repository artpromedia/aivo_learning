import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { TUTORS } from "@aivo/brand";

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`learning-svc: ${name} must be set in production`);
  return devDefault;
}
const AI_SVC_URL = requireUrl("AI_SVC_URL", "http://localhost:3004");
const BRAIN_SVC_URL = requireUrl("BRAIN_SVC_URL", "http://localhost:3002");

// Shared secret ai-svc requires on /api/ai/* (generate, tutor/chat). Prod fails
// fast if unset so a missing token surfaces at boot, not as a 401 storm.
if (IS_PROD && !process.env.INTERNAL_AI_TOKEN) {
  throw new Error(
    "learning-svc: INTERNAL_AI_TOKEN must be set in production (shared secret with ai-svc).",
  );
}
const INTERNAL_AI_TOKEN = internalSenderSecret("INTERNAL_AI_TOKEN");

export interface PersonalizedTopic {
  topic: string;
  standard_codes?: string[];
  prerequisite_topics?: string[];
  estimated_sessions?: number;
  difficulty?: number;
  description?: string;
}

export const DEFAULT_BRAIN_TOPICS_TIMEOUT_MS = 5_000;
export const DEFAULT_AI_GENERATE_TIMEOUT_MS = 15_000;
/**
 * A LESSON_SHELL script is a full multi-step lesson (ai-svc budgets it 4096
 * answer tokens, plus up to 8192 thinking tokens on a hosted model that
 * thinks adaptively, and up to two attempts on a readability retry). One
 * staging generation (2026-12-04) wrote 4096 tokens in 35 s, about 117 a
 * second, so a full attempt is about 105 s and two about 210 s. Under the fresh deadline modes the request has
 * already moved on to the reserve, and a reserve fill has no learner
 * waiting; this bound is what lets the late generation land as a cached
 * artifact or a stored lesson instead of being aborted mid-stream.
 */
export const DEFAULT_AI_LESSON_SHELL_GENERATE_TIMEOUT_MS = 240_000;
export const DEFAULT_AI_CHAT_TIMEOUT_MS = 15_000;

function resolveTimeoutMs(explicit: number | undefined, envName: string, fallback: number): number {
  if (typeof explicit === "number" && Number.isFinite(explicit) && explicit > 0) {
    return Math.floor(explicit);
  }
  const raw = process.env[envName];
  if (raw) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  }
  return fallback;
}

function buildFetchSignal(timeoutMs: number, callerSignal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  return callerSignal ? AbortSignal.any([callerSignal, timeoutSignal]) : timeoutSignal;
}

/**
 * Best-effort call to brain-svc curriculum engine. Returns null on any failure
 * so callers can fall back to static defaults silently.
 */
export async function fetchPersonalizedTopics(params: {
  learnerId: string;
  subject: string;
  currentMastery?: number;
  completedTopics?: string[];
  authHeader?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<PersonalizedTopic[] | null> {
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (params.authHeader) headers["Authorization"] = params.authHeader;
    const timeoutMs = resolveTimeoutMs(
      params.timeoutMs,
      "BRAIN_SVC_TOPICS_TIMEOUT_MS",
      DEFAULT_BRAIN_TOPICS_TIMEOUT_MS,
    );
    const res = await fetch(
      `${BRAIN_SVC_URL}/api/brain/curriculum/${params.learnerId}/topic-sequence`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          subject: params.subject,
          current_mastery: params.currentMastery ?? 0,
          completed_topics: params.completedTopics ?? [],
        }),
        signal: buildFetchSignal(timeoutMs, params.signal),
      },
    );
    if (!res.ok) return null;
    const data = await res.json();
    const topics = data?.topics;
    if (!Array.isArray(topics) || topics.length === 0) return null;
    return topics as PersonalizedTopic[];
  } catch {
    return null;
  }
}

export async function generateLessonContent(params: {
  subject: string;
  topic: string;
  gradeTarget: string;
  deliveryLevel: string;
  functioningLevel: string;
  brainContext: Record<string, unknown>;
  contentType?: string;
  /** Live mastery signals from the local model (P0). Forwarded to prompt_builder's adaptive
   * block; omitted entirely when the model flag is off so the request is byte-identical to today. */
  currentMastery?: number;
  masteryTrend?: string;
  /** GEN-ED Curriculum Alignment: resolved published-curriculum grounding
   * (course/unit/objectives/standards) forwarded verbatim to ai-svc's prompt
   * builder. Omitted when no curriculum resolved or the run is supplemental. */
  curriculumContext?: Record<string, unknown> | null;
  /** F01/BX03: "synthetic" for program-authored traffic ONLY (the
   * pre-generation job, eval lanes). Omitted — every learner-bound call —
   * means ai-svc declares the restrictive real_learner class to the plane. */
  trafficDataClass?: "synthetic";
  /** K-T3: the lesson's response language. Callers pass it only when it is not
   * English, so an English request stays byte-identical to today. ai-svc writes
   * the content in it ("Written entirely in …"). */
  responseLanguage?: string;
  /**
   * The learner's resolved `instructional-context/1`, for a LEARNER-BOUND
   * generation. ai-svc has always declared this field; this client never
   * sent it. Never pass it for a shared, cacheable cell: it pins a profile
   * revision, and a cross-learner request carries no learner reference —
   * those cells already send their learner-free access slice in
   * `curriculumContext.accessConstraints`, which ai-svc now validates
   * against as well as prompts from.
   */
  instructionalContext?: Record<string, unknown> | null;
  /** The `teaching-contract/1` for a learner-bound generation. Same rule. */
  teachingContract?: Record<string, unknown> | null;
  /**
   * C9: the generated-activity plan of a LESSON_SHELL request (the template
   * of every slot, the band, the access class and its limits). ai-svc
   * renders one example per slot's template and refuses a plan that names a
   * template or version it does not hold. Carries no learner reference.
   */
  activityPlan?: object | null;
  /**
   * C9 / CR-E: generation-learner-context/3 — the de-identified profile, the
   * IEP links and the bounded, de-identified goal summary the lesson is
   * written for (see generation-learner-context.ts). No learner reference.
   * It is sent in the request body and nowhere else: never log it.
   */
  learnerContext?: object | null;
  /**
   * CC7: `support_context` (SupportContextWire): closed support codes only,
   * sent beside `brain_context.access_plan`. No learner reference.
   */
  supportContext?: object | null;
  /** Optional caller abort signal (combined with AbortSignal.timeout). */
  signal?: AbortSignal;
  /** Optional per-call generation timeout override in milliseconds. */
  timeoutMs?: number;
}): Promise<{
  content: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  qualityScore: number;
  qualityGatePassed: boolean;
  qualityGateLog: Record<string, unknown>;
  /** What actually served the generation; null from an ai-svc build that predates it. */
  serving: GenerationServing | null;
}> {
  const timeoutMs =
    params.contentType === "LESSON_SHELL"
      ? resolveTimeoutMs(
          params.timeoutMs,
          "AI_SVC_LESSON_SHELL_GENERATE_TIMEOUT_MS",
          resolveTimeoutMs(undefined, "AI_SVC_GENERATE_TIMEOUT_MS", DEFAULT_AI_LESSON_SHELL_GENERATE_TIMEOUT_MS),
        )
      : resolveTimeoutMs(params.timeoutMs, "AI_SVC_GENERATE_TIMEOUT_MS", DEFAULT_AI_GENERATE_TIMEOUT_MS);
  const res = await fetch(`${AI_SVC_URL}/api/ai/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Internal-Auth": INTERNAL_AI_TOKEN },
    signal: buildFetchSignal(timeoutMs, params.signal),
    body: JSON.stringify({
      subject: params.subject,
      topic: params.topic,
      grade_target: params.gradeTarget,
      delivery_level: params.deliveryLevel,
      functioning_level: params.functioningLevel,
      brain_context: params.brainContext,
      content_type: params.contentType || "LESSON",
      ...(params.currentMastery !== undefined ? { current_mastery: params.currentMastery } : {}),
      ...(params.masteryTrend !== undefined ? { mastery_trend: params.masteryTrend } : {}),
      ...(params.curriculumContext ? { curriculum_context: params.curriculumContext } : {}),
      ...(params.trafficDataClass ? { traffic_data_class: params.trafficDataClass } : {}),
      ...(params.responseLanguage ? { response_language: params.responseLanguage } : {}),
      ...(params.instructionalContext ? { instructional_context: params.instructionalContext } : {}),
      ...(params.teachingContract ? { teaching_contract: params.teachingContract } : {}),
      ...(params.activityPlan ? { activity_plan: params.activityPlan } : {}),
      ...(params.learnerContext ? { learner_context: params.learnerContext } : {}),
      ...(params.supportContext ? { support_context: params.supportContext } : {}),
    }),
  });

  if (!res.ok) {
    throw new Error(`ai-svc returned ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  return {
    content: data.content,
    model: data.model,
    promptTokens: data.prompt_tokens,
    completionTokens: data.completion_tokens,
    qualityScore: data.quality_score,
    qualityGatePassed: data.quality_gate_passed,
    qualityGateLog: data.quality_gate_log,
    serving: parseGenerationServing(data.serving),
  };
}

/* ------------------- LESSON_STUDIO_V1 (aivo.lesson.v1) -------------------- */

export const LESSON_STUDIO_CONTENT_TYPE = "LESSON_STUDIO_V1" as const;

/**
 * ai-svc's `studio` block (`_StudioTurn.view`), parsed. Content-free: typed
 * outcomes, issue codes, schema paths, rule names, versions and digests.
 * Nothing in it is lesson text or a value of the request context.
 */
export interface LessonStudioBlock {
  outcome: string;
  repairEligible: boolean;
  /** The kit's repair issue codes for a mismatch. */
  issues: string[];
  /** `{ path, rule }` pairs: where the reply failed and which rule. */
  violations: Array<{ path: string; rule: string }>;
  attempt: number | null;
  modelCalls: number | null;
  model: string | null;
  modelVersion: string | null;
  modelVersionSource: string | null;
  providerRequestId: string | null;
  providerRequestIdSource: string | null;
  receiptId: string | null;
  promptVersion: string | null;
  systemSha256: string | null;
  userSha256: string | null;
  systemPromptSha256: string | null;
  schemaVersion: string | null;
  schemaSha256: string | null;
  contentSha256: string | null;
  canonicalContentSha256: string | null;
  /** What ai-svc compared the context with, per field (`match` / `not_compared`). */
  reconciled: Record<string, string>;
}

const studioStr = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);
const STUDIO_CODE = /^[A-Za-z][A-Za-z0-9_.:-]{0,159}$/;

/** Parse a `studio` block; anything unrecognised is null, never guessed. */
export function parseLessonStudioBlock(raw: unknown): LessonStudioBlock | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const outcome = studioStr(r.outcome);
  if (!outcome) return null;
  const prompt = (r.prompt && typeof r.prompt === "object" ? r.prompt : {}) as Record<string, unknown>;
  const schema = (r.schema && typeof r.schema === "object" ? r.schema : {}) as Record<string, unknown>;
  return {
    outcome,
    repairEligible: r.repair_eligible === true,
    issues: Array.isArray(r.issues) ? r.issues.filter((v): v is string => typeof v === "string" && STUDIO_CODE.test(v)).slice(0, 16) : [],
    violations: Array.isArray(r.violations)
      ? r.violations
          .flatMap((v) => {
            const item = (v ?? {}) as Record<string, unknown>;
            return typeof item.path === "string" && typeof item.rule === "string" && item.path.length <= 200 && STUDIO_CODE.test(item.rule) ? [{ path: item.path, rule: item.rule }] : [];
          })
          .slice(0, 16)
      : [],
    attempt: typeof r.attempt === "number" ? r.attempt : null,
    modelCalls: typeof r.model_calls === "number" ? r.model_calls : null,
    model: studioStr(r.model),
    modelVersion: studioStr(r.model_version),
    modelVersionSource: studioStr(r.model_version_source),
    providerRequestId: studioStr(r.provider_request_id),
    providerRequestIdSource: studioStr(r.provider_request_id_source),
    receiptId: studioStr(r.receipt_id),
    promptVersion: studioStr(prompt.version),
    systemSha256: studioStr(prompt.system_sha256),
    userSha256: studioStr(prompt.user_sha256),
    systemPromptSha256: studioStr(prompt.system_prompt_sha256),
    schemaVersion: studioStr(schema.version),
    schemaSha256: studioStr(schema.sha256),
    contentSha256: studioStr(r.content_sha256),
    canonicalContentSha256: studioStr(r.canonical_content_sha256),
    reconciled: Object.fromEntries(
      Object.entries((r.reconciled && typeof r.reconciled === "object" ? r.reconciled : {}) as Record<string, unknown>).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length <= 40,
      ),
    ),
  };
}

/**
 * One LESSON_STUDIO_V1 call, as ai-svc answered it. ai-svc makes ONE model
 * call per request and never repairs; the caller owns the single repair.
 *
 *   accepted    200. `content` is the model's reply text, byte for byte.
 *   repairable  502 with `studio.repair_eligible`: a structural, context or
 *               quality mismatch. The reply is withheld; `studio.issues`
 *               carries the kit's repair codes.
 *   stopped     anything else: a refusal, a safety or privacy denial, a
 *               cut-off reply, an outage, a digest mismatch (422), a request
 *               this service built wrongly. Never repaired.
 */
export type LessonStudioTurn =
  | { status: "accepted"; content: string; model: string; studio: LessonStudioBlock; serving: GenerationServing | null }
  | { status: "repairable"; httpStatus: number; studio: LessonStudioBlock }
  | { status: "stopped"; httpStatus: number; code: string | null; studio: LessonStudioBlock | null; problems: Array<{ path: string; rule: string }> };

/**
 * Call ai-svc's `LESSON_STUDIO_V1` branch of `POST /api/ai/generate` through
 * the same authenticated client as every other generation. `studioRequest`
 * is the model's user message, exactly (`{ context, repair? }`); the message
 * digests pin the system and user strings the caller's own builder produced,
 * and ai-svc sends nothing to a model when its own differ (422).
 *
 * Nothing here is logged. The context is instructional text and may carry a
 * de-identified goal line; it goes in the request body and nowhere else.
 */
export async function generateLessonStudioTurn(params: {
  subject: string;
  topic: string;
  gradeTarget: string;
  deliveryLevel: string;
  functioningLevel: string;
  brainContext: Record<string, unknown>;
  curriculumContext?: Record<string, unknown> | null;
  responseLanguage?: string;
  trafficDataClass?: "synthetic";
  /**
   * CC7: `support_context` (SupportContextWire). ai-svc adds its fixed
   * content-exclusion line to `context.supports` when that line is missing,
   * which would change the digested user message; the caller's context
   * already carries the identical line (studioContentExclusionSupport).
   */
  supportContext?: object | null;
  studioRequest: { context: unknown; repair?: { issues: string[] } };
  studioMessageDigests: { system_sha256: string; user_sha256: string };
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<LessonStudioTurn> {
  const timeoutMs = resolveTimeoutMs(
    params.timeoutMs,
    "AI_SVC_STUDIO_GENERATE_TIMEOUT_MS",
    resolveTimeoutMs(undefined, "AI_SVC_GENERATE_TIMEOUT_MS", DEFAULT_AI_GENERATE_TIMEOUT_MS),
  );
  const res = await fetch(`${AI_SVC_URL}/api/ai/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Internal-Auth": INTERNAL_AI_TOKEN },
    signal: buildFetchSignal(timeoutMs, params.signal),
    body: JSON.stringify({
      subject: params.subject,
      topic: params.topic,
      grade_target: params.gradeTarget,
      delivery_level: params.deliveryLevel,
      functioning_level: params.functioningLevel,
      brain_context: params.brainContext,
      content_type: LESSON_STUDIO_CONTENT_TYPE,
      ...(params.curriculumContext ? { curriculum_context: params.curriculumContext } : {}),
      ...(params.trafficDataClass ? { traffic_data_class: params.trafficDataClass } : {}),
      ...(params.responseLanguage ? { response_language: params.responseLanguage } : {}),
      ...(params.supportContext ? { support_context: params.supportContext } : {}),
      studio_request: params.studioRequest,
      studio_message_digests: params.studioMessageDigests,
    }),
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  const body = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  if (res.ok) {
    const serving = (body.serving && typeof body.serving === "object" ? body.serving : {}) as Record<string, unknown>;
    const studio = parseLessonStudioBlock(serving.studio);
    // A 200 without the typed block or the reply text is not an acceptance.
    if (!studio || studio.outcome !== "accepted" || typeof body.content !== "string") {
      return { status: "stopped", httpStatus: res.status, code: "lesson_studio_malformed_acceptance", studio, problems: [] };
    }
    return { status: "accepted", content: body.content, model: typeof body.model === "string" ? body.model : "", studio, serving: parseGenerationServing(body.serving) };
  }
  // FastAPI wraps an HTTPException's detail: `{ detail: { error: { code, studio } } }`
  // for a typed outcome, `{ detail: { error: "<text>", problems } }` for a 422.
  const detail = (body.detail && typeof body.detail === "object" ? body.detail : {}) as Record<string, unknown>;
  const envelope = (detail.error && typeof detail.error === "object" ? detail.error : {}) as Record<string, unknown>;
  const studio = parseLessonStudioBlock(envelope.studio);
  if (res.status === 502 && studio?.repairEligible) return { status: "repairable", httpStatus: res.status, studio };
  const problems = Array.isArray(detail.problems)
    ? detail.problems
        .flatMap((p) => {
          const item = (p ?? {}) as Record<string, unknown>;
          return typeof item.path === "string" && typeof item.rule === "string" ? [{ path: item.path.slice(0, 200), rule: item.rule.slice(0, 80) }] : [];
        })
        .slice(0, 16)
    : [];
  return { status: "stopped", httpStatus: res.status, code: studioStr(envelope.code), studio, problems };
}

/**
 * Serving provenance for one generation, as ai-svc attributed it. The
 * `model` field of the response is an alias and proves nothing about
 * ownership or release eligibility; this is what the gateway reported.
 */
export interface GenerationServing {
  mode: "aivo_self_hosted" | "hosted_fallback";
  deploymentId: string | null;
  artifactDigest: string | null;
  servingStage: string | null;
  cacheHit: boolean;
  /** A fresh inference on a gateway-attributed owned artifact. */
  freshOwnedInference: boolean;
  /** The ai-svc routing receipt, for joining evidence. */
  receiptId: string | null;
  promptVersion: string | null;
  /** Model drafts produced and rejected before the accepted one. */
  rejectedAttempts: number;
  /** teaching_contract | instructional_context | lesson_instruction_contract | legacy_loose_field */
  governance: string | null;
  /** The scope the prompt and the checks both used (content-free). */
  teaching: Record<string, unknown> | null;
}

/** Parse ai-svc's `serving` block; anything unrecognised is null, never guessed. */
export function parseGenerationServing(raw: unknown): GenerationServing | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.mode !== "aivo_self_hosted" && r.mode !== "hosted_fallback") return null;
  const owned = r.mode === "aivo_self_hosted";
  const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
  const artifactDigest = owned ? str(r.artifact_digest) : null;
  const cacheHit = r.cache_hit === true;
  return {
    mode: r.mode,
    // A hosted answer never carries owned deployment or artifact identity.
    deploymentId: owned ? str(r.deployment_id) : null,
    artifactDigest,
    servingStage: owned ? str(r.serving_stage) : null,
    cacheHit,
    // Re-derived, not trusted: owned mode, an artifact identity, no cache.
    freshOwnedInference: owned && artifactDigest !== null && !cacheHit && r.fresh_owned_inference === true,
    receiptId: str(r.receipt_id),
    promptVersion: str(r.prompt_version),
    rejectedAttempts: typeof r.rejected_attempts === "number" && r.rejected_attempts > 0 ? Math.trunc(r.rejected_attempts) : 0,
    governance: str(r.governance),
    teaching: r.teaching && typeof r.teaching === "object" ? (r.teaching as Record<string, unknown>) : null,
  };
}

export async function chatWithTutor(params: {
  tutorSku: string;
  learnerId: string;
  functioningLevel: string;
  brainContext: Record<string, unknown>;
  messages: Array<{ role: string; content: string }>;
  /** K-T3: the lesson's response language, when the caller has one. */
  responseLanguage?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<{
  response: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
}> {
  const timeoutMs = resolveTimeoutMs(
    params.timeoutMs,
    "AI_SVC_CHAT_TIMEOUT_MS",
    DEFAULT_AI_CHAT_TIMEOUT_MS,
  );
  const res = await fetch(`${AI_SVC_URL}/api/ai/tutor/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Internal-Auth": INTERNAL_AI_TOKEN },
    signal: buildFetchSignal(timeoutMs, params.signal),
    body: JSON.stringify({
      tutor_sku: params.tutorSku,
      learner_id: params.learnerId,
      functioning_level: params.functioningLevel,
      brain_context: params.brainContext,
      messages: params.messages,
      ...(params.responseLanguage ? { response_language: params.responseLanguage } : {}),
    }),
  });

  if (!res.ok) {
    throw new Error(`ai-svc tutor chat returned ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  return {
    response: data.response,
    model: data.model,
    promptTokens: data.prompt_tokens,
    completionTokens: data.completion_tokens,
    };
}

const SKU_TO_KEY: Record<string, string> = {
  ADDON_TUTOR_MATH: "nova",
  ADDON_TUTOR_ELA: "sage",
  ADDON_TUTOR_SCIENCE: "spark",
  ADDON_TUTOR_HISTORY: "chrono",
  ADDON_TUTOR_CODING: "pixel",
  ADDON_TUTOR_SPEECH: "echo",
  ADDON_TUTOR_SEL: "harmony",
  ADDON_TUTOR_SOCIAL_STUDIES: "atlas",
  ADDON_TUTOR_ARTS: "cadence",
  ADDON_TUTOR_PE_HEALTH: "vigor",
  ADDON_TUTOR_LANGUAGES: "lingua",
  ADDON_TUTOR_STEM_DESIGN: "forge",
  ADDON_TUTOR_LIFE_SKILLS: "compass",
  ADDON_TUTOR_CREATIVE_WRITING: "muse",
};

export function getSubjectForTutor(tutorSku: string): string {
  const key = SKU_TO_KEY[tutorSku];
  if (key) {
    const tutor = TUTORS[key as keyof typeof TUTORS];
    if (tutor) return tutor.domain;
  }
  return "General";
}

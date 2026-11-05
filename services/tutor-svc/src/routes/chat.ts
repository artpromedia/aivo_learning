import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq, and, desc } from "drizzle-orm";
import { TUTORS } from "@aivo/brand";
import { tutorSessions, learners, resolveLearnerAccess } from "@aivo/db";
import { internalServiceHeaders } from "@aivo/security";
import { createLogger, recordSubjectBrainCall } from "@aivo/observability";
import { resolveTenantIdForLearner } from "../lib/tenant.js";
import {
  checkLearnerSessionAccess,
  meterTutorSessionStart,
  sessionDenialPayload,
} from "../lib/entitlements.js";
import {
  heartbeatUsageForLessonSession,
  completeUsageForLessonSession,
} from "@aivo/entitlement-runtime";
import { isTutorKey } from "@aivo/billing-entitlements";
import { computeTutorXp, computeTutorQuality, type TutorSignals } from "../services/scoring.js";
import { recordEfSessionOutcome } from "../lib/efOutcome.js";
import { emitTutorAudit } from "../lib/audit.js";
import { safeChatFallback } from "../lib/safe-chat-fallback.js";
import { responsibleAiGuardrailsEnabled } from "../lib/responsible-ai-flag.js";
import {
  chatProblems,
  clientAnswerWithholding,
  deriveRung,
  guardChildReply,
  learnerSubmittedAnswer,
  type ChatProblems,
  type ClientAnswerWithholding,
} from "../lib/answer-withholding.js";
import { loadInterestProfileWire } from "../lib/interestLoader.js";
import { fetchBrainContext as fetchBrainState, brainIdentityFrom } from "../lib/brain.js";
import { governedRefusal, resolveGovernedInstructionalContext } from "../lib/instructional-context.js";
import { screenLearnerMessage, type SubjectInstructionalContext } from "@aivo/aivo-intelligence-contracts";
import { loadAuthorizedLearner } from "../lib/scope.js";
import { getActiveCurriculumFocus } from "./curriculum.js";
import {
  fetchCurriculumContext,
  fetchExternalInstructionalFocus,
  selectExternalFocusEntry,
  externalFocusProvenance,
  isAuthoritativeCurriculumContext,
  isBreakDay,
  legacyUploadsFallbackEnabled,
  toCurriculumFocus,
  curriculumProvenanceColumns,
  type ExternalFocusEntry,
} from "../lib/curriculum-context.js";
import { loadDapeProfile } from "../lib/dape.js";
import { getTutorDefinition } from "../modes/registry.js";
import {
  sessionStartSchema,
  sessionBySessionIdMessageSchema,
  sessionBySessionIdCompleteSchema,
  getSessionsByLearnerIdSchema,
  getSessionBySessionIdSchema,
  sessionBySessionIdCoLearnSchema,
} from "./schemas.js";

const logger = createLogger("tutor-svc.chat");

/**
 * Tutor SKU → subject-brain-svc subject key.
 *
 * Sprint C correction: pre-Sprint-C the map sent half the tutors to
 * subjects that didn't exist in subject-brain-svc (`"history"`,
 * `"sel"`, `"art"`, `"other"`) — which caused `fetchSubjectBrain*`
 * to silently return undefined and the LLM to lose its grounding.
 * The keys below match the canonical `Subject` union in
 * `services/subject-brain-svc/src/services/types.ts`.
 */
const TUTOR_SKU_TO_SUBJECT: Record<string, string> = {
  ADDON_TUTOR_MATH: "math",
  ADDON_TUTOR_ELA: "ela",
  ADDON_TUTOR_SCIENCE: "science",
  ADDON_TUTOR_HISTORY: "social_studies",
  ADDON_TUTOR_CODING: "coding",
  ADDON_TUTOR_SPEECH: "speech",
  ADDON_TUTOR_SEL: "social_emotional",
  ADDON_TUTOR_SOCIAL_STUDIES: "social_studies",
  // ADDON_TUTOR_ARTS is `cadence` (music tutor). The visual / writing
  // creative-arts strand is `muse` → ADDON_TUTOR_CREATIVE_WRITING.
  ADDON_TUTOR_ARTS: "music",
  ADDON_TUTOR_PE_HEALTH: "pe_health",
  ADDON_TUTOR_LANGUAGES: "world_language",
  ADDON_TUTOR_STEM_DESIGN: "stem_engineering",
  ADDON_TUTOR_LIFE_SKILLS: "life_skills",
  ADDON_TUTOR_CREATIVE_WRITING: "creative_arts",
};

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`tutor-svc: ${name} must be set in production`);
  return devDefault;
}
const AI_SVC_URL = requireUrl("AI_SVC_URL", "http://localhost:3004");
const BRAIN_SVC_URL = requireUrl("BRAIN_SVC_URL", "http://localhost:3002");

// Shared secret ai-svc requires on /api/ai/* (tutor/chat). Prod fails fast if
// unset so a missing token surfaces at boot, not as a 401 storm.
if (IS_PROD && !process.env.INTERNAL_AI_TOKEN) {
  throw new Error(
    "tutor-svc: INTERNAL_AI_TOKEN must be set in production (shared secret with ai-svc).",
  );
}
const INTERNAL_AI_TOKEN = process.env.INTERNAL_AI_TOKEN || "dev-tutor-svc-internal";

// ---- Sprint 05 adapter: subject-brain context ---------------------------
const SUBJECT_BRAIN_SVC_URL = process.env.SUBJECT_BRAIN_SVC_URL ?? "http://localhost:3064";

function advancedContentGeneratorsEnabled(): boolean {
  const raw = process.env.AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS;
  if (!raw) return false;
  const v = String(raw).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

async function fetchSubjectBrainContextForChat(input: {
  learnerId: string;
  subject: string;
  topic?: string;
  brainContext: Record<string, unknown>;
  functioningLevel?: string;
  /** Activates learner-specific misconception hypothesis wiring downstream. */
  tenantId?: string;
}): Promise<Record<string, unknown> | undefined> {
  if (!advancedContentGeneratorsEnabled()) return undefined;
  if (!input.subject) {
    recordSubjectBrainCall("unknown", "miss_no_subject", { learnerId: input.learnerId });
    return undefined;
  }
  try {
    // subject-brain-svc's enterprise auth hook requires the platform service
    // identity headers; the bare content-type call 401'd on every request
    // (Day-One audit, gap-ledger row 3).
    const res = await fetch(`${SUBJECT_BRAIN_SVC_URL}/api/subject-brain/context`, {
      method: "POST",
      headers: internalServiceHeaders({
        serviceName: "tutor-svc",
        audience: "subject-brain-svc",
        ...(input.tenantId ? { tenantId: input.tenantId } : {}),
      }),
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      recordSubjectBrainCall(input.subject, "miss_error", {
        learnerId: input.learnerId,
        reason: `http_${res.status}`,
      });
      return undefined;
    }
    const json = (await res.json()) as Record<string, unknown>;
    recordSubjectBrainCall(input.subject, "ok", { learnerId: input.learnerId });
    return json;
  } catch (err) {
    recordSubjectBrainCall(input.subject, "miss_error", {
      learnerId: input.learnerId,
      reason: err instanceof Error ? err.message : String(err),
    });
    return undefined;
  }
}

// ---- Sprint 10 adapter: responsible-AI evaluation in tutor chat ---------
const RESPONSIBLE_AI_SVC_URL = process.env.RESPONSIBLE_AI_SVC_URL ?? "http://localhost:3071";

/**
 * SEC-3 (red team 2026-11-04): guardrails are ON unless explicitly off
 * (lib/responsible-ai-flag.ts), and an UNREACHABLE evaluator is reported as
 * `unavailable` — the caller then serves the safe line instead of the
 * unevaluated reply (it used to read as "no result" and serve it).
 */
type ChatRaiOutcome =
  | { outcome: "not_applicable" }
  | { outcome: "unavailable" }
  | { outcome: "evaluated"; allowed: boolean; severity: string; recommendedAction: string };

async function evaluateResponsibleAiChat(input: {
  learnerId: string;
  inputSummary: string;
  output: unknown;
  functioningLevel?: string;
}): Promise<ChatRaiOutcome> {
  if (!responsibleAiGuardrailsEnabled()) return { outcome: "not_applicable" };
  // Sprint G: production runs `block` so a confirmed prompt-injection
  // or profile-adherence violation actually stops the output. Non-prod
  // stays on `warn` so authors see violations without blocking dev
  // workflows.
  const policyMode = process.env.NODE_ENV === "production" ? "block" : "warn";
  try {
    const res = await fetch(`${RESPONSIBLE_AI_SVC_URL}/api/responsible-ai/evaluate`, {
      method: "POST",
      // BX07: /evaluate requires x-service-token (responsible-ai-svc
      // require-service-token.ts). The bare content-type call 401'd on every
      // request, so the "enforced" verdict below never actually arrived.
      headers: internalServiceHeaders({
        serviceName: "tutor-svc",
        audience: "responsible-ai-svc",
      }),
      body: JSON.stringify({
        learnerId: input.learnerId,
        contextType: "chat",
        inputSummary: input.inputSummary,
        output: input.output,
        learnerProfileSummary: input.functioningLevel
          ? { functioningLevel: input.functioningLevel }
          : undefined,
        policyMode,
      }),
    });
    if (!res.ok) return { outcome: "unavailable" };
    const data = (await res.json()) as { allowed?: unknown; severity?: string; recommendedAction?: string };
    if (typeof data?.allowed !== "boolean") return { outcome: "unavailable" };
    return {
      outcome: "evaluated",
      allowed: data.allowed,
      severity: String(data.severity ?? "none"),
      recommendedAction: String(data.recommendedAction ?? (data.allowed ? "allow" : "block")),
    };
  } catch {
    return { outcome: "unavailable" };
  }
}

export const TUTOR_SKU_TO_KEY: Record<string, string> = {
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

const TUTOR_NAME_MAP: Record<string, string> = {};
for (const [sku, key] of Object.entries(TUTOR_SKU_TO_KEY)) {
  const tutor = TUTORS[key as keyof typeof TUTORS];
  if (tutor) TUTOR_NAME_MAP[sku] = tutor.name;
}

// Delegates to the shared brain helper (authenticated + shape-normalized).
// The old inline version sent no service token (→401) and read `data.state`
// (brain-svc returns fields at the top level), so it always returned `{}`.
async function fetchBrainContext(learnerId: string): Promise<Record<string, unknown>> {
  return fetchBrainState(learnerId);
}

/**
 * BX07 — the tutor chat's server-known problems.
 *
 * A free-form tutor chat session (`/api/tutor/session/*`) stores no item or
 * key, so the problems come from the stored transcript alone (with the
 * child's new turn already pushed): the open problems that turns of either
 * role posed, each one simple expression the shared validator derives a key
 * from — never a safety line, a ladder line or a worked example, never a
 * tutor's hint in place of an older open problem, and never one the child
 * has since solved (chatProblems). `current` is sent to ai-svc and sets the
 * rung and the ladder; the reply is ALSO judged against the child's latest
 * message and the `others`, so an older problem never hides a leak of the
 * child's actual ask. Without it a worn-down follow-up ("just tell me the
 * answer") was judged only against itself and "6×7 is 42" passed. The key
 * itself is never stored or sent: `expected_answer` stays null and the
 * validator derives it from `text`. A `current_problem` never comes from the
 * client; one that rode in on a stored brain-context copy is dropped so only
 * server code can ever set one. No current problem (nothing open) → the
 * validator falls back to the learner's latest message, the same rule
 * ai-svc applies.
 */
function serverChatProblems(messages: unknown[]): ChatProblems {
  return chatProblems(messages);
}

/** BX07: assistant turns already served in this chat (stored transcript). */
function chatHintCount(messages: unknown[]): number {
  let n = 0;
  for (const m of messages) {
    const row = m as { role?: unknown; safetyRoute?: unknown } | null;
    if (row?.role === "assistant" && row.safetyRoute !== true) n += 1;
  }
  return n;
}

export function registerChatRoutes(app: FastifyInstance, db: any) {
  // Resolve a possibly-ambiguous id (could be a learners.id OR a users.id
  // belonging to a LEARNER-role user, especially during admin
  // impersonation) into the canonical learners.id. Falls back to the
  // original value if no match found so existing 4xx error paths still
  // surface a sensible response.
  async function resolveLearnerId(rawId: string): Promise<string> {
    if (!rawId) return rawId;
    try {
      const byId = await db
        .select({ id: learners.id })
        .from(learners)
        .where(eq(learners.id, rawId))
        .limit(1);
      if (byId[0]?.id) return byId[0].id;
      const byUserId = await db
        .select({ id: learners.id })
        .from(learners)
        .where(eq(learners.userId, rawId))
        .limit(1);
      if (byUserId[0]?.id) return byUserId[0].id;
    } catch (err) {
      logger.error("resolveLearnerId failed (non-blocking)", { err: String(err) });
    }
    return rawId;
  }

  app.post("/api/tutor/session/start", { schema: sessionStartSchema }, async (request, reply) => {
    const { learnerId: rawLearnerId, tutorSku, sessionType } = request.body as any;
    if (!rawLearnerId || !tutorSku) {
      return reply.code(400).send({ error: "learnerId and tutorSku required" });
    }
    const learnerId = await resolveLearnerId(rawLearnerId);

    // Ownership gate: a learner/parent caller can only start a session on
    // their own learner; service tokens, teachers, and admins still pass.
    const authedLearner = await loadAuthorizedLearner(db, request, reply, learnerId);
    if (!authedLearner) return;

    const tutorKey = TUTOR_SKU_TO_KEY[tutorSku];
    const tutorDefinition = tutorKey ? getTutorDefinition(tutorKey) : undefined;
    if (!tutorDefinition || !tutorDefinition.capabilities.includes("agentic_guidance")) {
      return reply.code(400).send({ error: "Tutor does not support agentic domain guidance" });
    }

    const tutorName = TUTOR_NAME_MAP[tutorSku] || "Tutor";
    const brainContext = await fetchBrainContext(learnerId);
    brainContext.tutor_domain = {
      tutorKey,
      subjects: tutorDefinition.subjects,
      gradeBands: tutorDefinition.gradeBands.filter((band) => band !== "ADULT"),
      skillGraphRefs: tutorDefinition.skillGraphRefs,
      coverageMatrix: tutorDefinition.coverageMatrix,
      guidancePolicy: {
        allowOpenEndedGuidance: true,
        allowScaffoldGuidance: true,
        allowScaffoldAssessment: false,
      },
    };
    const functioningLevel = (brainContext as any).functioning_level_profile?.level || "STANDARD";

    // GEN-ED Phase 7: the shared brain-svc resolver decides the curriculum
    // (source precedence: published district/school/teacher assignment wins
    // over a stale upload). The legacy curriculum_uploads read survives only
    // as the fallback when the resolver is unreachable or itself degraded —
    // and only while AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK stays on (WS4:
    // the same flag retires the resolver's internal legacy tier).
    const subject = TUTOR_SKU_TO_SUBJECT[tutorSku];
    let curriculumContext: Record<string, unknown> | null = null;
    let externalFocusEntry: ExternalFocusEntry | null = null;
    if (subject) {
      curriculumContext = await fetchCurriculumContext(learnerId, subject);
      if (isAuthoritativeCurriculumContext(curriculumContext)) {
        const focus = toCurriculumFocus(curriculumContext);
        // WS4 overlay parity: an APPROVED external classwork item may
        // PRIORITIZE practice — it is noted in the summary line and the
        // session provenance, never a replacement for the published
        // objective (title/topics/standards stay resolver truth). BX08: never
        // on a break day — the break serves the next term's preview, not this
        // term's classwork (learning-svc's and the Lesson Shell's rule).
        externalFocusEntry = isBreakDay(curriculumContext)
          ? null
          : selectExternalFocusEntry(await fetchExternalInstructionalFocus(learnerId, subject));
        if (externalFocusEntry?.item) {
          const focusLine = `Assigned classwork to prioritize: ${externalFocusEntry.item.title}`;
          focus.summary =
            typeof focus.summary === "string" && focus.summary
              ? `${focusLine}\n${focus.summary}`
              : focusLine;
        }
        (brainContext as any).curriculum_focus = focus;
      } else if (legacyUploadsFallbackEnabled()) {
        try {
          const focus = await getActiveCurriculumFocus(db, learnerId, subject);
          if (focus) {
            (brainContext as any).curriculum_focus = focus;
            logger.info("tutor_legacy_curriculum_focus_used", {
              learnerId,
              subject,
              surface: "chat_session_start",
            });
          }
        } catch (err) {
          logger.error("Failed to load curriculum focus (non-blocking)", { err: String(err) });
        }
      }
    }

    // Vigor (PE & Health) is the only tutor that branches on DAPE. Loading
    // the profile for every other tutor would be wasted DB work.
    if (TUTOR_SKU_TO_KEY[tutorSku] === "vigor") {
      try {
        const dapeProfile = await loadDapeProfile(db, learnerId);
        if (dapeProfile.active) (brainContext as any).dape_profile = dapeProfile;
      } catch (err) {
        logger.error("Failed to load DAPE profile (non-blocking)", { err: String(err) });
      }
    }

    const tenantId = await resolveTenantIdForLearner(request, db, learnerId);
    if (!tenantId) {
      return reply.code(400).send({ error: "Unable to resolve tenantId for learner" });
    }

    // Service-to-service callers (homework, co-learn, etc.) bypass the
    // entitlement gate; only learner/parent-initiated session starts are
    // checked. Service callers carry x-service-token and surface as
    // `role: "service"` from the auth hook.
    //
    // The gate is PER-LEARNER: it resolves the learner's effective plan
    // (assignment → tenant subscription → Free) and the weekly usage
    // ledger, so a Free learner gets exactly Sage + Nova within the pooled
    // 60-minute week — no subscription row required.
    const canonicalTutorKey = isTutorKey(tutorKey) ? tutorKey : null;
    let gate: Awaited<ReturnType<typeof checkLearnerSessionAccess>> = null;
    if ((request as any).auth?.role !== "service" && canonicalTutorKey) {
      gate = await checkLearnerSessionAccess({
        db,
        learnerId,
        tenantId,
        tutorKey: canonicalTutorKey,
      });
      if (gate && !gate.access.allowed) {
        return (reply as any).code(403).send(sessionDenialPayload(gate.access));
      }
    }

    // GEN-ED Phase 7 (migration 0182): which resolved curriculum this
    // session taught from. Only stamped when a subject mapping exists —
    // an unmapped SKU never consulted the resolver, so its columns stay
    // at their honest defaults instead of a fabricated degradation. The
    // WS4 external-focus overlay rides inside the provenance blob.
    const provenanceColumns = subject ? curriculumProvenanceColumns(curriculumContext) : null;
    if (provenanceColumns && externalFocusEntry) {
      provenanceColumns.curriculumProvenance = {
        ...provenanceColumns.curriculumProvenance,
        externalFocus: externalFocusProvenance(externalFocusEntry),
      };
    }

    const [session] = await db
      .insert(tutorSessions)
      .values({
        tenantId,
        learnerId,
        tutorSku,
        tutorName,
        sessionType: sessionType || "standard",
        functioningLevel,
        brainContext,
        // AIVO-P1-11: typed, queryable revision provenance — which approved
        // brain/profile revision this session's adaptation came from (all-null
        // when the tutor ran degraded, never fabricated).
        ...brainIdentityFrom(brainContext),
        ...(provenanceColumns ?? {}),
        messages: [],
      })
      .returning();

    // Meter usage-limited (Free) learners: reserve a chunk of the weekly
    // pool tied to this session. Message turns heartbeat it; completion
    // reconciles and releases the remainder.
    let usage: Awaited<ReturnType<typeof meterTutorSessionStart>> = null;
    if (gate?.access.allowed && gate.access.usageLimited && canonicalTutorKey) {
      try {
        usage = await meterTutorSessionStart({
          db,
          learnerId,
          tenantId,
          gate,
          tutorKey: canonicalTutorKey,
          sessionId: session.id,
          sourcePlatform: "learner_app",
        });
      } catch (err) {
        logger.error("Tutor usage reservation failed (non-blocking)", { err: String(err) });
      }
    }

    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_SESSION_STARTED",
      tenantId,
      learnerId,
      sessionId: session.id,
      details: { tutorSku, tutorName, sessionType: sessionType || "standard", functioningLevel },
    });

    return {
      sessionId: session.id,
      tutorName,
      functioningLevel,
      ...(usage ? { usage } : {}),
    };
  });

  app.post(
    "/api/tutor/session/:sessionId/message",
    { schema: sessionBySessionIdMessageSchema },
    async (request, reply) => {
      const { sessionId } = request.params as any;
      const { message, locale } = request.body as any;
      if (!message) return reply.code(400).send({ error: "message required" });

      const [session] = await db
        .select()
        .from(tutorSessions)
        .where(eq(tutorSessions.id, sessionId));
      if (!session) return reply.code(404).send({ error: "Session not found" });

      // Re-anchor to learner ownership: the session row carries the learnerId,
      // but the caller must still own it (parent/learner/teacher/admin/service).
      const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
      if (!authedLearner) return;

      const existingMessages = (session.messages as any[]) || [];
      existingMessages.push({
        role: "user",
        content: message,
        timestamp: new Date().toISOString(),
      });

      // Learner safety route (shared with the in-lesson chat and homework
      // helper): before any curriculum, brain or model call — the
      // deterministic safe line is reachable whatever else is down. The
      // caller (web BFF) records the escalation with the safety notifier.
      const safety = screenLearnerMessage(message);
      if (safety.route === "safety_route") {
        existingMessages.push({ role: "assistant", content: safety.reply, timestamp: new Date().toISOString(), safetyRoute: true });
        try {
          await db.update(tutorSessions).set({ messages: existingMessages }).where(eq(tutorSessions.id, sessionId));
        } catch (err) {
          logger.error("tutor chat safety-route transcript write failed (reply still served)", { err: String(err), sessionId });
        }
        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_SAFETY_ROUTE_SERVED",
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          sessionId,
          details: { channel: "tutor_chat", policy: safety.version },
        }).catch(() => undefined);
        return { response: safety.reply, safetyRoute: true, learnerId: session.learnerId, messageCount: existingMessages.length };
      }

      const chatMessages = existingMessages.map((m: any) => ({ role: m.role, content: m.content }));

      const liveBrainContext: Record<string, unknown> = {
        ...((session.brainContext as any) || {}),
      };
      // BX07: only server code sets the current problem (see serverChatProblems).
      delete liveBrainContext.current_problem;
      const transcriptProblems = serverChatProblems(existingMessages);
      const currentProblem = transcriptProblems.current;
      if (currentProblem) liveBrainContext.current_problem = currentProblem;
      // BX07 (d): scored interests for the prompt's optional themes block,
      // from the learner's own stored signals (absent when unreadable).
      const interestProfile = await loadInterestProfileWire(db, session.learnerId);
      if (interestProfile) liveBrainContext.interest_profile = interestProfile;
      // Server-tracked ladder state for ai-svc's withholding loop.
      const hintCount = chatHintCount(existingMessages);
      const rung = deriveRung({
        hintCount,
        learnerSubmittedAnswer: learnerSubmittedAnswer(String(message), {
          expectedAnswer: currentProblem?.expected_answer ?? null,
          problemText: currentProblem?.text ?? null,
          choices: currentProblem?.choices ?? null,
        }),
      });
      const liveSubject = TUTOR_SKU_TO_SUBJECT[session.tutorSku as string];
      if (liveSubject) {
        // GEN-ED Phase 7: resolver-first refresh; legacy upload read only
        // when the resolver is unreachable or degraded (same as session
        // start) and the WS4 legacy-fallback flag is still on.
        const liveContext = await fetchCurriculumContext(session.learnerId, liveSubject);
        if (isAuthoritativeCurriculumContext(liveContext)) {
          const refreshedFocus = toCurriculumFocus(liveContext);
          // R07: re-apply the classwork overlay on EVERY refresh — the
          // pre-fix rebuild dropped it after the first turn, so chat lost
          // its class context mid-conversation. Re-SELECTING (never caching
          // the start-time entry) also revalidates source access each turn:
          // an item withdrawn since the last message stops steering. BX08:
          // never on a break day (same rule as session start).
          const refreshedEntry = isBreakDay(liveContext)
            ? null
            : selectExternalFocusEntry(
                await fetchExternalInstructionalFocus(session.learnerId, liveSubject),
              );
          if (refreshedEntry?.item) {
            const focusLine = `Assigned classwork to prioritize: ${refreshedEntry.item.title}`;
            refreshedFocus.summary =
              typeof refreshedFocus.summary === "string" && refreshedFocus.summary
                ? `${focusLine}\n${refreshedFocus.summary}`
                : focusLine;
          }
          liveBrainContext.curriculum_focus = refreshedFocus;
        } else if (legacyUploadsFallbackEnabled()) {
          try {
            const focus = await getActiveCurriculumFocus(db, session.learnerId, liveSubject);
            if (focus) {
              liveBrainContext.curriculum_focus = focus;
              logger.info("tutor_legacy_curriculum_focus_used", {
                learnerId: session.learnerId,
                subject: liveSubject,
                surface: "chat_message",
              });
            }
          } catch (err) {
            logger.error("Failed to refresh curriculum focus (non-blocking)", { err: String(err) });
          }
        }
      }

      // Sprint 05: enrich brain context with subject-brain context when flag is on.
      if (liveSubject) {
        const subjectBrain = await fetchSubjectBrainContextForChat({
          learnerId: session.learnerId,
          tenantId: session.tenantId ?? undefined,
          subject: liveSubject,
          topic:
            typeof (liveBrainContext as { curriculum_focus?: { topic?: unknown } }).curriculum_focus
              ?.topic === "string"
              ? ((liveBrainContext as { curriculum_focus?: { topic?: string } }).curriculum_focus
                  ?.topic as string)
              : undefined,
          brainContext: liveBrainContext,
          functioningLevel: (session.functioningLevel as string | undefined) ?? "STANDARD",
        });
        if (subjectBrain) {
          liveBrainContext.subjectBrain = subjectBrain;
        }
      }

      // Four-area Discovery P04: re-resolve the per-subject instructional
      // context on EVERY message (scoped to the LEARNER's tenant, never a caller
      // claim) so a mid-session profile change applies and a context never
      // crosses tenants. We keep sending brain_context for compatibility and
      // ADD instructional_context; a resolver failure degrades to omitting it,
      // never a guessed grade.
      let instructionalContext: SubjectInstructionalContext | undefined;
      if (liveSubject && session.tenantId) {
        // Same governed-profile outcomes as the lesson shell: withdrawn
        // authority stops new processing; an unreadable profile is a
        // recoverable refusal — never a reply planned without the learner's
        // required accommodations.
        const governed = await resolveGovernedInstructionalContext(db, {
          tenantId: session.tenantId as string,
          learnerId: session.learnerId,
          subject: liveSubject,
        });
        if (governed.status !== "governed") {
          await db.update(tutorSessions).set({ messages: existingMessages }).where(eq(tutorSessions.id, sessionId)).catch(() => undefined);
          const r = governedRefusal(governed);
          return reply.code(r.status).send(r.body);
        }
        instructionalContext = governed.context;
      }

      try {
        const res = await fetch(`${AI_SVC_URL}/api/ai/tutor/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Internal-Auth": INTERNAL_AI_TOKEN },
          body: JSON.stringify({
            tutor_sku: session.tutorSku,
            learner_id: session.learnerId,
            functioning_level: session.functioningLevel || "STANDARD",
            brain_context: liveBrainContext,
            instructional_context: instructionalContext,
            messages: chatMessages,
            locale: typeof locale === "string" && locale ? locale : undefined,
            // BX07 contract item 3.
            rung,
            hint_count: hintCount,
          }),
        });

        if (!res.ok) {
          throw new Error(`ai-svc returned ${res.status}`);
        }

        const data = await res.json();

        // Responsible-AI evaluation. A `allowed: false` verdict is ENFORCED:
        // the flagged reply is replaced with the deterministic safe line
        // before it is persisted or returned — logging a warning while still
        // serving the output made the block verdict advisory. (ai-svc's own
        // quality gate has already screened safety/PII; this is the
        // independent policy-level verdict on top.)
        const raiResult = await evaluateResponsibleAiChat({
          learnerId: session.learnerId,
          inputSummary: message,
          output: data.response,
          functioningLevel: (session.functioningLevel as string | undefined) ?? "STANDARD",
        });
        let raiBlocked = false;
        if (raiResult.outcome === "evaluated" && !raiResult.allowed) {
          raiBlocked = true;
          logger.warn("responsible-AI blocked tutor chat reply", {
            sessionId,
            severity: raiResult.severity,
            recommendedAction: raiResult.recommendedAction,
          });
          data.response = safeChatFallback(typeof locale === "string" ? locale : undefined);
        } else if (raiResult.outcome === "unavailable") {
          // SEC-3 fail closed: guardrails are on but no verdict arrived —
          // never serve the unevaluated reply to a learner.
          raiBlocked = true;
          logger.warn("responsible-AI unavailable — tutor chat reply withheld (fail closed)", { sessionId });
          data.response = safeChatFallback(typeof locale === "string" ? locale : undefined);
        }
        if (data.gated === true || data.quality_gate_passed === false) {
          logger.warn("ai-svc quality gate intervened on tutor chat reply", {
            sessionId,
            gated: data.gated === true,
          });
        }

        // BX07: defense-in-depth answer-withholding/1 on the final text —
        // regardless of flags and of what ai-svc reported — against the
        // transcript's current problem (serverChatProblems; with none open,
        // the learner's latest message), then the latest message and the
        // other open problems too. The latest message is always the learner
        // text. tutor-svc never regenerates: a failing reply becomes the
        // deterministic ladder step.
        const guard = guardChildReply(String(data.response ?? ""), {
          surface: "tutor_chat",
          expectedAnswer: currentProblem?.expected_answer ?? null,
          problemText: currentProblem?.text ?? String(message),
          rung,
          choices: currentProblem?.choices ?? null,
          learnerText: String(message),
          alsoProblemTexts: [String(message), ...transcriptProblems.others],
          locale: typeof locale === "string" && locale ? locale : null,
        });
        if (guard.outcome === "block") {
          logger.warn("answer-withholding replaced the tutor chat reply with the ladder step", {
            sessionId,
            codes: guard.verdict.codes,
            rung,
          });
          data.response = guard.text;
        }
        const answerWithholding: ClientAnswerWithholding = clientAnswerWithholding(
          data.answer_withholding,
          guard,
        );

        existingMessages.push({
          role: "assistant",
          content: data.response,
          timestamp: new Date().toISOString(),
          answerWithholding,
        });

        await db
          .update(tutorSessions)
          .set({
            messages: existingMessages,
          })
          .where(eq(tutorSessions.id, sessionId));

        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_MESSAGE_SENT",
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          sessionId,
          details: {
            messageCount: existingMessages.length,
            model: data.model,
            ...(raiBlocked ? { raiBlocked: true } : {}),
            ...(raiResult.outcome === "unavailable" ? { raiUnavailable: true } : {}),
            ...(data.gated === true ? { aiSvcGated: true } : {}),
            answerWithholding: answerWithholding.outcome,
          },
        });

        // Server-side usage heartbeat for metered (Free) sessions: commit
        // the elapsed time since the previous turn against the weekly pool.
        // When the pool runs dry the usage session closes and the response
        // carries `usage.exhausted` so the client ends the chat gently.
        let usage:
          | { remainingSeconds: number | null; warningLevel?: string; exhausted?: boolean }
          | undefined;
        try {
          const beat = await heartbeatUsageForLessonSession(db, {
            lessonSessionId: sessionId,
            expectedLearnerId: session.learnerId,
          });
          if (beat?.ok && !beat.duplicate) {
            usage = {
              remainingSeconds: beat.remainingSeconds ?? null,
              warningLevel: beat.warningLevel,
              exhausted: beat.exhausted,
            };
          }
        } catch (err) {
          logger.error("Tutor usage heartbeat failed (non-blocking)", { err: String(err) });
        }

        return {
          response: data.response,
          model: guard.outcome === "block" ? "deterministic" : data.model,
          messageCount: existingMessages.length,
          // BX07 contract item 6 (camelCase, like the rest of this response).
          answerWithholding,
          ...(usage ? { usage } : {}),
        };
      } catch (err: any) {
        return reply.code(503).send({ error: "Tutor chat failed", detail: err.message });
      }
    },
  );

  app.post(
    "/api/tutor/session/:sessionId/complete",
    { schema: sessionBySessionIdCompleteSchema },
    async (request, reply) => {
      const { sessionId } = request.params as any;
      const body = (request.body as any) || {};
      // BX07 / mirror of homework HW-04: client `masteryUpdates` and
      // `xpEarned` are NOT authority. They were persisted verbatim (and the
      // client XP overrode the computed XP), so a client could write any
      // mastery it liked. Mastery comes only from server-graded attempts
      // through the canonical evidence paths (learning-svc lesson shell /
      // mastery-svc observations); a free tutor chat records none, so the
      // stored blob stays the backward-compatible empty object and the
      // mastery signal into XP is 0. Readers of tutor_sessions.mastery_updates
      // (GET /api/tutor/sessions*, learning-svc export fields) only
      // serialize it, so `{}` keeps their shape.
      const clientMasteryIgnored =
        body.masteryUpdates !== undefined || body.xpEarned !== undefined;

      const [session] = await db
        .select()
        .from(tutorSessions)
        .where(eq(tutorSessions.id, sessionId));
      if (!session) return reply.code(404).send({ error: "Session not found" });

      const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
      if (!authedLearner) return;

      const messages = (session.messages as any[]) || [];
      const durationSeconds = Math.floor((Date.now() - session.startedAt.getTime()) / 1000);

      const masteryUpdates: Record<string, number> = {};
      const masteryDelta = 0;

      const signals: TutorSignals = {
        durationSeconds,
        functioningLevel: session.functioningLevel || "STANDARD",
        messageCount: messages.length,
        beatsCompleted: body.beatsCompleted,
        beatsTotal: body.beatsTotal,
        correctAnswers: body.correctAnswers,
        attemptedAnswers: body.attemptedAnswers,
        engagementBeats: body.engagementBeats,
        breaksUsed: body.breaksUsed,
        masteryDelta,
      };
      const computedXp = computeTutorXp(signals);
      const completionQuality = computeTutorQuality(signals);
      const finalXp = computedXp;

      await db
        .update(tutorSessions)
        .set({
          masteryUpdates,
          xpEarned: finalXp,
          durationSeconds,
          completedAt: new Date(),
          completionQuality,
        })
        .where(eq(tutorSessions.id, sessionId));

      // Reconcile the weekly usage ledger for metered (Free) sessions:
      // commit any un-heartbeated tail (capped by the reservation) and
      // release the unused hold.
      try {
        await completeUsageForLessonSession(db, {
          lessonSessionId: sessionId,
          finalActiveSeconds: durationSeconds,
          expectedLearnerId: session.learnerId,
        });
      } catch (err) {
        logger.error("Tutor usage completion failed (non-blocking)", { err: String(err) });
      }

      // EF ledger: record this completed session into `ef_session_outcomes`
      // so the best-window query and the parent "what's working" dashboard
      // have live data. Previously the ledger was only writable via the
      // standalone POST /api/ef/session-outcome endpoint, which no live
      // session ever called — so the dashboard had nothing to read. This is
      // best-effort: a ledger failure must never fail session completion.
      try {
        const attempted =
          typeof body.attemptedAnswers === "number" ? body.attemptedAnswers : 0;
        const correct = typeof body.correctAnswers === "number" ? body.correctAnswers : 0;
        // Accuracy from explicit answer counts when available; otherwise fall
        // back to the computed completion-quality score (both are 0..1).
        const accuracy =
          attempted > 0
            ? correct / attempted
            : typeof completionQuality === "number"
              ? completionQuality
              : 0;
        // Frustration proxy: how often the learner needed a break relative to
        // the beats attempted. Only real breaks count — we do not fabricate a
        // frustration signal when none was reported.
        const beatsTotal =
          typeof body.beatsTotal === "number" && body.beatsTotal > 0
            ? body.beatsTotal
            : signals.messageCount;
        const breaksUsed = typeof body.breaksUsed === "number" ? body.breaksUsed : 0;
        const frustrationRate = beatsTotal > 0 ? breaksUsed / beatsTotal : 0;
        // Preferred modality from the brain context, if it exposes one in the
        // EF modality vocabulary; otherwise the caller may pass an explicit
        // modality, else null.
        const brainCtx = (session.brainContext as any) || {};
        const brainModality =
          brainCtx.preferred_modality ??
          (Array.isArray(brainCtx.modality_fit) ? brainCtx.modality_fit[0]?.modality : undefined);

        await recordEfSessionOutcome(db, {
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          startedAt: session.startedAt,
          localHour: typeof body.localHour === "number" ? body.localHour : null,
          subject: body.subject ?? session.tutorName ?? null,
          modality: body.modality ?? brainModality ?? null,
          accuracy,
          frustrationRate,
          attentionMinutes: Math.round(durationSeconds / 60),
        });
      } catch (err: any) {
        request.log?.warn?.(
          { err: String(err?.message ?? err), sessionId, learnerId: session.learnerId },
          "ef session-outcome ledger write failed (non-fatal)",
        );
      }

      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_SESSION_COMPLETED",
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        sessionId,
        details: {
          durationSeconds,
          xpEarned: finalXp,
          completionQuality,
          masteryDelta,
          ...(clientMasteryIgnored ? { clientMasteryIgnored: true } : {}),
        },
      });

      return {
        status: "completed",
        sessionId,
        durationSeconds,
        xpEarned: finalXp,
        completionQuality,
      };
    },
  );

  app.get(
    "/api/tutor/sessions/:learnerId",
    { schema: getSessionsByLearnerIdSchema },
    async (request, reply) => {
      const { learnerId } = request.params as any;
      const authedLearner = await loadAuthorizedLearner(db, request, reply, learnerId);
      if (!authedLearner) return;
      const sessions = await db
        .select()
        .from(tutorSessions)
        .where(eq(tutorSessions.learnerId, learnerId))
        .orderBy(desc(tutorSessions.startedAt))
        .limit(20);
      return sessions;
    },
  );

  app.get(
    "/api/tutor/session/:sessionId",
    { schema: getSessionBySessionIdSchema },
    async (request, reply) => {
      const { sessionId } = request.params as any;
      const [session] = await db
        .select()
        .from(tutorSessions)
        .where(eq(tutorSessions.id, sessionId));
      if (!session) return reply.code(404).send({ error: "Session not found" });
      const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
      if (!authedLearner) return;
      return session;
    },
  );

  app.post(
    "/api/tutor/session/:sessionId/co-learn",
    { schema: sessionBySessionIdCoLearnSchema },
    async (request, reply) => {
      const { sessionId } = request.params as any;
      // The joining adult is the VERIFIED caller, never a body field. A body
      // parentId is accepted only as a legacy echo of the caller's own id.
      const auth = (request as any).auth as { sub?: string; role?: string; tenantId?: string } | undefined;
      const bodyParentId = (request.body as any)?.parentId;
      // 401/403 are sent like loadAuthorizedLearner sends them (the route schema
      // lists only 200/400/404).
      const deny = reply as FastifyReply;
      if (!auth?.sub) return deny.code(401).send({ error: "Unauthorized" });
      if (auth.role === "LEARNER" || auth.role === "service") {
        return deny.code(403).send({ error: "Forbidden", code: "adult_token_required" });
      }
      if (bodyParentId !== undefined && bodyParentId !== auth.sub) {
        return deny.code(403).send({ error: "Forbidden", code: "parent_id_mismatch" });
      }

      const [session] = await db
        .select()
        .from(tutorSessions)
        .where(eq(tutorSessions.id, sessionId));
      if (!session) return reply.code(404).send({ error: "Session not found" });

      const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
      if (!authedLearner) return;
      const decision = await resolveLearnerAccess(db, {
        actorId: auth.sub,
        actorRole: typeof auth.role === "string" ? auth.role.toLowerCase() : undefined,
        actorTenantId: auth.tenantId,
        learnerId: session.learnerId,
      });
      if (!decision.allow || !decision.relationships.some((r) => r === "guardian" || r === "caregiver")) {
        return deny.code(403).send({ error: "Forbidden", code: "guardian_or_caregiver_required" });
      }
      const parentId = auth.sub;

      await db
        .update(tutorSessions)
        .set({
          // An agent lesson keeps its session type: overwriting it breaks the
          // turn/orchestrator/plan routes that require "agent_lesson".
          ...(session.sessionType === "agent_lesson" ? {} : { sessionType: "co-learning" }),
          brainContext: {
            ...((session.brainContext as any) || {}),
            coLearning: {
              parentId,
              joinedAt: new Date().toISOString(),
              active: true,
            },
          },
        })
        .where(eq(tutorSessions.id, sessionId));

      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_SESSION_CO_LEARN_ACTIVATED",
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        sessionId,
        details: { parentId },
      });

      return {
        status: "co-learning_activated",
        sessionId,
        parentId,
        // Live coaching (adult-only cues, recorded help, debrief) is served by
        // the canonical co-learning owner bound to the learner's lesson session.
        canonical: { route: "POST /api/learning/co-learning/sessions", contract: "co-learning/v1" },
        message:
          "Parent has joined the session. Live coaching cues are available through the co-learning lesson view.",
      };
    },
  );
}

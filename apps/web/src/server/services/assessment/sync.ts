/**
 * Web → assessment-svc canonical delivery, ROLE-AWARE (ADR 0009 §3).
 *
 * v1 of this bridge posted EVERY role's answers to /api/assessments/parent —
 * teacher/therapist submissions were 403'd and silently dropped, and caregiver
 * attribution was destroyed at the endpoint boundary. v2 routes by the actual
 * respondent role and preserves attribution end-to-end:
 *
 *   parent / caregiver → POST /api/assessments/parent   (submitterRelationship set)
 *   teacher            → POST /api/assessments/teacher
 *   therapist          → POST /api/assessments/therapist
 *
 * Delivery is invoked by the transactional outbox worker (./outbox), NOT by
 * section saves: local drafts never depend on the service being reachable,
 * and every delivery carries `clientAssessmentId` so retries are idempotent
 * server-side. This module never throws — it returns a typed result the
 * outbox uses to schedule retries; failures are recorded, not swallowed.
 */
import { serviceBaseUrl } from "@/lib/services/registry";
import { mintServiceToken } from "@/lib/services/auth";
import type { SessionData } from "@/lib/auth/session";
import {
  THERAPY_DISCIPLINE_CANONICAL,
  type AssessorRole,
} from "@/lib/assessment/constructs";

export interface DeliveryResult {
  delivered: boolean;
  /** Retryable = transient (network/5xx). Non-retryable errors need repair. */
  retryable: boolean;
  reason?: string;
  status?: number;
}

export interface CanonicalDeliveryInput {
  learnerId: string;
  respondentId: string;
  respondentRole: AssessorRole;
  respondentRelationship?: string | null;
  tenantId: string;
  answers: Record<string, unknown>;
  clientAssessmentId: string;
  instrumentVersion?: string | null;
  locale?: string | null;
  email?: string;
}

/** Unwrap a ConstructAnswer cell ({v,k,…}) or pass a legacy plain value through. */
function plain(vRaw: unknown): unknown {
  if (vRaw && typeof vRaw === "object" && !Array.isArray(vRaw)) {
    const cell = vRaw as { v?: unknown; k?: unknown };
    if ("v" in cell || "k" in cell) return cell.k ? undefined : cell.v;
  }
  return vRaw;
}

function str(answers: Record<string, unknown>, key: string): string | undefined {
  const v = plain(answers[key]);
  return typeof v === "string" && v.trim() ? v : undefined;
}

function arr(answers: Record<string, unknown>, key: string): string[] | undefined {
  const v = plain(answers[key]);
  if (!Array.isArray(v)) return undefined;
  const out = v.filter((x): x is string => typeof x === "string");
  return out.length ? out : undefined;
}

/**
 * Flatten the answer bag to plain values for `additionalResponses` (so the
 * service's normalizeToCanonical keeps working) and lift per-answer evidence
 * context into a parallel map so NO fidelity is lost.
 */
export function flattenAnswers(answers: Record<string, unknown>): {
  flat: Record<string, unknown>;
  evidenceContext: Record<string, unknown>;
} {
  const flat: Record<string, unknown> = {};
  const evidenceContext: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(answers)) {
    if (raw && typeof raw === "object" && !Array.isArray(raw) && ("v" in (raw as object) || "k" in (raw as object))) {
      const cell = raw as {
        v?: unknown; k?: unknown; settings?: unknown; when?: unknown; support?: unknown; example?: unknown;
      };
      if (!cell.k && cell.v != null) flat[key] = cell.v;
      const ctx: Record<string, unknown> = {};
      if (cell.k) ctx.knowledge = cell.k;
      if (Array.isArray(cell.settings) && cell.settings.length) ctx.settings = cell.settings;
      if (typeof cell.when === "string" && cell.when) ctx.when = cell.when;
      if (typeof cell.support === "string" && cell.support) ctx.support = cell.support;
      if (typeof cell.example === "string" && cell.example) ctx.example = cell.example;
      if (Object.keys(ctx).length) evidenceContext[key] = ctx;
    } else {
      flat[key] = raw;
    }
  }
  return { flat, evidenceContext };
}

/** Preserve full-fidelity device interaction and response method values end-to-end (AA-01). */
const DEVICE_CANONICAL: Record<string, string> = {
  with_prompts: "with_prompts",
  hand_over_hand: "hand_over_hand",
};
const RESPONSE_CANONICAL: Record<string, string> = {
  eye_gaze: "eye_gaze",
};
const DEVICE_SUPPORT_LEVEL: Record<string, string> = {
  independent: "independent",
  with_prompts: "with_prompts",
  guided: "guided",
  switch_access: "switch_access",
  eye_gaze: "eye_gaze",
  partner_assisted: "partner_assisted",
  hand_over_hand: "hand_over_hand",
};

/**
 * Knowledge states that are COMPLETE answers on an access question (BD-1
 * item 1): "I'm not sure", "Not yet observed" and "Doesn't apply" map to the
 * explicit canonical value "unknown" — never to a missing field. Before this
 * mapping, a parent who honestly answered "I'm not sure" on communication
 * mode produced a payload the canonical endpoint could never accept
 * (`missing_access_profile_fields`, non-retryable), and readiness stayed
 * blocked for good. The design promises nobody is forced to guess.
 */
const UNKNOWN_KNOWLEDGE_STATES = new Set(["unsure", "not_observed", "not_applicable"]);

/** A declared knowledge state on the cell, when one is present. */
function knowledgeOf(answers: Record<string, unknown>, key: string): string | null {
  const raw = answers[key];
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const k = (raw as { k?: unknown }).k;
    if (typeof k === "string" && k) return k;
  }
  return null;
}

/** The access-field value: the declared value, or "unknown" for an honest
 *  unsure/not-observed/doesn't-apply knowledge state. */
function accessField(answers: Record<string, unknown>, key: string): string | undefined {
  const value = str(answers, key);
  if (value) return value;
  const k = knowledgeOf(answers, key);
  return k !== null && UNKNOWN_KNOWLEDGE_STATES.has(k) ? "unknown" : undefined;
}

/**
 * Build the role-correct canonical endpoint + body. Pure — exported for tests.
 * Returns null when the payload cannot be built yet (e.g. parent/caregiver
 * missing the three required access fields) with the reason attached.
 */
export function buildCanonicalSubmission(input: CanonicalDeliveryInput):
  | { path: string; body: Record<string, unknown> }
  | { incomplete: string } {
  const { flat, evidenceContext } = flattenAnswers(input.answers);
  const common = {
    learnerId: input.learnerId,
    additionalResponses: {
      ...flat,
      evidenceContext,
      respondentRole: input.respondentRole,
      respondentRelationship: input.respondentRelationship ?? input.respondentRole,
    },
    clientAssessmentId: input.clientAssessmentId,
    instrumentVersion: input.instrumentVersion ?? undefined,
    locale: input.locale ?? undefined,
    sourcePlatform: "web",
  };

  if (input.respondentRole === "teacher") {
    const acm = (arr(input.answers, "classroom.ACM-01") ?? []).filter((x) => x !== "None yet");
    return {
      path: "/api/assessments/teacher",
      body: {
        ...common,
        strengths: arr(input.answers, "strengths.STR-01") ?? [],
        accommodations: acm,
        observations: str(input.answers, "classroom.CTX-01")
          ? `Language of instruction: ${str(input.answers, "classroom.CTX-01")}`
          : undefined,
      },
    };
  }

  if (input.respondentRole === "therapist") {
    const disciplineLabel = str(input.answers, "service.SVC-01");
    return {
      path: "/api/assessments/therapist",
      body: {
        ...common,
        therapyDiscipline: disciplineLabel
          ? (THERAPY_DISCIPLINE_CANONICAL[disciplineLabel] ?? "other")
          : undefined,
        strengths: arr(input.answers, "strengths.STR-01") ?? [],
        regulationStrategies: arr(input.answers, "attention.REG-01") ?? [],
        recommendedAccommodations: arr(input.answers, "service.ACM-02") ?? [],
        observations: str(input.answers, "service.MEAS-01"),
      },
    };
  }

  // parent | caregiver → canonical parent model with explicit relationship.
  // An unsure/not-observed/doesn't-apply knowledge state is a COMPLETE answer
  // and maps to the explicit "unknown" value (BD-1 item 1); only a field with
  // neither a value nor a knowledge state is genuinely incomplete.
  const communicationMode = accessField(input.answers, "communicationMode.mode");
  const rawDevice = accessField(input.answers, "deviceInteraction.mode");
  const rawResponse = accessField(input.answers, "responseMethod.method");
  const deviceInteraction = rawDevice ? (DEVICE_CANONICAL[rawDevice] ?? rawDevice) : undefined;
  const responseMethod = rawResponse ? (RESPONSE_CANONICAL[rawResponse] ?? rawResponse) : undefined;
  const supportLevel = rawDevice ? (DEVICE_SUPPORT_LEVEL[rawDevice] ?? rawDevice) : undefined;
  if (!communicationMode || !deviceInteraction || !responseMethod) {
    return { incomplete: "missing_access_profile_fields" };
  }
  return {
    path: "/api/assessments/parent",
    body: {
      ...common,
      additionalResponses: {
        ...common.additionalResponses,
        ...(supportLevel ? { supportLevel } : {}),
      },
      communicationMode,
      deviceInteraction,
      responseMethod,
      supportLevel,
      diagnoses: arr(input.answers, "diagnoses.list") ?? [],
      submitterRelationship: input.respondentRelationship ?? input.respondentRole,
    },
  };
}

/**
 * Deliver one submission to the canonical service. Used by the outbox worker;
 * the session is synthesized from the recorded respondent so the minted token
 * reproduces the submitter's real authority (assessment-svc re-checks the
 * relationship on its side — fail-closed).
 */
export async function deliverAssessmentToCanonical(
  input: CanonicalDeliveryInput,
): Promise<DeliveryResult> {
  const base = serviceBaseUrl("assessment");
  if (!base) return { delivered: false, retryable: false, reason: "service_unconfigured" };

  const built = buildCanonicalSubmission(input);
  if ("incomplete" in built) {
    return { delivered: false, retryable: false, reason: built.incomplete };
  }

  const session: SessionData = {
    userId: input.respondentId,
    role: input.respondentRole,
    tenantId: input.tenantId,
    email: input.email,
  } as SessionData;
  const token = await mintServiceToken(session);
  if (!token) return { delivered: false, retryable: false, reason: "no_token" };

  try {
    const res = await fetch(`${base}${built.path}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(built.body),
    });
    if (res.ok) return { delivered: true, retryable: false, status: res.status };
    // 4xx = a payload/authorization problem retries won't fix; 5xx/429 = transient.
    const retryable = res.status >= 500 || res.status === 429;
    return { delivered: false, retryable, reason: `status_${res.status}`, status: res.status };
  } catch {
    return { delivered: false, retryable: true, reason: "unreachable" };
  }
}

/**
 * @deprecated v1 shim — the parent-only, best-effort bridge. Kept only so any
 * out-of-tree caller keeps compiling during the migration window; routes to
 * the role-aware path with parent attribution. New code uses the outbox.
 */
export async function syncParentAssessmentToService(args: {
  session: SessionData;
  learnerId: string;
  answers: Record<string, unknown>;
}): Promise<{ synced: boolean; reason?: string }> {
  const result = await deliverAssessmentToCanonical({
    learnerId: args.learnerId,
    respondentId: args.session.userId,
    respondentRole: "parent",
    respondentRelationship: "parent",
    tenantId: args.session.tenantId ?? "",
    answers: args.answers,
    clientAssessmentId: `legacy:${args.learnerId}:${args.session.userId}:${Date.now()}`,
    email: args.session.email,
  });
  return { synced: result.delivered, reason: result.reason };
}

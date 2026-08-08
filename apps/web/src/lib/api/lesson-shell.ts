/**
 * Adaptive Lesson Shell client — the API layer for the structured lesson
 * experience at /learner/stage/[tutorId] and /learner/homework.
 *
 * Transport follows the platform's F-10 "real local fallback" pattern
 * (see listTutorsForLearner): try learning-svc through the BFF proxy first;
 * when that service is unconfigured/unreachable (the self-contained PGlite
 * topology, local dev, e2e) fall back to the in-process first-party routes
 * under /api/lesson-shell/* — the SAME engine, never a fixture.
 */
import type {
  AnswerResponse,
  LessonExplainerDescriptor,
  PrepareLessonResponse,
  SessionSummary,
  ShellEventType,
  TutorShellDefinition,
} from "@aivo/lesson-shell";
import type { Result } from "@/lib/contracts/types";
import { apiUrl, authHeaders } from "./wire/base";

const SETUP_CODES = new Set(["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "SVC_502", "SVC_503"]);

function err<T>(code: string, message: string): Result<T> {
  return { status: "error", error: { code, message, ref: `AIVO-LESSON-${code}` } };
}

/** Raw JSON call helper that tolerates both envelope and bare payloads. */
async function jsonCall<T>(path: string, body?: unknown, method?: string): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      method: method ?? (body === undefined ? "GET" : "POST"),
      headers: {
        accept: "application/json",
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...authHeaders(),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    return err("NETWORK", "Network error");
  }
  const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (payload && (payload.status === "success" || payload.status === "error")) {
    return payload as unknown as Result<T>;
  }
  if (!res.ok) {
    const message =
      (typeof payload?.error === "string" && payload.error) ||
      (typeof (payload?.error as { message?: string })?.message === "string" &&
        (payload!.error as { message: string }).message) ||
      `Request failed (${res.status})`;
    return {
      status: "error",
      error: { code: `SVC_${res.status}`, message, ref: `AIVO-LESSON-${res.status}`, details: payload ?? undefined },
    };
  }
  return { status: "success", data: payload as T };
}

/** Try the learning-svc BFF route; on setup-degrade run the local route. */
async function dual<T>(svcPath: string, localPath: string, body?: unknown, method?: string): Promise<Result<T>> {
  const viaSvc = await jsonCall<T>(`/api/bff/learning${svcPath}`, body, method);
  if (viaSvc.status === "success") return viaSvc;
  if (viaSvc.error && SETUP_CODES.has(viaSvc.error.code)) {
    return jsonCall<T>(localPath, body, method);
  }
  return viaSvc;
}

/**
 * The backend-authoritative tutor shell registry (14 tutors + the homework
 * mode shell). Used to paint the real tutor skin while a session prepares
 * (and on prepare system-states that carry no identity) instead of the
 * neutral fallback.
 */
export function listLessonShellTutors(): Promise<
  Result<{ tutors: TutorShellDefinition[]; homework: TutorShellDefinition }>
> {
  return dual("/api/learning/lesson-shell/tutors", "/api/lesson-shell/tutors");
}

export interface HomeworkIntakeResult {
  tutorSlug: string;
  detectedSubject: string;
  confidence: "chip" | "keyword" | "fallback";
  banner: string;
}

export function prepareLessonShell(input: {
  learnerId: string;
  tutorSlug: string;
  mode?: "lesson" | "homework";
  resumeSessionId?: string;
  startFresh?: boolean;
}): Promise<Result<PrepareLessonResponse>> {
  return dual<PrepareLessonResponse>("/api/learning/lesson-shell/prepare", "/api/lesson-shell/prepare", input);
}

export function answerLessonShellStep(
  sessionId: string,
  input: {
    stepId: string;
    response: Record<string, unknown>;
    hintsUsed: number;
    clientMs?: number;
    inputMode: "tap" | "type" | "voice";
    clientEventId: string;
  },
): Promise<Result<AnswerResponse>> {
  const id = encodeURIComponent(sessionId);
  return dual<AnswerResponse>(
    `/api/learning/lesson-shell/${id}/answer`,
    `/api/lesson-shell/${id}/answer`,
    input,
  );
}

export function sendLessonShellEvent(
  sessionId: string,
  input: {
    eventType: ShellEventType;
    stepId?: string;
    payload?: Record<string, unknown>;
    clientEventId: string;
  },
): Promise<Result<{ accepted: boolean; support: { kind: string; text: string } | null; shellState?: Record<string, unknown> }>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/event`, `/api/lesson-shell/${id}/event`, input);
}

/**
 * Backend-authoritative tutor-shell registry: the 14 tutor shells plus the
 * homework mode shell. The stages hub treats THIS as the authority for which
 * shells exist (a tutor added or retired server-side shows up without a web
 * release); the entitlement call decides which of them are unlocked.
 */
// (listLessonShellTutors is declared above with the canonical
// @aivo/lesson-shell TutorShellDefinition type — both remediation lines
// added this endpoint wrapper; one copy survives the merge.)

// ---- Personalized Lesson Explainer (ADR 0017) ------------------------------
// Engagement-only transport: nothing here can reach the step machine or the
// scoring ladder. Dual transport like every shell call — learning-svc BFF
// first, the in-process runtime on setup-degrade codes (the SAME composer +
// ledger engine on both paths). A failed event post is handled by the
// caller's durable outbox, never by fabricating success.

export interface ExplainerEventBody {
  eventType: string;
  explainerId: string;
  payload: Record<string, unknown>;
  clientEventId: string;
}

export function sendLessonShellExplainerEvent(
  sessionId: string,
  input: ExplainerEventBody,
): Promise<Result<{ accepted: boolean; duplicate: boolean; playback: LessonExplainerDescriptor["playback"] }>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/explainer/events`, `/api/lesson-shell/${id}/explainer/events`, input);
}

export function getLessonShellExplainer(
  sessionId: string,
): Promise<Result<{ explainer: LessonExplainerDescriptor | null }>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/explainer`, `/api/lesson-shell/${id}/explainer`);
}

export function pauseLessonShellSession(sessionId: string): Promise<Result<{ accepted: boolean; resumableUntil?: string }>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/pause`, `/api/lesson-shell/${id}/pause`, {});
}

export function completeLessonShellSession(
  sessionId: string,
): Promise<Result<{ sessionId: string; status: string; summary: SessionSummary }>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/complete`, `/api/lesson-shell/${id}/complete`, {});
}

export function lessonShellHomeworkIntake(input: {
  learnerId: string;
  subject?: string;
  text?: string;
}): Promise<Result<HomeworkIntakeResult>> {
  return dual<HomeworkIntakeResult>(
    "/api/learning/lesson-shell/homework/intake",
    "/api/lesson-shell/homework/intake",
    input,
  );
}

export function listLessonShellSummaries(
  learnerId: string,
): Promise<Result<Array<{ sessionId: string; tutorSlug: string; subject: string; summary: SessionSummary; createdAt: string }>>> {
  const id = encodeURIComponent(learnerId);
  return dual(`/api/learning/lesson-shell/summaries/${id}`, `/api/lesson-shell/summaries/${id}`);
}

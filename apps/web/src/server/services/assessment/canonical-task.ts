/**
 * What the canonical service says about the caller's own instrument for a
 * learner (client requests OD-2 §2 and §3).
 *
 * This app owns the draft and the delivery outbox: it knows whether the
 * caller has started, saved or submitted, and whether the submitted version
 * was acknowledged. It does NOT know whether the contribution is required,
 * or whether canonical evidence counts toward a requirement now. Those are
 * decided by assessment-svc and read here from its scoped next action
 * (`GET /api/assessments/onboarding/:learnerId/next-action`), with the
 * CALLER's token, so the answer is about the caller and nobody else.
 *
 * Null means "could not be read" (service not configured, unreachable,
 * refused, or an unknown shape). Nothing is inferred from a null: the read
 * route reports the access as unknown and never upgrades a sync state.
 */
import { getServiceSession, mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";

export type TaskAccess = "observe" | "contribute_required" | "contribute_optional";

export interface CanonicalTask {
  access: TaskAccess;
  /** The canonical requirement the contribution answers, when there is one. */
  requirementId: string | null;
  /** Canonical evidence from this caller satisfies that requirement now. */
  counted: boolean;
}

/** The evidence type each assessor role contributes. */
const EVIDENCE_TYPE: Readonly<Record<string, string>> = {
  parent: "parent_assessment",
  caregiver: "caregiver_assessment",
  teacher: "teacher_assessment",
  therapist: "therapist_assessment",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchCanonicalTask(
  actor: { id: string; role: string },
  learnerId: string,
  respondentRole: string,
): Promise<CanonicalTask | null> {
  const evidenceType = EVIDENCE_TYPE[respondentRole];
  if (!evidenceType || !UUID_RE.test(learnerId)) return null;
  const base = serviceBaseUrl("assessment");
  if (!base) return null;
  const session = await getServiceSession();
  if (!session) return null;
  const token = session.accessToken ?? (await mintServiceToken(session));
  if (!token) return null;

  let wire: { obligations?: unknown };
  try {
    const res = await fetch(
      buildUpstreamUrl(base, ["api", "assessments", "onboarding", learnerId, "next-action"], ""),
      {
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/json",
          "x-aivo-user": actor.id,
          "x-aivo-active-role": actor.role,
        },
      },
    );
    if (!res.ok) return null;
    wire = (await res.json()) as { obligations?: unknown };
  } catch {
    return null;
  }
  if (!wire || !Array.isArray(wire.obligations)) return null;

  // The service already narrowed the list to the caller's own obligations;
  // this keeps the ones for the role the caller is acting in.
  const own = (wire.obligations as Array<Record<string, unknown>>).filter(
    (o) => o && o.evidenceType === evidenceType,
  );
  if (own.length === 0) return { access: "observe", requirementId: null, counted: false };
  const required = own.find((o) => o.required === true);
  const subject = required ?? own[0];
  return {
    access: required ? "contribute_required" : "contribute_optional",
    requirementId: typeof subject.requirementId === "string" ? subject.requirementId : null,
    counted: own.some((o) => o.counted === true),
  };
}

/** The caller's authorized task, as the read route returns it (OD-2 §2). */
export interface AssessmentTaskRead {
  /** Null when the canonical service could not be read: unknown, never "observe". */
  access: TaskAccess | null;
  /** This app's row for the caller's instrument: the id a client resumes by. */
  assessmentTaskId: string;
  requirementId: string | null;
  taskState: "not_started" | "draft" | "submitted";
}

/**
 * Join this app's row with the canonical answer. Counted is claimed only for
 * a version the canonical service has acknowledged: evidence that counts from
 * an EARLIER version does not make a newer, still-queued version counted.
 */
export function composeTaskRead<
  D extends { id: string; taskState: AssessmentTaskRead["taskState"]; syncState: string | null },
>(dto: D, canonical: CanonicalTask | null): D & { task: AssessmentTaskRead } {
  return {
    ...dto,
    syncState: canonical?.counted && dto.syncState === "canonically_accepted" ? "counted" : dto.syncState,
    task: {
      access: canonical?.access ?? null,
      assessmentTaskId: dto.id,
      requirementId: canonical?.requirementId ?? null,
      taskState: dto.taskState,
    },
  };
}

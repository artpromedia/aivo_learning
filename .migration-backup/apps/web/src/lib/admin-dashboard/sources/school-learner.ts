import "server-only";

/**
 * Server-side reads for the school learner detail route.
 * ---------------------------------------------------------------------------
 * Server components in this app do NOT go through @/lib/api — that layer is
 * viaService/fetch from the browser, with a relative URL and the user's cookie
 * jar. On the server there is no origin to resolve against and no cookie, so a
 * server component reads the owning service directly through readService().
 *
 * What that buys us beyond correctness: readService already classifies every
 * failure into a transport class with fixed retryability. We do not have to
 * invent a vocabulary for "this endpoint does not exist yet" —
 *
 *   capability_missing (404)  no such record / no such route   → not retryable
 *   service_url_unset         the service is not registered    → not retryable
 *   feature_disabled (503)    deliberate kill switch           → not retryable
 *   http_401 / http_403       caller may not read it           → permission
 *   timeout / 5xx / network   genuinely transient              → retryable
 *
 * Scope: identity-svc's GET /api/school/learners/:id is the campus-scope
 * authority — the shared school-scope resolver pins the caller's tenant and
 * assignment, and the row filter pins the campus, so a learner outside the
 * caller's scope answers 404 there. ONE read serves identity + scope; this
 * route never downloads a roster to check membership.
 */
import { readService } from "@/lib/admin-dashboard/sources/server";
import type { SessionData } from "@/lib/auth/session";

/** Roles that may read special-education sections at school scope. */
const SPED_SECTION_ROLES = ["sped_lead", "district_admin"];

export type SectionKey = "summary" | "enrollment" | "profile" | "services" | "iep" | "activity";

export type SectionAvailability =
  | { kind: "ready" }
  /** Role may not read this section. Evaluated BEFORE any read is attempted,
   *  so we never disclose whether the data exists. */
  | { kind: "restricted"; requiredRole: string }
  /** Read attempted and failed. Carries the transport facts, not a stack. */
  | {
      kind: "unavailable";
      reasonCode: string;
      retryable: boolean;
      supportReference?: string;
    }
  /** No endpoint (or projection) exists to attempt yet. Distinct from a
   *  failed read: this is a known contract gap with an owner, not an
   *  incident. */
  | { kind: "notContracted"; contractId: string; endpoint: string };

export interface SchoolLearnerSection {
  key: SectionKey;
  availability: SectionAvailability;
  rows: { key: string; value: string }[];
}

export interface SchoolLearnerDetail {
  id: string;
  name: string;
  gradeLevel: string | null;
  schoolId: string | null;
  /** Campus display NAME from the same authorized read — never the id. */
  schoolName: string | null;
  readAt: string;
  sections: SchoolLearnerSection[];
}

export type ServerRead<T> =
  | { status: "ok"; data: T }
  /** Not in this campus, or does not exist. Deliberately indistinguishable. */
  | { status: "notFound" }
  | {
      status: "failed";
      state: "not_configured" | "permission_limited" | "unavailable";
      reasonCode: string;
      retryable: boolean;
      supportReference?: string;
    };

interface LearnerDetailBody {
  school?: { id: string; name: string } | null;
  learner?: {
    id: string;
    name: string;
    gradeLevel: string | null;
    schoolId: string | null;
    /** C-2's enrollment projection, once identity-svc serves it. */
    enrollment?: { state?: string; since?: string; transfers?: number } | null;
    homeroom?: { name?: string; teacher?: string } | null;
  } | null;
}

function qs(schoolId: string | null): string {
  return schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : "";
}

/**
 * Learner detail, composed from the reads that exist plus honest states for
 * the ones that do not. Never throws: readService encodes every outcome.
 */
export async function getSchoolLearner(
  session: SessionData,
  schoolId: string | null,
  learnerId: string,
  role: string,
): Promise<ServerRead<SchoolLearnerDetail>> {
  // Identity + campus scope in ONE authorized read. identity-svc pins the
  // caller's tenant and assignment and filters the row by campus, so a
  // learner outside the caller's scope is a 404 there — which we surface as
  // notFound, never forbidden (a 403 would confirm the learner exists in
  // another school).
  const detail = await readService<LearnerDetailBody>(
    "identity",
    `/api/school/learners/${encodeURIComponent(learnerId)}${qs(schoolId)}`,
    session,
  );
  if (detail.kind === "failed") {
    if (detail.status === 404) return { status: "notFound" };
    return {
      status: "failed",
      state: detail.state,
      reasonCode: detail.reasonCode,
      retryable: detail.retryable,
      supportReference: detail.supportReference,
    };
  }
  const row = detail.body.learner ?? null;
  if (!row) return { status: "notFound" };

  const spedReadable = SPED_SECTION_ROLES.includes(role);
  const restricted = (): SectionAvailability => ({ kind: "restricted", requiredRole: "sped_lead" });

  const enrollmentSection = (): SchoolLearnerSection => {
    const enrollment = row.enrollment ?? null;
    if (!enrollment) {
      // The record answered but carries no enrollment projection: that is
      // the C-2 shape gap, not an incident — retrying an unserved
      // projection is theatre, so no retry is offered.
      return {
        key: "enrollment",
        availability: {
          kind: "notContracted",
          contractId: "C-2",
          endpoint: "identity-svc GET /api/school/learners/:id (enrollment projection)",
        },
        rows: [],
      };
    }
    return {
      key: "enrollment",
      availability: { kind: "ready" },
      rows: [
        { key: "state", value: enrollment.state ?? "—" },
        { key: "since", value: enrollment.since ?? "—" },
        { key: "homeroom", value: row.homeroom?.name ?? "—" },
      ],
    };
  };

  return {
    status: "ok",
    data: {
      id: row.id,
      name: row.name,
      gradeLevel: row.gradeLevel,
      schoolId: row.schoolId,
      schoolName: detail.body.school?.name ?? null,
      readAt: new Date().toISOString(),
      sections: [
        {
          key: "summary",
          availability: { kind: "ready" },
          rows: [
            { key: "learnerId", value: row.id },
            { key: "grade", value: row.gradeLevel ?? "—" },
            // The campus by NAME from the same authorized read — an
            // internal id is not a user-facing identifier.
            { key: "campus", value: detail.body.school?.name ?? "—" },
          ],
        },
        enrollmentSection(),
        {
          key: "profile",
          availability: {
            kind: "notContracted",
            contractId: "C-3",
            endpoint: "adaptive-svc GET /api/learners/:id/profile",
          },
          rows: [],
        },
        {
          key: "services",
          availability: spedReadable
            ? { kind: "notContracted", contractId: "C-2a", endpoint: "iep-svc GET /api/school/learners/:id/services" }
            : restricted(),
          rows: [],
        },
        {
          key: "iep",
          availability: spedReadable
            ? { kind: "notContracted", contractId: "C-2b", endpoint: "iep-svc GET /api/school/learners/:id/iep" }
            : restricted(),
          rows: [],
        },
        {
          key: "activity",
          availability: {
            kind: "notContracted",
            contractId: "C-4",
            endpoint: "analytics-svc GET /api/school/learners/:id/activity",
          },
          rows: [],
        },
      ],
    },
  };
}

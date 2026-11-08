/**
 * K4 — Kindergarten progress projection (learning-svc, contract k-progress/1)
 * and the small reads the parent K screen composes it with:
 *   - `getPrekObservations` (assessment-svc PreK summary; the `statuses` map
 *     feeds the "From PreK" panel, shown only for a learner who came up from
 *     PreK). S1 owns the full client (`k-observations.ts`); this is the
 *     minimal typed read until it lands.
 *   - `listKTryAtHome` / `ackKTryAtHome` (tutor-svc K5). S2 owns the full
 *     client (`k-lessons.ts`); these typed calls target the contract routes
 *     so the parent screen is wired end to end.
 * Shared by mobile through `@/lib/api/k-progress`.
 */
import type { ID, Result } from "../contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export type KProgressSkillStatus = "not_started" | "emerging" | "developing" | "secure";

export interface KProgressSkill {
  skillId: string;
  title: string;
  status: KProgressSkillStatus;
  independentCount: number;
  supportedCount: number;
  teacherChecked: boolean;
}

export interface KProgressSubject {
  subject: string;
  title: string;
  skills: KProgressSkill[];
}

export interface KProgressResult {
  contract: "k-progress/1";
  learnerId: string;
  measuredAt: string;
  source: { tutorEvidence: "ok" | "unavailable"; reviews: "ok" };
  subjects: KProgressSubject[];
}

function unavailable<T>(code: string, message: string, ref: string): Promise<Result<T>> {
  return Promise.resolve({ status: "error", error: { code, message, ref } });
}

const STATUSES: readonly KProgressSkillStatus[] = ["not_started", "emerging", "developing", "secure"];

/** The K4 projection. `subject` narrows to one universe subject key. */
export const getKProgress = (learnerId: ID, subject?: string): Promise<Result<KProgressResult>> =>
  viaService<KProgressResult, KProgressResult>(
    "learning",
    `/api/learning/learners/${encodeURIComponent(learnerId)}/k-progress${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`,
    (w) => ({
      contract: "k-progress/1",
      learnerId: w?.learnerId ?? learnerId,
      measuredAt: w?.measuredAt ?? "",
      source: {
        tutorEvidence: w?.source?.tutorEvidence === "ok" ? "ok" : "unavailable",
        reviews: "ok",
      },
      subjects: Array.isArray(w?.subjects)
        ? w.subjects.map((s) => ({
            subject: String(s.subject),
            title: String(s.title ?? s.subject),
            skills: Array.isArray(s.skills)
              ? s.skills.map((k) => ({
                  skillId: String(k.skillId),
                  title: String(k.title ?? k.skillId),
                  status: STATUSES.includes(k.status) ? k.status : "not_started",
                  independentCount: Number(k.independentCount ?? 0),
                  supportedCount: Number(k.supportedCount ?? 0),
                  teacherChecked: k.teacherChecked === true,
                }))
              : [],
          }))
        : [],
    }),
    () => unavailable<KProgressResult>("SERVICE_UNAVAILABLE", "Kindergarten progress is unavailable.", "AIVO-KPROGRESS-503"),
  );

// ── PreK observation statuses (assessment-svc, prek-observation/1) ─────────

export type PrekObservationStatus = "not_measured" | "emerging" | "observed_independent";

export interface PrekObservationsResult {
  learnerId: string;
  evidenceCount: number;
  /** universe subject key → derived status */
  statuses: Record<string, PrekObservationStatus>;
}

const PREK_STATUSES: readonly PrekObservationStatus[] = ["not_measured", "emerging", "observed_independent"];

export const getPrekObservations = (learnerId: ID): Promise<Result<PrekObservationsResult>> =>
  viaService<{ learnerId?: string; evidenceCount?: number; statuses?: Record<string, unknown> }, PrekObservationsResult>(
    "assessment",
    `/api/assessment/prek/observations?learnerId=${encodeURIComponent(learnerId)}`,
    (w) => {
      const statuses: Record<string, PrekObservationStatus> = {};
      for (const [subject, status] of Object.entries(w?.statuses ?? {})) {
        if (PREK_STATUSES.includes(status as PrekObservationStatus)) statuses[subject] = status as PrekObservationStatus;
      }
      return { learnerId: w?.learnerId ?? learnerId, evidenceCount: Number(w?.evidenceCount ?? 0), statuses };
    },
    () => unavailable<PrekObservationsResult>("SERVICE_UNAVAILABLE", "PreK observations are unavailable.", "AIVO-PREKOBS-503"),
  );

// ── K5 try-at-home tasks (tutor-svc) ────────────────────────────────────────

export interface KTryAtHomeTaskWire {
  taskId: string;
  title: string;
  body: string;
  skillId: string;
  subject: string;
  acknowledged: { outcome: "tried" | "not_yet"; at: string; byRole: string } | null;
}

export const listKTryAtHome = (learnerId: ID): Promise<Result<{ learnerId: string; tasks: KTryAtHomeTaskWire[] }>> =>
  viaService<{ learnerId?: string; tasks?: KTryAtHomeTaskWire[] }, { learnerId: string; tasks: KTryAtHomeTaskWire[] }>(
    "tutor",
    `/api/tutor/k-lessons/learners/${encodeURIComponent(learnerId)}/try-at-home`,
    (w) => ({ learnerId: w?.learnerId ?? learnerId, tasks: Array.isArray(w?.tasks) ? w.tasks : [] }),
    () => unavailable("SERVICE_UNAVAILABLE", "Try-at-home tasks are unavailable.", "AIVO-KTRYHOME-503"),
  );

export const ackKTryAtHome = (
  learnerId: ID,
  body: { taskId: string; outcome: "tried" | "not_yet" },
): Promise<Result<{ changed: boolean; previous?: string }>> =>
  viaServiceWrite<{ changed?: boolean; previous?: string }, { changed: boolean; previous?: string }>(
    "tutor",
    `/api/tutor/k-lessons/learners/${encodeURIComponent(learnerId)}/try-at-home/ack`,
    { method: "POST", body },
    (w) => ({ changed: w?.changed === true, ...(typeof w?.previous === "string" ? { previous: w.previous } : {}) }),
    () => unavailable("SERVICE_UNAVAILABLE", "Try-at-home tasks are unavailable.", "AIVO-KTRYHOME-503"),
  );

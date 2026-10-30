/**
 * FX04 — per-tutor readiness (IX01 item 5, frozen in
 * docs/launch-redteam-2026-10-27/changes/IX01-contracts.md).
 *
 * GET /api/learning/lesson-shell/tutors?learnerId= adds
 * `readiness: Record<tutorSlug, { readiness, nextLessonTitle, deliveryBand }>`
 * to the tutor envelope. A missing, failed or unknown read is "no claim": the
 * card renders unlabelled, never a guessed "ready". Mobile shares this module,
 * so it does not import @aivo/ui-state-contracts at runtime; the stub map is
 * pinned to FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER by a web test and only
 * serves when NEXT_PUBLIC_AIVO_CONTRACT_STUBS=1.
 */
import { listLessonShellTutors } from "./lesson-shell";
import { getNotificationPreferences, updateNotificationPreferences } from "./index";

export type TutorReadinessState = "ready" | "practice_only" | "preparing" | "none";

export interface TutorReadiness {
  tutorSlug: string;
  readiness: TutorReadinessState;
  nextLessonTitle?: string | null;
  deliveryBand?: string | null;
}

const READINESS_STATES: readonly TutorReadinessState[] = ["ready", "practice_only", "preparing", "none"];

export function contractStubsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_AIVO_CONTRACT_STUBS === "1";
}

/** The typed B01 readiness decision carried next to the legacy projection
 *  (mirrors @aivo/ui-state-contracts TutorReadinessV2 without importing it
 *  at runtime — mobile shares this module). */
export interface TutorReadinessV2Stub {
  state: "ready" | "practice_only" | "preparing" | "unavailable" | "locked";
  reasons: string[];
  entitlement: "entitled" | "not_entitled";
  inventory: "authored" | "certified" | "generated_eligible" | "none";
  objective: { id: string; version: string | null; title: string } | null;
  nextBasis: "learner_evidence" | "fresh_start";
  preparation: {
    requestId: string;
    status: "requested" | "running" | "ready" | "failed" | "outdated";
    updatedAt: string;
  } | null;
  asOf: string;
  etag: string;
}

/** IX01 FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER.readiness: one tutor per state. */
export const TUTOR_READINESS_STUB_MAP: Record<
  string,
  {
    readiness: TutorReadinessState;
    nextLessonTitle: string | null;
    deliveryBand: string | null;
    readinessV2: TutorReadinessV2Stub;
  }
> = {
  nova: {
    readiness: "ready",
    nextLessonTitle: "Put fractions on a number line",
    deliveryBand: "3",
    readinessV2: {
      state: "ready",
      reasons: [],
      entitlement: "entitled",
      inventory: "authored",
      objective: { id: "ccss-math.3.NF.A.2", version: null, title: "Put fractions on a number line" },
      nextBasis: "learner_evidence",
      preparation: null,
      asOf: "2026-10-30T12:00:00.000Z",
      etag: "2f6e1a9b8c0d4e71",
    },
  },
  sage: {
    readiness: "practice_only",
    nextLessonTitle: "Main idea and details",
    deliveryBand: "4",
    readinessV2: {
      state: "practice_only",
      reasons: ["objective_unaligned"],
      entitlement: "entitled",
      inventory: "generated_eligible",
      objective: { id: "ccss-ela.4.RI.2", version: null, title: "Determine the main idea" },
      nextBasis: "learner_evidence",
      preparation: null,
      asOf: "2026-10-30T12:00:00.000Z",
      etag: "91c3b2a4d5e6f708",
    },
  },
  pixel: {
    readiness: "preparing",
    nextLessonTitle: "Loops that repeat",
    deliveryBand: "4",
    readinessV2: {
      state: "preparing",
      reasons: [],
      entitlement: "entitled",
      inventory: "generated_eligible",
      objective: { id: "csta.1B-AP-10", version: null, title: "Loops that repeat" },
      nextBasis: "fresh_start",
      preparation: {
        requestId: "22222222-2222-4222-8222-222222222222",
        status: "running",
        updatedAt: "2026-10-30T11:58:00.000Z",
      },
      asOf: "2026-10-30T12:00:00.000Z",
      etag: "7a8b9c0d1e2f3a4b",
    },
  },
  muse: {
    readiness: "none",
    nextLessonTitle: null,
    deliveryBand: "4",
    readinessV2: {
      state: "unavailable",
      reasons: ["no_inventory"],
      entitlement: "entitled",
      inventory: "none",
      objective: null,
      nextBasis: "fresh_start",
      preparation: null,
      asOf: "2026-10-30T12:00:00.000Z",
      etag: "c1d2e3f4a5b6c7d8",
    },
  },
};

export function readinessFromTutorsPayload(payload: unknown): TutorReadiness[] {
  const map = (payload as { readiness?: unknown } | null | undefined)?.readiness;
  if (!map || typeof map !== "object" || Array.isArray(map)) return [];
  const out: TutorReadiness[] = [];
  for (const [tutorSlug, entry] of Object.entries(map as Record<string, unknown>)) {
    const row = (entry ?? {}) as Record<string, unknown>;
    const readiness = row.readiness as TutorReadinessState | undefined;
    if (!readiness || !READINESS_STATES.includes(readiness)) continue;
    out.push({
      tutorSlug,
      readiness,
      nextLessonTitle: typeof row.nextLessonTitle === "string" ? row.nextLessonTitle : null,
      deliveryBand: typeof row.deliveryBand === "string" ? row.deliveryBand : null,
    });
  }
  return out;
}

export const TUTOR_READINESS_STUB: TutorReadiness[] = readinessFromTutorsPayload({ readiness: TUTOR_READINESS_STUB_MAP });

export async function getTutorReadiness(learnerId: string | null | undefined): Promise<TutorReadiness[]> {
  if (!learnerId) return [];
  let real: TutorReadiness[] = [];
  try {
    const r = await listLessonShellTutors(learnerId);
    real = r.status === "success" ? readinessFromTutorsPayload(r.data) : [];
  } catch {
    real = [];
  }
  if (real.length > 0) return real;
  return contractStubsEnabled() ? TUTOR_READINESS_STUB : [];
}

/**
 * "Tell me when it's ready" — flips the existing comms session-reminder
 * opt-in (push) on, merged over the stored preferences so nothing else moves.
 */
export async function optInLessonReadyReminder(userId: string): Promise<boolean> {
  const current = await getNotificationPreferences(userId);
  if (current.status !== "success" || !current.data) return false;
  const prefs = current.data;
  const r = await updateNotificationPreferences(userId, {
    ...prefs,
    push: { ...(prefs.push ?? {}), sessionReminders: true },
  });
  return r.status === "success";
}

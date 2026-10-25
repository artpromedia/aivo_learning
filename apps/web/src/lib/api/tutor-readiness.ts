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

/** IX01 FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER.readiness: one tutor per state. */
export const TUTOR_READINESS_STUB_MAP: Record<
  string,
  { readiness: TutorReadinessState; nextLessonTitle: string | null; deliveryBand: string | null }
> = {
  nova: { readiness: "ready", nextLessonTitle: "Put fractions on a number line", deliveryBand: "3" },
  sage: { readiness: "practice_only", nextLessonTitle: "Main idea and details", deliveryBand: "4" },
  pixel: { readiness: "preparing", nextLessonTitle: "Loops that repeat", deliveryBand: "4" },
  muse: { readiness: "none", nextLessonTitle: null, deliveryBand: "4" },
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

/**
 * FX04 — per-tutor readiness and topic intake (IX01 items 5 and 6).
 *
 * Readiness rides on GET /api/learning/lesson-shell/tutors once BX03 lands
 * (`tutors[].readiness`, `nextLessonTitle`). Until then the read is tolerant:
 * rows without a readiness value are omitted and the hub renders the card
 * unlabelled, never a guessed "ready". Typed stubs only serve when
 * NEXT_PUBLIC_AIVO_CONTRACT_STUBS=1 (local/demo), so a stub can never reach
 * production.
 */
import type { Result } from "../contracts/types";
import { listLessonShellTutors } from "./lesson-shell";
import { viaServiceWrite } from "./wire/transport";
import { getNotificationPreferences, updateNotificationPreferences } from "./index";

export type TutorReadinessState = "ready" | "practice_only" | "preparing" | "none";

export interface TutorReadiness {
  tutorSlug: string;
  readiness: TutorReadinessState;
  nextLessonTitle?: string | null;
}

const READINESS_STATES: readonly TutorReadinessState[] = ["ready", "practice_only", "preparing", "none"];

export function contractStubsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_AIVO_CONTRACT_STUBS === "1";
}

/** IX01 stub fixture: one tutor per state so every branch renders locally. */
export const TUTOR_READINESS_STUB: TutorReadiness[] = [
  { tutorSlug: "nova", readiness: "ready", nextLessonTitle: "Fractions on a number line" },
  { tutorSlug: "sage", readiness: "practice_only" },
  { tutorSlug: "spark", readiness: "preparing" },
  { tutorSlug: "chrono", readiness: "none" },
];

export function readinessFromTutorsPayload(tutors: unknown): TutorReadiness[] {
  if (!Array.isArray(tutors)) return [];
  const out: TutorReadiness[] = [];
  for (const row of tutors as Array<Record<string, unknown>>) {
    const slug = typeof row?.slug === "string" ? row.slug : typeof row?.tutorSlug === "string" ? row.tutorSlug : null;
    const readiness = row?.readiness as TutorReadinessState | undefined;
    if (!slug || !readiness || !READINESS_STATES.includes(readiness)) continue;
    out.push({
      tutorSlug: slug,
      readiness,
      nextLessonTitle: typeof row.nextLessonTitle === "string" ? row.nextLessonTitle : null,
    });
  }
  return out;
}

export async function getTutorReadiness(): Promise<TutorReadiness[]> {
  let real: TutorReadiness[] = [];
  try {
    const r = await listLessonShellTutors();
    real = r.status === "success" ? readinessFromTutorsPayload(r.data?.tutors) : [];
  } catch {
    // A failed read is "no claim": the hub stays unlabelled, never "ready".
    real = [];
  }
  if (real.length > 0) return real;
  return contractStubsEnabled() ? TUTOR_READINESS_STUB : [];
}

export type TopicIntakeResult =
  | { kind: "resolved"; tutorSlug: string; graphSkillId: string; gradeTarget: string | null; confidence: number | null }
  | { kind: "open_topic"; topic: string; tutorSlug: string | "general"; suggestions?: string[] }
  | { kind: "unresolved"; suggestions: string[] };

interface TopicIntakeWire {
  state?: string;
  kind?: string;
  tutorSlug?: string;
  graphSkillId?: string;
  gradeTarget?: string | null;
  confidence?: number | null;
  topic?: string;
  suggestions?: string[];
}

export function adaptTopicIntake(w: TopicIntakeWire | null | undefined): TopicIntakeResult {
  if (w?.kind === "open_topic" && typeof w.topic === "string") {
    return {
      kind: "open_topic",
      topic: w.topic,
      tutorSlug: w.tutorSlug ?? "general",
      suggestions: Array.isArray(w.suggestions) ? w.suggestions.slice(0, 3) : [],
    };
  }
  if (w?.tutorSlug && w.graphSkillId) {
    return { kind: "resolved", tutorSlug: w.tutorSlug, graphSkillId: w.graphSkillId, gradeTarget: w.gradeTarget ?? null, confidence: w.confidence ?? null };
  }
  return { kind: "unresolved", suggestions: Array.isArray(w?.suggestions) ? w!.suggestions!.slice(0, 3) : [] };
}

/** The intake entry renders only when this is true (real route not shipped yet). */
export function topicIntakeAvailable(): boolean {
  return contractStubsEnabled() || process.env.NEXT_PUBLIC_AIVO_TOPIC_INTAKE === "1";
}

export async function submitTopicIntake(learnerId: string, text: string): Promise<Result<TopicIntakeResult>> {
  if (contractStubsEnabled() && process.env.NEXT_PUBLIC_AIVO_TOPIC_INTAKE !== "1") {
    const lower = text.toLowerCase();
    const data: TopicIntakeResult = /fraction|math|number/.test(lower)
      ? { kind: "resolved", tutorSlug: "nova", graphSkillId: "math.fractions.number-line", gradeTarget: null, confidence: 0.8 }
      : lower.trim().length > 2
        ? { kind: "open_topic", topic: text.trim().slice(0, 80), tutorSlug: "general", suggestions: ["spark", "chrono", "sage"] }
        : { kind: "unresolved", suggestions: ["nova", "sage", "spark"] };
    return { status: "success", data };
  }
  return viaServiceWrite<TopicIntakeWire, TopicIntakeResult>(
    "learning",
    "/api/learning/lesson-shell/intake",
    { method: "POST", body: { learnerId, text } },
    (w) => adaptTopicIntake(w),
    async () => ({ status: "error", error: { code: "LEARNING_SERVICE_UNCONFIGURED", message: "Topic intake is unavailable right now.", ref: "AIVO-LEARN-503" } }),
  );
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

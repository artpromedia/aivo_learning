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

export type TutorReadinessState = "ready" | "practice_only" | "preparing" | "none";
export type EffectiveTutorReadiness = "ready" | "practice_only" | "preparing" | "unavailable" | "locked";
export type PreparationStatus = "requested" | "running" | "ready" | "failed" | "outdated";
export type PreparationStatusKey =
  | "preparationRequested"
  | "preparationRunning"
  | "preparationReady"
  | "preparationFailed"
  | "preparationOutdated";

export const PREPARATION_STATUS_KEYS: Record<PreparationStatus, PreparationStatusKey> = {
  requested: "preparationRequested",
  running: "preparationRunning",
  ready: "preparationReady",
  failed: "preparationFailed",
  outdated: "preparationOutdated",
};

export interface TutorReadinessV2 {
  state: EffectiveTutorReadiness;
  reasons: string[];
  nextBasis: "learner_evidence" | "fresh_start";
  preparation: { requestId: string; status: PreparationStatus; updatedAt: string } | null;
  asOf: string;
  etag: string;
  objective: { id: string; version: string | null; title: string } | null;
}

export interface TutorReadiness {
  tutorSlug: string;
  readiness?: TutorReadinessState;
  nextLessonTitle?: string | null;
  deliveryBand?: string | null;
  nextBasis?: TutorReadinessV2["nextBasis"];
  readinessV2?: TutorReadinessV2;
}

const READINESS_STATES: readonly TutorReadinessState[] = ["ready", "practice_only", "preparing", "none"];
const V2_STATES: readonly EffectiveTutorReadiness[] = ["ready", "practice_only", "preparing", "unavailable", "locked"];
const PREPARATION_STATUSES: readonly PreparationStatus[] = ["requested", "running", "ready", "failed", "outdated"];

function parseReadinessV2(value: unknown): TutorReadinessV2 | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const row = value as Record<string, unknown>;
  const preparation = row.preparation;
  const objective = row.objective;
  if (
    !V2_STATES.includes(row.state as EffectiveTutorReadiness)
    || !Array.isArray(row.reasons) || !row.reasons.every((reason) => typeof reason === "string")
    || (row.nextBasis !== "learner_evidence" && row.nextBasis !== "fresh_start")
    || typeof row.asOf !== "string" || typeof row.etag !== "string"
  ) return undefined;
  if (preparation !== null && (
    !preparation || typeof preparation !== "object" || Array.isArray(preparation)
    || typeof (preparation as Record<string, unknown>).requestId !== "string"
    || !PREPARATION_STATUSES.includes((preparation as Record<string, unknown>).status as PreparationStatus)
    || typeof (preparation as Record<string, unknown>).updatedAt !== "string"
  )) return undefined;
  if (objective !== null && (
    !objective || typeof objective !== "object" || Array.isArray(objective)
    || typeof (objective as Record<string, unknown>).id !== "string"
    || typeof (objective as Record<string, unknown>).title !== "string"
    || !((objective as Record<string, unknown>).version === null || typeof (objective as Record<string, unknown>).version === "string")
  )) return undefined;
  return {
    state: row.state as EffectiveTutorReadiness,
    reasons: row.reasons as string[],
    nextBasis: row.nextBasis as TutorReadinessV2["nextBasis"],
    preparation: preparation as TutorReadinessV2["preparation"],
    asOf: row.asOf,
    etag: row.etag,
    objective: objective as TutorReadinessV2["objective"],
  };
}

export function effectiveReadiness(row: TutorReadiness): EffectiveTutorReadiness {
  if (row.readinessV2) return row.readinessV2.state;
  if (row.readiness === "ready" || row.readiness === "practice_only") return row.readiness;
  return "unavailable";
}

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
    const readinessV2 = parseReadinessV2(row.readinessV2);
    if ((!readiness || !READINESS_STATES.includes(readiness)) && !readinessV2) continue;
    const parsed: TutorReadiness = {
      tutorSlug,
      readiness: readiness && READINESS_STATES.includes(readiness) ? readiness : undefined,
      nextLessonTitle: typeof row.nextLessonTitle === "string" ? row.nextLessonTitle : null,
      deliveryBand: typeof row.deliveryBand === "string" ? row.deliveryBand : null,
    };
    if (row.nextBasis === "learner_evidence" || row.nextBasis === "fresh_start") parsed.nextBasis = row.nextBasis;
    if (readinessV2) parsed.readinessV2 = readinessV2;
    out.push(parsed);
  }
  return out;
}

export const TUTOR_READINESS_STUB: TutorReadiness[] = readinessFromTutorsPayload({ readiness: TUTOR_READINESS_STUB_MAP });

export async function getTutorReadiness(
  learnerId: string | null | undefined,
): Promise<{ status: "ok" | "error"; rows: TutorReadiness[] }> {
  if (!learnerId) return { status: "error", rows: [] };
  let real: TutorReadiness[] = [];
  let status: "ok" | "error" = "ok";
  try {
    const r = await listLessonShellTutors(learnerId);
    if (r.status === "success") real = readinessFromTutorsPayload(r.data);
    else status = "error";
  } catch {
    status = "error";
  }
  if (real.length > 0 || !contractStubsEnabled()) return { status, rows: real };
  return { status, rows: TUTOR_READINESS_STUB };
}

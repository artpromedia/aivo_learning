/**
 * All-Tutors Agentic Program — per-tutor availability gate.
 *
 * Layered ON TOP of the global agentic gates (rollout flag + evidence
 * gate in agentic-availability.ts). A tutor serves agentically only when
 * EVERY layer agrees:
 *
 *   1. An active, contract-valid TutorAgentProfile exists for the tutor.
 *   2. AGENT_ENABLED_TUTORS names it. The list is the certification
 *      boundary (boot verification proves every listed tutor passed its
 *      scorecard). Fail-closed: in production/staging an UNSET list
 *      enables nobody; in dev an unset list enables all 14 so local
 *      work doesn't need cert plumbing.
 *   3. No operator control row withholds it: `kill_switch` is the hard
 *      per-tutor withdrawal, `paused` the resumable soft stop. Rows are
 *      cached briefly (CONTROLS_CACHE_MS) so the open path stays cheap
 *      while an engaged switch still lands within seconds.
 *
 * The global agent shutdown remains available and is NOT a substitute
 * for per-tutor control, nor vice versa.
 */
import { eq } from "drizzle-orm";
import { tutorAgentControls } from "@aivo/db";
import { getTutorAgentProfile, validateAllTutorAgentProfiles } from "./profiles.js";
import { getTutorLifecycle, LEARNER_FACING_STAGES } from "./tutor-lifecycle.js";

export const ENABLED_TUTORS_ENV = "AGENT_ENABLED_TUTORS";
const CONTROLS_CACHE_MS = 15_000;

export interface TutorAgentGateDecision {
  available: boolean;
  /** Stable machine reason code when withheld. */
  reasonCode:
    | "available"
    | "unknown_tutor"
    | "profile_invalid"
    | "profile_retired"
    | "tutor_not_enabled"
    | "tutor_kill_switch"
    | "tutor_paused"
    | "tutor_stage_withheld";
  /** Operator-readable reason. */
  reason: string;
}

function isProdLike(env: Record<string, string | undefined>): boolean {
  const values = new Set([env.NODE_ENV, env.ENV]);
  return values.has("production") || values.has("staging");
}

export function parseEnabledTutors(env: Record<string, string | undefined>): string[] | null {
  const raw = env[ENABLED_TUTORS_ENV];
  if (raw === undefined || raw === null) return null;
  return raw
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

interface ControlsRow {
  paused: boolean;
  killSwitch: boolean;
  reason: string;
}

let controlsCache: { rows: Map<string, ControlsRow>; at: number } | null = null;

async function loadControls(db: any): Promise<Map<string, ControlsRow>> {
  const now = Date.now();
  if (controlsCache && now - controlsCache.at < CONTROLS_CACHE_MS) {
    return controlsCache.rows;
  }
  const rows = new Map<string, ControlsRow>();
  try {
    const found = (await db.select().from(tutorAgentControls)) as Array<{
      tutorKey: string;
      paused: boolean;
      killSwitch: boolean;
      reason: string;
    }>;
    for (const row of found) {
      rows.set(row.tutorKey, {
        paused: row.paused === true,
        killSwitch: row.killSwitch === true,
        reason: row.reason ?? "",
      });
    }
  } catch {
    // Fail closed is tempting, but a transient read failure must not take
    // down agentic tutoring platform-wide when the switches are all off;
    // the previous cache (or empty map) stands and the next open retries.
    if (controlsCache) return controlsCache.rows;
  }
  controlsCache = { rows, at: now };
  return rows;
}

export function _resetTutorControlsCacheForTest(): void {
  controlsCache = null;
}

/** Per-tutor availability decision (layered after the global gates). */
export async function resolveTutorAgentGate(
  tutorKey: string,
  db: any,
  env: Record<string, string | undefined> = process.env,
): Promise<TutorAgentGateDecision> {
  const profile = getTutorAgentProfile(tutorKey);
  if (!profile) {
    return {
      available: false,
      reasonCode: "unknown_tutor",
      reason: `"${tutorKey}" has no TutorAgentProfile — not a canonical agent tutor`,
    };
  }
  if (profile.retirementState !== "active") {
    return {
      available: false,
      reasonCode: "profile_retired",
      reason: `profile ${profile.profileVersion} is ${profile.retirementState}`,
    };
  }
  const enabled = parseEnabledTutors(env);
  if (enabled === null) {
    if (isProdLike(env)) {
      return {
        available: false,
        reasonCode: "tutor_not_enabled",
        reason:
          "AGENT_ENABLED_TUTORS is unset — production enables no tutor agent without its certification boundary",
      };
    }
    // dev: all canonical tutors allowed without cert plumbing
  } else if (!enabled.includes(tutorKey)) {
    return {
      available: false,
      reasonCode: "tutor_not_enabled",
      reason: `tutor "${tutorKey}" is not in AGENT_ENABLED_TUTORS`,
    };
  }
  const controls = await loadControls(db);
  const control = controls.get(tutorKey);
  if (control?.killSwitch) {
    return {
      available: false,
      reasonCode: "tutor_kill_switch",
      reason: control.reason || `tutor "${tutorKey}" is withheld by its kill switch`,
    };
  }
  if (control?.paused) {
    return {
      available: false,
      reasonCode: "tutor_paused",
      reason: control.reason || `tutor "${tutorKey}" is paused by an operator`,
    };
  }
  // Spec 5: a persisted lifecycle row is layer 4 — a stage outside the
  // learner-facing ladder (canary/production/degraded) withholds the agentic
  // surface (shadow serves no learner-facing traffic; disabled/eval-failed/
  // rolled-back stages refuse outright). Absent row = the profile registry's
  // compile-time state governs, exactly the pre-store behavior. The rollout
  // PERCENT is enforced separately at session open (it needs the learnerId).
  const lifecycle = await getTutorLifecycle(db, tutorKey);
  if (lifecycle && !LEARNER_FACING_STAGES.has(lifecycle.stage)) {
    return {
      available: false,
      reasonCode: "tutor_stage_withheld",
      reason:
        lifecycle.stage === "shadow"
          ? `persisted stage "shadow" serves no learner-facing traffic`
          : `persisted stage "${lifecycle.stage}" withholds agentic serving${lifecycle.reason ? ` (${lifecycle.reason})` : ""}`,
    };
  }
  return { available: true, reasonCode: "available", reason: "tutor agent available" };
}

/** Boot-time registry sanity: every canonical tutor has a valid profile. */
export function assertProfilesValidAtBoot(): void {
  const issues = validateAllTutorAgentProfiles();
  if (issues.length > 0) {
    const detail = issues
      .map((i) => `${i.tutorKey}: ${i.code} (${i.detail})`)
      .join("; ");
    throw new Error(`TutorAgentProfile registry is invalid — refusing to serve: ${detail}`);
  }
}

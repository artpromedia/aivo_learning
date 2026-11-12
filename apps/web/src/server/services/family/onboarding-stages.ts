/**
 * The canonical onboarding stage for a roster (client request OD-2 §1).
 *
 * The parent roster used to carry only a local "setup needed" flag derived
 * from this app's own evidence stores, so `/onboarding/setup` and the native
 * resume could not tell WHICH stage a returning parent was at and asked the
 * parent to choose. The stage is decided in one place, assessment-svc's
 * onboarding projection; this asks it for the caller's learners in one call
 * (`POST /api/assessments/onboarding/stages`).
 *
 * The request carries the CALLER's token, so assessment-svc authorizes each
 * learner itself: a learner the caller may not fully read comes back
 * `unavailable` and gets no stage here. Nothing is inferred when the service
 * is not configured, unreachable, refuses or answers in a shape this does not
 * recognise: the map is null and the roster simply carries no stage, which
 * the clients treat as unknown (they keep asking the parent to choose).
 */
import { getServiceSession, mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";

/** assessment-svc `ONBOARDING_STAGE_IDS`. */
export const ONBOARDING_STAGE_IDS = [
  "add_learner",
  "parent_assessment",
  "contributors",
  "official_record",
  "baseline",
  "profile_review",
  "brain_approval",
] as const;
export type OnboardingStageId = (typeof ONBOARDING_STAGE_IDS)[number];

export interface RosterOnboardingStage {
  onboardingStage: OnboardingStageId;
  setupComplete: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** assessment-svc bounds one batch. */
const BATCH = 20;

const isStageId = (v: unknown): v is OnboardingStageId =>
  typeof v === "string" && (ONBOARDING_STAGE_IDS as readonly string[]).includes(v);

/**
 * Stage per learner id, for the ids assessment-svc answered. Null when no
 * answer could be obtained at all. Ids that are not canonical learner ids
 * (this app's dev seed rows) are never sent and never get a stage.
 */
export async function fetchOnboardingStages(
  actor: { id: string; role: string },
  learnerIds: readonly string[],
): Promise<Map<string, RosterOnboardingStage> | null> {
  const ids = [...new Set(learnerIds.filter((id) => UUID_RE.test(id)))];
  if (ids.length === 0) return null;
  const base = serviceBaseUrl("assessment");
  if (!base) return null;
  const session = await getServiceSession();
  if (!session) return null;
  const token = session.accessToken ?? (await mintServiceToken(session));
  if (!token) return null;
  const url = buildUpstreamUrl(base, ["api", "assessments", "onboarding", "stages"], "");

  const stages = new Map<string, RosterOnboardingStage>();
  for (let i = 0; i < ids.length; i += BATCH) {
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/json",
          "content-type": "application/json",
          "x-aivo-user": actor.id,
          "x-aivo-active-role": actor.role,
        },
        body: JSON.stringify({ learnerIds: ids.slice(i, i + BATCH) }),
      });
    } catch {
      return null;
    }
    if (!res.ok) return null;
    let wire: { stages?: unknown };
    try {
      wire = (await res.json()) as { stages?: unknown };
    } catch {
      return null;
    }
    if (!wire || !Array.isArray(wire.stages)) return null;
    for (const row of wire.stages as Array<Record<string, unknown>>) {
      // A row this does not recognise is dropped, never guessed at.
      if (!row || typeof row.learnerId !== "string" || !isStageId(row.onboardingStage) || typeof row.setupComplete !== "boolean") {
        continue;
      }
      stages.set(row.learnerId, { onboardingStage: row.onboardingStage, setupComplete: row.setupComplete });
    }
  }
  return stages;
}

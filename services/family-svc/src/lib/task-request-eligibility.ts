/**
 * B12 (2026-09-17 final pack) — CURRENT-relationship eligibility for role
 * task requests.
 *
 * A recipient user id on a request row is a routing fact, not authority:
 * the audit probe showed a recipient whose care-team relationship had ended
 * could still read the private request note and complete the request. Every
 * read and completion re-derives the viewer's LIVE authority to the
 * request's learner at call time.
 *
 * Audit A01 / C01 fix round 4 (F3): "live" used to mean "an ACCEPTED legacy
 * learner_caregivers / learner_teachers / learner_therapists row exists" —
 * no canonical `learner_access_grants` tombstone, expiry or permission row
 * was consulted, so a REVOKED / EXPIRED / zero-permission canonical
 * relationship beside a stale legacy link still read the card, while a
 * canonical-grant-only caregiver and a district caseload clinician lost
 * theirs. The decision is now the canonical per-learner decision
 * (`authorizeLearnerRead`, lib/learner-read-access.ts) under the EXPLICIT
 * receiving policy of the request kind: the recipient may read / complete a
 * request only while they currently hold the authority to make the requested
 * contribution. A lookup failure is reported (`authorization_unavailable`),
 * never treated as "not eligible" silently nor as eligible.
 */
import type { AuthUser } from "../auth.js";
import {
  authorizeLearnerRead,
  IEP_INPUT_REQUEST_RECEIVE,
  OBSERVATION_REQUEST_RECEIVE,
  type LearnerReadDecision,
  type LearnerReadPolicy,
} from "./learner-read-access.js";
import type { TaskRequestKind } from "../routes/task-requests.js";

type FamilyDb = ReturnType<typeof import("@aivo/db").createDb>;

/** The claims a recipient decision needs (the route's verified claims, or a recipient id at creation). */
export type TaskRequestViewer = Pick<AuthUser, "tenantId" | "sub" | "role" | "learnerId">;

/** The EXPLICIT receiving policy a kind requires (see learner-read-access.ts). */
export function taskRequestReceivePolicy(kind: TaskRequestKind): LearnerReadPolicy {
  return kind === "observation_requested" ? OBSERVATION_REQUEST_RECEIVE : IEP_INPUT_REQUEST_RECEIVE;
}

/**
 * Whether `viewer` CURRENTLY holds the receiving authority a request of
 * `kind` about `learnerId` requires — the canonical per-learner decision.
 */
export async function decideTaskRequestRecipient(
  db: FamilyDb,
  viewer: TaskRequestViewer,
  kind: TaskRequestKind,
  learnerId: string,
): Promise<LearnerReadDecision> {
  return authorizeLearnerRead(db, viewer, learnerId, taskRequestReceivePolicy(kind));
}

export type TaskRequestEligibility =
  | { ok: true; eligible: (kind: TaskRequestKind, learnerId: string) => boolean }
  | { ok: false; reason: "authorization_unavailable" };

/**
 * Batched: the viewer's receiving decisions across the (kind, learner) pairs
 * of a request list — one canonical decision per distinct pair (the lists
 * are bounded to 100–200 rows, usually a handful of learners). A lookup
 * failure on ANY pair closes the whole list: the caller must refuse rather
 * than serve the rows it could decide as if they were the answer.
 */
export async function decideTaskRequestRecipients(
  db: FamilyDb,
  viewer: TaskRequestViewer,
  rows: ReadonlyArray<{ kind: TaskRequestKind | string; learnerId: string }>,
): Promise<TaskRequestEligibility> {
  const decided = new Map<string, boolean>();
  for (const row of rows) {
    const kind = row.kind as TaskRequestKind;
    const key = `${kind}:${row.learnerId}`;
    if (decided.has(key)) continue;
    let decision: LearnerReadDecision;
    try {
      decision = await decideTaskRequestRecipient(db, viewer, kind, row.learnerId);
    } catch {
      return { ok: false, reason: "authorization_unavailable" };
    }
    if (!decision.allow && decision.reason === "authorization_unavailable") {
      return { ok: false, reason: "authorization_unavailable" };
    }
    decided.set(key, decision.allow);
  }
  return { ok: true, eligible: (kind, learnerId) => decided.get(`${kind}:${learnerId}`) === true };
}

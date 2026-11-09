/**
 * Policy-version registry (GL-A7-4). Three unrelated free strings were
 * stamped into the same varchar column with no registry — nothing said which
 * policy identities exist, who owns them, or what kind of decision each one
 * makes. This is the closed registry; services pin their literals against it
 * with parity tests, and an unregistered policyVersion in a persisted record
 * is a contract violation.
 *
 * Additive-only: retiring an id keeps it here with `retired: true` so old
 * records stay resolvable forever.
 */

export interface PolicyVersionEntry {
  /** Exact literal stamped into policy_version columns. */
  id: string;
  /** Owning service. */
  owner: string;
  /** What kind of decision this policy identity makes. */
  kind:
    | "next-best-action"
    | "recommendation-candidates"
    | "monitor-classification"
    | "recommendation-propose"
    | "profile-synthesis"
    | "lesson-planning";
  retired?: boolean;
}

export const POLICY_VERSION_REGISTRY: readonly PolicyVersionEntry[] = [
  { id: "skill-sequencer/2", owner: "learning-svc", kind: "next-best-action" },
  { id: "adaptive-planner/1", owner: "learning-svc", kind: "lesson-planning" },
  { id: "candidate-policy-v2", owner: "recommendation-svc", kind: "recommendation-candidates" },
  { id: "downward-delivery-policy/1", owner: "recommendation-svc", kind: "recommendation-candidates" },
  { id: "monitor-policy-v1", owner: "recommendation-svc", kind: "monitor-classification" },
  { id: "tutor-propose-v1", owner: "recommendation-svc", kind: "recommendation-propose" },
  { id: "profile-synthesizer/1.0.0", owner: "assessment-svc", kind: "profile-synthesis" },
  { id: "main-brain-monitor-v1", owner: "mastery-svc", kind: "monitor-classification" },
] as const;

export const POLICY_VERSION_IDS = POLICY_VERSION_REGISTRY.map((e) => e.id) as readonly string[];

export function isRegisteredPolicyVersion(id: string): boolean {
  return POLICY_VERSION_IDS.includes(id);
}

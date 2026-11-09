/**
 * Shared-DB brain-approval sync (P0 — microservices topology teach gate).
 *
 * The web onboarding approve flow (clone.ts#approveBrainClone) writes ONLY the
 * WEB-LOCAL brain_states table — the web BFF has no connection to the shared
 * services database. But in the microservices topology, learning-svc gates
 * lesson-session starts on a SHARED-DB brain_states row existing (brain-svc
 * GET /api/brain/:learnerId 404 → 503 fail-closed) and gates learning-path
 * init on `canTeach(approval_status)` — and the ONLY production creator of a
 * shared row (brain-svc POST /api/brain/clone) is never called by the web
 * onboarding. Net: learner sessions could never start in topology (b).
 *
 * This module propagates the parent's approval — the REAL human gate that just
 * happened on the web — to the shared DB through family-svc
 * (`POST /api/family/learners/:learnerId/brain-approval`), which re-verifies
 * parent ownership server-side before upserting. The gate is not weakened:
 * the shared row is created/flipped only at the moment the verified parent
 * approves, exactly mirroring brain-svc's own approve semantics.
 *
 * Topology-aware and best-effort:
 *   - FAMILY_SVC_URL unset (self-contained topology a) → skipped, no-op.
 *   - family-svc unreachable / learner unknown to the shared DB (pure-local
 *     learner in a mixed topology) → logged, never fails the web approval.
 */
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";

export interface BrainApprovalSyncInput {
  learnerId: string;
  approvalStatus?: "approved" | "amended";
  /** Web-local profile fields used only when family-svc must CREATE the shared row. */
  functioningLevel?: string | null;
  masteryLevels?: Record<string, unknown> | null;
}

export interface BrainApprovalSyncResult {
  synced: boolean;
  reason?: string;
}

export async function syncBrainApprovalToFamilySvc(
  input: BrainApprovalSyncInput,
): Promise<BrainApprovalSyncResult> {
  const base = serviceBaseUrl("family");
  if (!base) return { synced: false, reason: "service_unconfigured" }; // topology (a): nothing to sync

  // Dynamic imports: session/token modules touch next/headers — only load them
  // once we know a sync is actually configured (keeps unit tests hermetic).
  const { getSession } = await import("@/lib/auth/session");
  const { mintServiceToken } = await import("@/lib/services/auth");
  const session = await getSession().catch(() => null);
  if (!session) return { synced: false, reason: "no_session" };
  const token = session.accessToken ?? (await mintServiceToken(session).catch(() => null));
  if (!token) return { synced: false, reason: "no_token" };

  const mastery =
    input.masteryLevels && Object.keys(input.masteryLevels).length > 0
      ? input.masteryLevels
      : undefined;
  try {
    const res = await fetch(
      buildUpstreamUrl(base, ["api", "family", "learners", input.learnerId, "brain-approval"], ""),
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          approvalStatus: input.approvalStatus ?? "approved",
          ...(input.functioningLevel ? { functioningLevel: input.functioningLevel } : {}),
          ...(mastery ? { masteryLevels: mastery } : {}),
        }),
      },
    );
    if (!res.ok) return { synced: false, reason: `http_${res.status}` };
    return { synced: true };
  } catch {
    return { synced: false, reason: "unreachable" };
  }
}

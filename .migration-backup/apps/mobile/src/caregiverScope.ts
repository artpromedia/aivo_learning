/**
 * Mobile caregiver scope — the same authority model web's CaregiverScope uses.
 *
 * Caregiver surfaces must NEVER resolve learners through the parent roster
 * (`listLearnersForParent`): a caregiver's reach is defined by ACCEPTED
 * access grants, each carrying an explicit permission set that the family can
 * narrow, suspend, or revoke at any time (CGV-01/CGV-03). This module wraps
 * the canonical wire endpoints (`/api/family/access/*`, shared with web's
 * `@/lib/api/wire/access`) in the mobile data layer's Result envelope so the
 * screens keep their loading/error/empty handling, and re-exports the
 * catalogue's `hasPermission` so gating logic is byte-identical with web.
 *
 * Authority is re-checked at read time: screens fetch grants on every mount /
 * reload — nothing here caches a permission decision.
 */
import {
  getEffectivePermissions,
  listAccessibleLearners,
} from "@/lib/api/wire/access";
import { hasPermission, type EffectivePermissionResult, type RelationshipKind } from "@/lib/contracts/learner-permissions";
import type { Result } from "@/lib/contracts/types";

export interface CaregiverLearnerRef {
  learnerId: string;
  relationship: RelationshipKind;
  status: string;
}

function fail<T>(message: string): Result<T> {
  return { status: "error", error: { code: "ACCESS_SCOPE", message, ref: "AIVO-ACCESS-SCOPE" } };
}

/** The learners this caregiver may see — ACCEPTED caregiver grants only. */
export async function listCaregiverLearners(): Promise<Result<CaregiverLearnerRef[]>> {
  try {
    const res = await listAccessibleLearners();
    return {
      status: "success",
      data: res.learners.filter((l) => l.relationship === "caregiver" && l.status === "ACCEPTED"),
    };
  } catch (e) {
    return fail((e as Error)?.message || "Could not load your shared learners.");
  }
}

/** The caller's effective grants/permissions on one learner (server-decided). */
export async function getCaregiverEffective(learnerId: string): Promise<Result<EffectivePermissionResult>> {
  try {
    return { status: "success", data: await getEffectivePermissions(learnerId) };
  } catch (e) {
    return fail((e as Error)?.message || "Could not load your access for this learner.");
  }
}

/** Same helper web's PermissionGuarded uses: granted iff at least one
 *  ACCEPTED grant carries the key. Absence of data ⇒ NOT granted. */
export { hasPermission };

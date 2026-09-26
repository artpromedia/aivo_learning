/**
 * Frontend-side mirror of `packages/security/src/learner-permissions.ts`.
 *
 * Re-exports the catalogue keys, presets and helper types as plain values.
 * The frontend imports from here (NOT from `@aivo/security` directly) so
 * the bundler doesn't pull node-only crypto modules into the client.
 */

export type SensitiveCategory =
  | "clinical"
  | "health"
  | "iep_record"
  | "education_record"
  | "legal_consent";

export type RelationshipKind =
  | "caregiver"
  | "district_therapist"
  | "parent_invited_therapist"
  | "district_teacher"
  | "parent_invited_teacher"
  | "guardian";

export type GrantStatus =
  | "DRAFT"
  | "PENDING"
  | "ACCEPTED"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED"
  | "SUSPENDED"
  | "REVOKED";

export interface AccessGrantSummary {
  id: string;
  learnerId: string;
  relationship: RelationshipKind;
  invitationSource: "parent_invited" | "district" | "sso_rostered" | "platform_seeded";
  status: GrantStatus;
  organizationId: string | null;
  permissions: string[];
  grantedBy: string;
  userId: string;
  effectiveAt: string;
  expiresAt: string | null;
  preset?: string | null;
}

export interface AccessInvitationSummary {
  id: string;
  learnerId: string;
  relationship: RelationshipKind;
  invitationSource: "parent_invited" | "district" | "sso_rostered" | "platform_seeded";
  recipientEmail: string | null;
  recipientPhone: string | null;
  status:
    | "DRAFT"
    | "PENDING"
    | "ACCEPTED"
    | "DECLINED"
    | "EXPIRED"
    | "CANCELLED";
  preset: string | null;
  permissions: string[];
  expiresAt: string | null;
  publicRef: string | null;
  /** The grant an ACCEPTED invitation produced; null until accepted. */
  grantId?: string | null;
}

export interface EffectivePermissionResult {
  grants: AccessGrantSummary[];
}

/** A permission key is granted iff at least one ACCEPTED grant in the
 *  effective set carries it. */
export function hasPermission(
  effective: EffectivePermissionResult | undefined,
  key: string,
): boolean {
  if (!effective) return false;
  return effective.grants.some(
    (g) => g.status === "ACCEPTED" && g.permissions.includes(key),
  );
}

/** Cross-cutting helper: returns the highest-priority relationship that
 *  carries the permission (used by the UI to label the active scope). */
export function relationshipFor(
  effective: EffectivePermissionResult | undefined,
  key: string,
): RelationshipKind | null {
  if (!effective) return null;
  const order: RelationshipKind[] = [
    "guardian",
    "district_teacher",
    "district_therapist",
    "parent_invited_therapist",
    "caregiver",
    "parent_invited_teacher",
  ];
  for (const rel of order) {
    const g = effective.grants.find(
      (g) => g.relationship === rel && g.status === "ACCEPTED" && g.permissions.includes(key),
    );
    if (g) return rel;
  }
  return null;
}

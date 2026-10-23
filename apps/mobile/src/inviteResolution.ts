import type { PendingInvite } from "@mobile/shared";
import type { ResolvedInvitation } from "@/lib/api/wire/access";

export type ResolvedInvitationState = "pending" | "consumed" | "expired" | "fallback";

export function classifyResolvedInvitation(
  resolved: ResolvedInvitation | null,
  now: Date = new Date(),
): ResolvedInvitationState {
  if (!resolved) return "fallback";
  if (resolved.invitation.status === "EXPIRED") return "expired";
  if (resolved.invitation.matchedBy === "consumed_token") return "consumed";
  if (resolved.invitation.status !== "PENDING") return "consumed";
  return resolved.invitation.expiresAt && new Date(resolved.invitation.expiresAt) <= now
    ? "expired"
    : "pending";
}

export type AcceptFailureState = "consumed" | "expired" | "verification_required" | "wrong_account" | "reauth_required" | "seat_limit" | "failed";

export function acceptFailureState(error: unknown): AcceptFailureState {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "policy.denied_already_consumed") return "consumed";
  if (code === "policy.denied_status_expired") return "expired";
  // Same denial taxonomy as web (apps/web/src/lib/invites/reason.ts).
  if (code === "IDENTITY_VERIFICATION_REQUIRED" || code === "EMAIL_NOT_VERIFIED") return "verification_required";
  if (code === "WRONG_ACCOUNT" || code === "INVITEE_MISMATCH") return "wrong_account";
  if (code === "REAUTH_REQUIRED" || code === "SSO_REAUTH_REQUIRED") return "reauth_required";
  if (code === "SEAT_LIMIT_REACHED" || code === "ENTITLEMENT_REQUIRED") return "seat_limit";
  return "failed";
}

export function pendingInviteFromResolved(resolved: ResolvedInvitation): PendingInvite {
  const role =
    resolved.invitation.relationship === "caregiver"
      ? "caregiver"
      : resolved.invitation.relationship === "district_therapist" ||
          resolved.invitation.relationship === "parent_invited_therapist"
        ? "therapist"
        : resolved.invitation.relationship === "district_teacher" ||
            resolved.invitation.relationship === "parent_invited_teacher"
          ? "teacher"
          : "parent";
  return {
    role,
    learnerId: resolved.invitation.learnerId,
    invitedEmail: resolved.invitation.recipientEmail ?? undefined,
    invitedAt: undefined,
  };
}

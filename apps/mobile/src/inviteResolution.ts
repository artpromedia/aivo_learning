import type { PendingInvite } from "@mobile/shared";
import type { ResolvedInvitation } from "@/lib/api/wire/access";

export type ResolvedInvitationState = "pending" | "consumed" | "fallback";

export function classifyResolvedInvitation(
  resolved: ResolvedInvitation | null,
): ResolvedInvitationState {
  if (!resolved) return "fallback";
  return resolved.invitation.status === "PENDING" && resolved.invitation.matchedBy === "token"
    ? "pending"
    : "consumed";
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

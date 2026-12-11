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

export type AcceptFailureState = "consumed" | "expired" | "verification_required" | "sign_in_required" | "wrong_account" | "seat_limit" | "failed";

export function acceptFailureState(error: unknown): AcceptFailureState {
  const { code, status } = (error as { code?: unknown; status?: unknown } | null) ?? {};
  if (status === 403 && code === "verified_invitation_required") return "sign_in_required";
  if (code === "policy.denied_already_consumed") return "consumed";
  if (code === "policy.denied_status_expired") return "expired";
  // Same denial taxonomy as web (apps/web/src/lib/invites/reason.ts).
  if (code === "policy.denied_email_unverified") return "verification_required";
  if (code === "policy.denied_recipient_mismatch") return "wrong_account";
  if (code === "policy.denied_seat_limit") return "seat_limit";
  return "failed";
}

/**
 * The same taxonomy for a failed composite accept or decline
 * (api.acceptInvite / api.declineInvite). Those go through the shared
 * transport, which keeps the Result code as `SVC_<status>` and carries
 * family-svc's response body, its denial `code` included, in `details`. An
 * unverified invitee used to see the generic "We couldn't accept this
 * invitation" there. `status` is the upstream HTTP status, when known: a 409
 * means the single-use invitation was already used.
 */
export function compositeFailureState(
  error: { details?: unknown } | null | undefined,
  status: number | null,
): AcceptFailureState {
  const code = (error?.details as { code?: unknown } | null | undefined)?.code;
  const typed = acceptFailureState({ code, status });
  if (typed !== "failed") return typed;
  return status === 409 ? "consumed" : "failed";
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

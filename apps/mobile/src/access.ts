/**
 * Mobile access-grant client wrapper. Re-exports the web wire layer so the
 * caregiver and therapist mobile screens hit the same endpoints — with the
 * Bearer-token auth provider already wired by the mobile shell.
 */
export {
  listMyInvitations,
  listInvitationsForLearner,
  acceptInvitation,
  declineInvitation,
  resendInvitation,
  cancelInvitation,
  inviteCaregiver,
  inviteTherapist,
  listGrantsForLearner,
  updateGrantPermissions,
  suspendGrant,
  restoreGrant,
  revokeGrant,
  getGrantHistory,
  getEffectivePermissions,
  listAccessibleLearners,
  listMyCaseload,
  assignCaseload,
  removeCaseload,
  getCatalogue,
} from "@/lib/api/wire/access";
export {
  hasPermission as hasLearnerPermission,
  relationshipFor,
} from "@/lib/contracts/learner-permissions";
export type {
  AccessGrantSummary,
  AccessInvitationSummary,
  EffectivePermissionResult,
  RelationshipKind,
  GrantStatus,
} from "@/lib/contracts/learner-permissions";

/**
 * Test helper: drive a draft IEP through the FULL governed chain —
 * team derivation → reviews → approvals → parent consent → version-bound
 * signatures → activation gate. Used wherever a test needs an ACTIVE IEP the
 * legitimate way (the ungated promote path no longer exists).
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import type { Role } from "@/lib/contracts/types";
import { configureTeamForProfile, recordDecision, computeApprovalState } from "../approvals";
import { scheduleMeeting, captureSignature } from "../service";
import { activateIep } from "../activation";
import { transitionLifecycle } from "../lifecycle";

const actorRoleFor = (memberRole: string): Role => {
  switch (memberRole) {
    case "parent": return "parent";
    case "caregiver": return "caregiver";
    case "therapist": return "therapist";
    case "school_admin": return "school_admin";
    case "case_manager":
    case "teacher":
    default:
      return "teacher";
  }
};

export const memberActor = (personId: string, memberRole: string): Actor => ({
  id: personId,
  role: actorRoleFor(memberRole),
  tenantId: T,
});

/**
 * Walk profile `profileId` for `learnerId` from team_review (or draft) all the
 * way to ACTIVE. Assumes relationships exist so the team derives at least one
 * approver and one parent. Returns the activation result.
 */
export async function driveToActive(db: Db, learnerId: string, profileId: string) {
  const [profile] = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, T), eq(s.iepProfiles.id, profileId)));
  if (!profile) throw new Error(`driveToActive: profile ${profileId} missing`);
  if (profile.lifecycleState === "draft") {
    await transitionLifecycle(db, T, profileId, "team_review", {
      actorId: "test-driver",
      reason: "test: open team review",
    });
  }

  const team = await configureTeamForProfile(db, T, learnerId, profileId);
  const active = team.filter((m) => m.active);
  const caseManager = active.find((m) => m.canApprove) ?? active[0];
  const cmActor = memberActor(caseManager.personId, caseManager.role);

  // A recorded meeting is an activation-gate requirement (attached to THIS profile).
  await scheduleMeeting(db, cmActor, learnerId, {
    title: "IEP team meeting",
    scheduledFor: new Date(Date.now() - 86_400_000).toISOString(),
    profileId,
  });

  const [fresh] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, profileId));
  const versionId = fresh.currentVersionId;
  if (!versionId) throw new Error("driveToActive: profile has no current version");

  // Reviews from every review-holding member (role-satisfaction only needs one
  // per role, but reviewing all is closest to the real journey).
  for (const member of active.filter((m) => m.canReview)) {
    await recordDecision(db, memberActor(member.personId, member.role), learnerId, {
      versionId,
      authority: "review",
      decision: "reviewed",
    });
  }
  // Approvals from every approver (quorum). The version author is barred from
  // self-approval — they abstain, shrinking the quorum pool.
  for (const member of active.filter((m) => m.canApprove)) {
    try {
      await recordDecision(db, memberActor(member.personId, member.role), learnerId, {
        versionId,
        authority: "approval",
        decision: "approved",
      });
    } catch (err) {
      if (err instanceof Error && err.message === "self_approval_prohibited") {
        await recordDecision(db, memberActor(member.personId, member.role), learnerId, {
          versionId,
          authority: "approval",
          decision: "abstained",
        });
      } else {
        throw err;
      }
    }
  }
  // Parent consent (one consent holder suffices under role satisfaction).
  const parent = active.find((m) => m.canConsent);
  if (parent) {
    await recordDecision(db, memberActor(parent.personId, parent.role), learnerId, {
      versionId,
      authority: "consent",
      decision: "consented",
    });
  }

  // Version-bound signatures: one signer per signature-required role.
  const signedRoles = new Set<string>();
  for (const member of active.filter((m) => m.signatureRequired)) {
    if (signedRoles.has(member.role)) continue;
    const [signer] = await db
      .select()
      .from(s.iepSigners)
      .where(and(eq(s.iepSigners.tenantId, T), eq(s.iepSigners.profileId, profileId), eq(s.iepSigners.personId, member.personId)));
    if (!signer) continue;
    await captureSignature(db, memberActor(member.personId, member.role), learnerId, {
      signerId: signer.id,
      typedName: `Signed by ${member.personId}`,
    });
    signedRoles.add(member.role);
  }

  const state = await computeApprovalState(db, T, profileId, versionId);
  if (!state.approvalsSatisfied || !state.signaturesComplete) {
    throw new Error(
      `driveToActive: chain incomplete — reviewers=${state.reviewersComplete} approvers=${state.approversComplete} consent=${state.consentComplete} signatures=${state.signaturesComplete} blockers=${state.openBlockingDiscussions}`,
    );
  }

  const result = await activateIep(db, cmActor, learnerId, profileId);
  if (!result.activated) {
    const failed = result.report.checks.filter((c) => !c.passed).map((c) => `${c.key}: ${c.detail}`);
    throw new Error(`driveToActive: gate blocked — ${failed.join(" | ")}`);
  }
  return result;
}

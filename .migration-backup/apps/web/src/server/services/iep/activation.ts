/**
 * Activation gate (ADR 0010, Phase 8).
 *
 * The ONLY way a draft becomes active. Replaces the legacy direct
 * `promoteToActive` with a server-enforced command that fails closed unless
 * every gate condition holds; the gate report enumerates every failure so the
 * UI can render the blocking checklist instead of a bypassable button.
 *
 * On success: the former active profile is superseded, the exact approved
 * version activates, the tutor access plan rebuilds, IEP_ACTIVATED publishes,
 * the team is notified, a signed downloadable artifact is frozen onto the
 * version row, and the whole thing is audited.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { isAdmin } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { transitionLifecycle, isLifecycleState } from "./lifecycle";
import { computeApprovalState, type ApprovalState } from "./approvals";
import { rebuildAccessPlan } from "./accessPlan";
import { completeTasks, queueNotifications } from "./notify";
import { assertLegacyIepWritesAllowed } from "./cutover";
import type { IepVersionContent } from "./versions";

export interface GateCheck {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface ActivationGateReport {
  canActivate: boolean;
  checks: GateCheck[];
  approval?: ApprovalState;
  versionId?: string;
}

/** Compliance validation over the version content (server-side, fail-closed). */
export function validateCompliance(content: IepVersionContent, profile: s.IepProfile): GateCheck[] {
  const checks: GateCheck[] = [];
  checks.push({
    key: "plaafp_present",
    label: "Present levels documented",
    passed: content.plaafp.length > 0,
    detail: content.plaafp.length > 0 ? `${content.plaafp.length} area(s)` : "No present-levels sections",
  });
  const unmeasurable = content.goals.filter((g) => !g.measure.trim() || !g.criteria.trim() || !g.baseline.trim() || !g.target.trim());
  checks.push({
    key: "goals_measurable",
    label: "Every goal is measurable (baseline, target, measure, criteria)",
    passed: content.goals.length > 0 && unmeasurable.length === 0,
    detail:
      content.goals.length === 0
        ? "No annual goals"
        : unmeasurable.length > 0
          ? `${unmeasurable.length} goal(s) missing measurable fields`
          : `${content.goals.length} measurable goal(s)`,
  });
  checks.push({
    key: "accommodations_present",
    label: "Accommodations documented",
    passed: content.accommodations.length > 0,
    detail: `${content.accommodations.length} accommodation(s)/modification(s)`,
  });
  checks.push({
    key: "monitoring_present",
    label: "Progress monitoring planned for every goal domain",
    passed:
      content.goals.length > 0 &&
      content.goals.every((g) => content.progressMonitoring.some((m) => m.goalDomain === g.domain)),
    detail: `${content.progressMonitoring.length} monitoring plan(s) for ${content.goals.length} goal(s)`,
  });
  checks.push({
    key: "review_date_future",
    label: "Annual review date is in the future",
    passed: profile.reviewDate.getTime() > Date.now(),
    detail: `review ${profile.reviewDate.toISOString().slice(0, 10)}`,
  });
  return checks;
}

/**
 * Evaluate every activation condition without side effects. Used by the
 * activate command AND by the UI checklist (same source of truth).
 */
export async function evaluateActivationGate(
  db: Db,
  actor: Actor,
  learnerId: string,
  profileId?: string,
): Promise<ActivationGateReport> {
  const fail = (key: string, label: string, detail: string): ActivationGateReport => ({
    canActivate: false,
    checks: [{ key, label, passed: false, detail }],
  });

  if (!(await assertCanReadLearner(db, actor, learnerId))) return fail("access", "Actor may access learner", "no active authorized relationship");

  const profiles = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.learnerId, learnerId)))
    .orderBy(desc(s.iepProfiles.updatedAt));
  const profile = profileId ? profiles.find((p) => p.id === profileId) : profiles.find((p) => p.lifecycleState === "approved");
  if (!profile) return fail("profile", "Approved IEP exists", "no profile in the approved lifecycle state");

  const checks: GateCheck[] = [];
  const state = isLifecycleState(profile.lifecycleState) ? profile.lifecycleState : "draft";
  checks.push({
    key: "lifecycle",
    label: "Profile is in the approved state",
    passed: state === "approved",
    detail: `current state: ${state}`,
  });

  // Actor authority: activation is a case-manager/admin power with approval
  // authority — never a generic writer, never an advisory member.
  const [membership] = await db
    .select()
    .from(s.iepTeamMembers)
    .where(
      and(
        eq(s.iepTeamMembers.tenantId, actor.tenantId),
        eq(s.iepTeamMembers.profileId, profile.id),
        eq(s.iepTeamMembers.personId, actor.id),
        eq(s.iepTeamMembers.active, true),
      ),
    );
  const hasAuthority = isAdmin(actor.role) || (!!membership && membership.canApprove && !membership.advisory);
  checks.push({
    key: "actor_authority",
    label: "Actor has activation authority",
    passed: hasAuthority,
    detail: hasAuthority ? (isAdmin(actor.role) ? `admin role ${actor.role}` : `team member ${membership?.role}`) : "requires an approving team role or admin",
  });

  if (!profile.currentVersionId) {
    checks.push({ key: "version", label: "An immutable version exists", passed: false, detail: "profile has no versions" });
    return { canActivate: false, checks };
  }
  const [version] = await db
    .select()
    .from(s.iepVersions)
    .where(and(eq(s.iepVersions.tenantId, actor.tenantId), eq(s.iepVersions.id, profile.currentVersionId)));
  if (!version) {
    checks.push({ key: "version", label: "An immutable version exists", passed: false, detail: "current version row missing" });
    return { canActivate: false, checks };
  }

  // Staleness: the version must still be the newest, and the evidence snapshot
  // it was drafted from must still be the learner's latest evidence set.
  const [newestVersion] = await db
    .select()
    .from(s.iepVersions)
    .where(and(eq(s.iepVersions.tenantId, actor.tenantId), eq(s.iepVersions.profileId, profile.id)))
    .orderBy(desc(s.iepVersions.versionNumber))
    .limit(1);
  checks.push({
    key: "version_current",
    label: "Version is the latest",
    passed: newestVersion?.id === version.id,
    detail: newestVersion?.id === version.id ? `v${version.versionNumber}` : `v${version.versionNumber} superseded by v${newestVersion?.versionNumber}`,
  });
  if (version.evidenceSnapshotId) {
    const [latestSnapshot] = await db
      .select()
      .from(s.iepEvidenceSnapshots)
      .where(and(eq(s.iepEvidenceSnapshots.tenantId, actor.tenantId), eq(s.iepEvidenceSnapshots.learnerId, learnerId)))
      .orderBy(desc(s.iepEvidenceSnapshots.evidenceSetVersion))
      .limit(1);
    checks.push({
      key: "evidence_current",
      label: "Evidence snapshot has not gone stale",
      passed: !latestSnapshot || latestSnapshot.id === version.evidenceSnapshotId,
      detail:
        !latestSnapshot || latestSnapshot.id === version.evidenceSnapshotId
          ? "draft reflects the latest evidence set"
          : "newer evidence arrived after this draft — regenerate or amend before activating",
    });
  }

  const content = version.content as unknown as IepVersionContent;
  checks.push(...validateCompliance(content, profile));

  // AI risk gate: the persisted quality-gate result must be clean.
  const aiMeta = (version.aiMeta ?? {}) as { qualityGate?: { passed?: boolean; failures?: string[] } };
  checks.push({
    key: "ai_risk",
    label: "No unresolved blocking AI-quality risk",
    passed: aiMeta.qualityGate?.passed !== false,
    detail: aiMeta.qualityGate?.passed === false ? (aiMeta.qualityGate.failures ?? []).join("; ") : "quality gate clean",
  });

  // Meetings: at least one recorded meeting for the profile.
  const meetings = await db.select().from(s.iepMeetings).where(eq(s.iepMeetings.profileId, profile.id));
  checks.push({
    key: "meeting_recorded",
    label: "A team meeting is recorded",
    passed: meetings.length > 0,
    detail: `${meetings.length} meeting record(s)`,
  });

  // Server-computed approval state: reviews, approvals, consent, blocking
  // discussions, and version-hash-bound signatures.
  const approval = await computeApprovalState(db, actor.tenantId, profile.id, version.id);
  checks.push({
    key: "reviews_complete",
    label: "All required reviewers completed review",
    passed: approval.reviewersComplete,
    detail: `${approval.members.filter((m) => m.canReview && ["reviewed", "approved", "abstained"].includes(m.reviewStatus)).length}/${approval.members.filter((m) => m.canReview).length} reviewers done`,
  });
  checks.push({
    key: "discussions_resolved",
    label: "All blocking discussions resolved",
    passed: approval.openBlockingDiscussions === 0,
    detail: `${approval.openBlockingDiscussions} open blocking discussion(s)`,
  });
  checks.push({
    key: "approvals_complete",
    label: "All required approvals recorded",
    passed: approval.approversComplete && approval.declines === 0,
    detail: approval.declines > 0 ? `${approval.declines} decline(s) on record` : approval.approversComplete ? "quorum met" : "quorum not met",
  });
  checks.push({
    key: "consent_recorded",
    label: "Parent consent recorded",
    passed: approval.consentComplete,
    detail: approval.consentComplete ? "consent on file" : "required parent consent missing or declined",
  });
  checks.push({
    key: "signatures_valid",
    label: "All required signatures valid for THIS version",
    passed: approval.signaturesComplete,
    detail: approval.signaturesComplete
      ? "every required signer signed this exact version"
      : "missing or version-mismatched signatures (a signature for an older version never carries forward)",
  });

  return {
    canActivate: checks.every((c) => c.passed),
    checks,
    approval,
    versionId: version.id,
  };
}

/* ── artifact ──────────────────────────────────────────────────────────────── */

const esc = (v: string): string =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Self-contained signed HTML artifact frozen onto the version at activation. */
export function renderSignedArtifact(
  learnerName: string,
  profile: s.IepProfile,
  version: s.IepVersionRow,
  content: IepVersionContent,
  signatures: Array<{ typedName: string; role: string; signedAt: Date }>,
): string {
  const goals = content.goals
    .map((g) => `<li><b>${esc(g.domain)}</b>: ${esc(g.text)}<br/><small>Baseline ${esc(g.baseline)} → Target ${esc(g.target)} · ${esc(g.measure)} · ${esc(g.criteria)}</small></li>`)
    .join("");
  const accoms = content.accommodations.filter((a) => a.enabled).map((a) => `<li>${esc(a.name)}${a.detail ? ` — ${esc(a.detail)}` : ""}</li>`).join("");
  const services = content.services
    .map((sv) => `<li>${esc(sv.name)} — ${sv.minutesPerWeek} min/wk, ${esc(sv.freq)}, ${esc(sv.setting)}</li>`)
    .join("");
  const sigs = signatures
    .map((sig) => `<li><i>${esc(sig.typedName)}</i> — ${esc(sig.role)} — signed ${sig.signedAt.toISOString()}</li>`)
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>Signed IEP v${version.versionNumber} — ${esc(learnerName)}</title>
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;max-width:860px;margin:32px auto;padding:0 24px;line-height:1.5}h2{border-bottom:2px solid #eee;padding-bottom:4px}</style></head><body>
<h1>Individualized Education Program — ${esc(learnerName)}</h1>
<p>School year ${esc(profile.schoolYear)} · Version v${version.versionNumber} · Version hash <code>${esc(version.versionHash)}</code> · Activated ${new Date().toISOString()}</p>
<h2>Summary</h2><p>${esc(content.summary)}</p>
<h2>Present Levels</h2>${content.plaafp.map((p) => `<h3>${esc(p.area)}</h3><p>${esc(p.text)}</p>`).join("")}
<h2>Annual Goals</h2><ul>${goals}</ul>
<h2>Accommodations & Modifications</h2><ul>${accoms}</ul>
<h2>Services</h2>${services ? `<ul>${services}</ul>` : "<p>None.</p>"}
<h2>Signatures (bound to version hash above)</h2><ul>${sigs}</ul>
<p><small>This artifact was generated at activation and is immutable. Any change to the IEP creates a new version requiring new signatures.</small></p>
</body></html>`;
}

/* ── the activation command ────────────────────────────────────────────────── */

export interface ActivationResult {
  activated: boolean;
  profileId?: string;
  versionId?: string;
  supersededProfileId?: string;
  report: ActivationGateReport;
}

export async function activateIep(db: Db, actor: Actor, learnerId: string, profileId?: string): Promise<ActivationResult> {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/activate");
  const report = await evaluateActivationGate(db, actor, learnerId, profileId);
  if (!report.canActivate || !report.versionId) return { activated: false, report };

  const [version] = await db
    .select()
    .from(s.iepVersions)
    .where(and(eq(s.iepVersions.tenantId, actor.tenantId), eq(s.iepVersions.id, report.versionId)));
  const profile = (
    await db
      .select()
      .from(s.iepProfiles)
      .where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.id, version.profileId)))
  )[0];

  // 1. Supersede the former active profile (its own lifecycle transition).
  let supersededProfileId: string | undefined;
  const others = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.learnerId, learnerId)));
  for (const other of others) {
    if (other.id === profile.id) continue;
    if (other.lifecycleState === "active" || other.lifecycleState === "amendment_proposed" || other.lifecycleState === "amendment_review") {
      // amendment states must return to active before supersession is legal —
      // walking backward is intentional here: the replacement IEP wins.
      if (other.lifecycleState !== "active") {
        await transitionLifecycle(db, actor.tenantId, other.id, "active", {
          actorId: actor.id,
          actorRole: actor.role,
          reason: "amendment workflow closed — profile superseded by a newly activated IEP",
        });
      }
      await transitionLifecycle(db, actor.tenantId, other.id, "superseded", {
        actorId: actor.id,
        actorRole: actor.role,
        reason: `superseded by activation of profile ${profile.id} v${version.versionNumber}`,
      });
      supersededProfileId = other.id;
      const [otherActive] = await db
        .select()
        .from(s.iepVersions)
        .where(and(eq(s.iepVersions.tenantId, actor.tenantId), eq(s.iepVersions.profileId, other.id), eq(s.iepVersions.status, "active")));
      if (otherActive) {
        await db
          .update(s.iepVersions)
          .set({ status: "superseded", supersededAt: new Date() })
          .where(eq(s.iepVersions.id, otherActive.id));
      }
    }
  }

  // 2. Activate: lifecycle approved → active; version row becomes the active document.
  await transitionLifecycle(
    db,
    actor.tenantId,
    profile.id,
    "active",
    {
      actorId: actor.id,
      actorRole: actor.role,
      reason: "activation gate passed — all reviews, approvals, consent, and version-bound signatures valid",
      versionId: version.id,
      evidenceSnapshotId: version.evidenceSnapshotId,
    },
    "approved",
  );
  const priorActiveVersions = await db
    .select()
    .from(s.iepVersions)
    .where(and(eq(s.iepVersions.tenantId, actor.tenantId), eq(s.iepVersions.profileId, profile.id), eq(s.iepVersions.status, "active")));
  for (const prior of priorActiveVersions) {
    await db.update(s.iepVersions).set({ status: "superseded", supersededAt: new Date() }).where(eq(s.iepVersions.id, prior.id));
  }

  // 3. Freeze the signed artifact onto the version.
  const [learner] = await db
    .select()
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, learnerId)));
  const learnerName = learner ? `${learner.firstName} ${learner.lastName}` : learnerId;
  const validSignatures = await db
    .select()
    .from(s.iepSignatures)
    .where(and(eq(s.iepSignatures.tenantId, actor.tenantId), eq(s.iepSignatures.profileId, profile.id)));
  const artifact = renderSignedArtifact(
    learnerName,
    profile,
    version,
    version.content as unknown as IepVersionContent,
    validSignatures
      .filter((sig) => sig.validity === "valid" && sig.versionId === version.id)
      .map((sig) => ({ typedName: sig.typedName, role: sig.role, signedAt: sig.signedAt })),
  );
  await db
    .update(s.iepVersions)
    .set({ status: "active", activatedAt: new Date(), signedArtifact: artifact })
    .where(eq(s.iepVersions.id, version.id));

  // 4. Rebuild the tutor access plan from the activated version.
  await rebuildAccessPlan(db, actor.tenantId, learnerId, version.id);

  // 5. Publish + notify + audit; resolve open signature/approval tasks.
  await publish(db, {
    type: EVENTS.IEP_ACTIVATED,
    tenantId: actor.tenantId,
    subjectId: learnerId,
    source: "iep-activation",
    payload: { profileId: profile.id, versionId: version.id, versionNumber: version.versionNumber, supersededProfileId: supersededProfileId ?? "" },
  });
  const team = await db
    .select()
    .from(s.iepTeamMembers)
    .where(and(eq(s.iepTeamMembers.tenantId, actor.tenantId), eq(s.iepTeamMembers.profileId, profile.id), eq(s.iepTeamMembers.active, true)));
  await queueNotifications(db, {
    tenantId: actor.tenantId,
    learnerId,
    kind: "iep_activated",
    subject: `${learnerName}'s IEP is now active (v${version.versionNumber})`,
    body: "Every required review, approval, consent, and signature is complete. The signed record is available for download; tutors now follow the updated plan.",
    deepLink: `/learners/${learnerId}/iep`,
    recipients: team.map((m) => ({ personId: m.personId, role: m.role })),
    dedupePrefix: `iep_activated:${version.id}`,
  });
  await completeTasks(db, actor.tenantId, {
    learnerId,
    kinds: ["review_assigned", "approval_required", "signature_required", "changes_requested", "draft_ready"],
    completedBy: actor.id,
  });
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "activate_iep",
    resource: `iep/version/${version.id}`,
    subjectId: learnerId,
    details: { profileId: profile.id, versionNumber: version.versionNumber, supersededProfileId: supersededProfileId ?? "" },
  });

  return { activated: true, profileId: profile.id, versionId: version.id, supersededProfileId, report };
}

/**
 * E4 × E2 — offline artifact revisions go through the REAL E2 revision
 * writer (writeArtifactRevision), and provenance is never taken from the
 * device. Regression for the review finding: a reconcile op could declare
 * `learner_authored` (with any byUserId) for an unchanged block that was an
 * accepted AI suggestion, turning supported work into "independent" for a
 * later rubric review.
 *
 * Proves: a learner's offline save keeps the server-carried attribution of
 * unchanged blocks (client `contributions` are ignored); an adult account
 * must declare one of the two whitelisted kinds or the op is invalid (work
 * preserved for review); a stale offline base preserves both versions as a
 * conflict; replaying the same op is a duplicate. Real Postgres.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import * as s from "@aivo/db";
import { eq } from "drizzle-orm";
import { qualifyArtifactEvidence } from "@aivo/aivo-intelligence-contracts";
import { reconcileOps } from "../src/services/offline/reconcile.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const skip = dbSuiteSkip();
const hex = () => randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "");

async function seed(db: any) {
  const [tenant] = await db.insert(s.tenants).values({ name: `e4-prov-${randomUUID().slice(0, 6)}`, type: "B2C_FAMILY" } as any).returning();
  const mk = async (role: string) =>
    (await db.insert(s.users).values({ tenantId: tenant.id, role, name: `Synthetic ${role}`, email: `e4p-${role}-${randomUUID()}@test.local` } as any).returning())[0];
  const parent = await mk("PARENT");
  const child = await mk("LEARNER");
  const [learner] = await db.insert(s.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "7" } as any).returning();
  const [project] = await db
    .insert(s.learnerProjects)
    .values({ tenantId: tenant.id, learnerId: learner.id, title: "Cell guide", drivingQuestion: "How do cells differ?", status: "active", createdByUserId: child.id, createdByKind: "learner", clientRequestId: "p" })
    .returning();
  const [artifact] = await db
    .insert(s.learnerProjectArtifacts)
    .values({ tenantId: tenant.id, learnerId: learner.id, projectId: project.id, kind: "writing", title: "Guide", status: "active", clientRequestId: "a" })
    .returning();
  // Head revision: b1 is an accepted AI suggestion, b2 the learner's own words.
  const [head] = await db
    .insert(s.learnerProjectArtifactRevisions)
    .values({
      tenantId: tenant.id, learnerId: learner.id, artifactId: artifact.id, revisionNumber: 1, status: "saved", authorKind: "learner", authorUserId: child.id, clientRevisionId: "r1",
      content: { blocks: [{ id: "b1", type: "text", text: "Plant cells also have a large vacuole." }, { id: "b2", type: "text", text: "Animal cells have no wall." }] },
      contentDigest: hex(),
      provenance: { contributions: [{ kind: "ai_suggestion_accepted", blockIds: ["b1"], tutorSlug: "spark" }, { kind: "learner_authored", blockIds: ["b2"] }], accessSupports: [] },
    })
    .returning();
  await db.update(s.learnerProjectArtifacts).set({ headRevisionId: head.id }).where(eq(s.learnerProjectArtifacts.id, artifact.id));
  const [pkg] = await db
    .insert(s.offlinePackages)
    .values({
      packageKey: `e4p.${randomUUID().slice(0, 8)}`, version: 1, status: "approved", reviewStatus: "reviewed", title: "Cells", subjectKey: "science", localFeedback: "none",
      serverStagePlan: { beats: [] }, clientStagePlan: { beats: [] }, contentVersion: `cv1:${"b".repeat(64)}`, validDays: 14, maxOfflineHours: 72,
    })
    .returning();
  const [lesson] = await db
    .insert(s.lessonSessions)
    .values({ tenantId: tenant.id, learnerId: learner.id, tutorSku: "offline_package", subject: "science", status: "CONTENT_READY", deliveryMode: "offline_package" } as any)
    .returning();
  const [grant] = await db
    .insert(s.offlinePackageGrants)
    .values({
      tenantId: tenant.id, learnerId: learner.id, accountUserId: child.id, deviceIdHash: hex(), packageId: pkg.id, packageVersion: 1, lessonSessionId: lesson.id, contentVersion: pkg.contentVersion,
      status: "ready", notAfter: new Date(Date.now() + 864e5), policy: { validDays: 14, maxOfflineHours: 72, rollbackToleranceSeconds: 300 }, manifestSignature: "sig", clientRequestId: "g",
    })
    .returning();
  return { tenant, learner, child, parent, artifact, head, grant };
}

const standing = { status: "ready", usable: true, reasons: [], quarantineIncidentId: null } as any;
const op = (opId: string, payload: Record<string, unknown>) => ({ opId, kind: "artifact_revision" as const, payload });

test("offline artifact revisions never take provenance from the device", { skip }, async () => {
  const db = s.createDb(process.env.DATABASE_URL!);
  try {
    const f = await seed(db);
    const sameContent = { blocks: [{ id: "b1", type: "text", text: "Plant cells also have a large vacuole." }, { id: "b2", type: "text", text: "Animal cells have no wall, but they do have a membrane." }] };
    // A learner device claims every block (including the accepted AI block) as its own, with a forged byUserId.
    const forgedUser = randomUUID();
    const forged = op("op-forged", {
      artifactId: f.artifact.id,
      clientRevisionId: "r2-offline",
      baseRevisionId: f.head.id,
      content: sameContent,
      contributions: [{ kind: "learner_authored", blockIds: ["b1", "b2"], byUserId: forgedUser }],
    });
    const { results } = await reconcileOps(db, { grant: f.grant, standing, accountAuthorized: true, actorUserId: f.child.id, authorKind: "learner", deviceId: "device-1", ops: [forged] });
    assert.equal(results[0].disposition, "accepted", JSON.stringify(results[0]));
    const [saved] = await db.select().from(s.learnerProjectArtifactRevisions).where(eq(s.learnerProjectArtifactRevisions.id, results[0].result.revisionId as string));
    const kinds = Object.fromEntries((saved.provenance.contributions as any[]).flatMap((c) => c.blockIds.map((b: string) => [b, c.kind])));
    assert.equal(kinds.b1, "ai_suggestion_accepted", "the unchanged accepted AI block keeps its attribution");
    assert.equal(kinds.b2, "learner_authored");
    assert.equal(JSON.stringify(saved.provenance).includes(forgedUser), false, "a client-supplied byUserId is never stored");
    for (const c of saved.provenance.contributions as any[]) if (c.byUserId) assert.equal(c.byUserId, f.child.id, "attribution is the verified actor");
    // And therefore a reviewed rubric can only ever rate it supported.
    const q = qualifyArtifactEvidence({ rubricReviewStatus: "reviewed", criterionSubjectKey: "science", objectiveRef: "MS-LS1-2", reviewerRelationship: "teacher", provenance: saved.provenance });
    assert.equal(q.evidenceClass, "supported");

    // Replay of the same op is a duplicate with one accepted effect.
    const replay = await reconcileOps(db, { grant: f.grant, standing, accountAuthorized: true, actorUserId: f.child.id, authorKind: "learner", deviceId: "device-1", ops: [forged] });
    assert.equal(replay.results[0].disposition, "duplicate");

    // An adult account must declare one of the two whitelisted kinds; otherwise the op is invalid and the work is preserved.
    const undeclared = await reconcileOps(db, {
      grant: f.grant, standing, accountAuthorized: true, actorUserId: f.parent.id, authorKind: "adult", deviceId: "device-1",
      ops: [op("op-adult-undeclared", { artifactId: f.artifact.id, clientRevisionId: "r3", baseRevisionId: saved.id, content: sameContent, contributions: [{ kind: "learner_authored", blockIds: ["b1", "b2"] }] })],
    });
    assert.equal(undeclared.results[0].disposition, "invalid");
    assert.equal(undeclared.results[0].reason, "adult_contribution_required");
    assert.ok((undeclared.results[0].result as any).preserved, "the adult's work is kept for review, not dropped");
    const declared = await reconcileOps(db, {
      grant: f.grant, standing, accountAuthorized: true, actorUserId: f.parent.id, authorKind: "adult", deviceId: "device-1",
      ops: [op("op-adult-declared", { artifactId: f.artifact.id, clientRevisionId: "r4", baseRevisionId: saved.id, content: { blocks: [...sameContent.blocks, { id: "b3", type: "text", text: "Typed for my child." }] }, adultContribution: "entered_for_learner" })],
    });
    assert.equal(declared.results[0].disposition, "accepted", JSON.stringify(declared.results[0]));
    const [adultRev] = await db.select().from(s.learnerProjectArtifactRevisions).where(eq(s.learnerProjectArtifactRevisions.id, declared.results[0].result.revisionId as string));
    assert.equal(adultRev.authorKind, "adult");
    assert.ok((adultRev.provenance.contributions as any[]).some((c) => c.kind === "adult_entered_for_learner"));

    // A stale offline base (another device saved first) preserves both versions.
    const stale = await reconcileOps(db, {
      grant: f.grant, standing, accountAuthorized: true, actorUserId: f.child.id, authorKind: "learner", deviceId: "device-2",
      ops: [op("op-stale", { artifactId: f.artifact.id, clientRevisionId: "r-stale", baseRevisionId: f.head.id, content: { blocks: [{ id: "b2", type: "text", text: "An offline edit from the tablet." }] } })],
    });
    assert.equal(stale.results[0].disposition, "conflict");
    const [artifactAfter] = await db.select().from(s.learnerProjectArtifacts).where(eq(s.learnerProjectArtifacts.id, f.artifact.id));
    assert.equal(artifactAfter.status, "conflicted");
    assert.equal(artifactAfter.headRevisionId, adultRev.id, "the head is not overwritten by the stale edit");
  } finally {
    await (db as any).$client?.end?.();
  }
});

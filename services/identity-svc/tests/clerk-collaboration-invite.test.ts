import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { and, eq } from "drizzle-orm";
import { auditEvents, closeDb, createDb, identityLinks, learnerCaregivers, learnerParents, learnerTeachers, learnerTherapists, learners, tenants, users } from "@aivo/db";
import type { ClerkUserProfile } from "../src/lib/clerk/client";
import type { VerifiedClerkToken } from "../src/lib/clerk/verify";
import { bootstrapClerkCollaborationInvite as bootstrap } from "../src/services/clerk-collaboration-invite";

test("verified collaboration invitation binds only its exact role, verified recipient, and live learner seat", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = createDb(process.env.DATABASE_URL!);
  const namespace = randomUUID();
  try {
    const [family] = await db.insert(tenants).values({ name: namespace, type: "B2C_FAMILY" }).returning();
    const [guardian] = await db.insert(users).values({ tenantId: family.id, name: "Inviter", role: "PARENT" }).returning();
    const [child] = await db.insert(users).values({ tenantId: family.id, name: "Learner", role: "LEARNER" }).returning();
    const [learner] = await db.insert(learners).values({ tenantId: family.id, userId: child.id, parentId: guardian.id, name: "Learner" }).returning();
    for (const role of ["CAREGIVER", "THERAPIST", "TEACHER", "PARENT"] as const) {
      const raw = randomUUID();
      const record = {
        tenantId: family.id, learnerId: learner.id, invitedBy: guardian.id,
        tokenHash: createHash("sha256").update(raw).digest("hex"), expiresAt: new Date(Date.now() + 86400000),
      };
      const email = role.toLowerCase() + "-" + namespace + "@example.test";
      if (role === "CAREGIVER") await db.insert(learnerCaregivers).values({ ...record, caregiverEmail: email });
      if (role === "THERAPIST") await db.insert(learnerTherapists).values({ ...record, therapistEmail: email });
      if (role === "TEACHER") await db.insert(learnerTeachers).values({ ...record, teacherEmail: email });
      if (role === "PARENT") await db.insert(learnerParents).values({ ...record, parentEmail: email });
      const subject = "user_" + randomUUID();
      const token: VerifiedClerkToken = {
        subject, issuer: "https://fixture.example.test", sessionId: "sess_" + randomUUID(),
        expiresAt: Math.floor(Date.now()/1000)+60, remainingSeconds: 60, authorizedParty: null,
      };
      const profile: ClerkUserProfile = {
        clerkUserId: subject, verifiedEmails: [email], verifiedPhones: [], primaryEmail: email,
        primaryPhone: null, identifierIds: {}, firstName: "Invited", lastName: null, imageUrl: null, externalId: null,
      };
      const wrong = await bootstrap(db, raw, token, { ...profile, verifiedEmails: ["another@example.test"] });
      assert.deepEqual(wrong, { ok: false, status: 403, error: "invite_email_mismatch" });
      const [first, retry] = await Promise.all([bootstrap(db, raw, token, profile), bootstrap(db, raw, token, profile)]);
      assert.ok(first.ok && retry.ok);
      assert.equal(first.user.role, role);
      assert.equal(first.user.id, retry.user.id);
      assert.notEqual(first.user.tenantId, family.id);
      assert.equal(first.learnerId, learner.id);
      assert.equal(first.invitedEmail, email);
      assert.equal(first.alreadyAccepted, false);
      if (role === "CAREGIVER") {
        // A receipt confirms only a grant the owning service already committed.
        await db.update(learnerCaregivers).set({ status: "ACCEPTED", caregiverUserId: first.user.id }).where(eq(learnerCaregivers.tokenHash, record.tokenHash));
        const redeemed = await bootstrap(db, raw, token, profile);
        assert.ok(redeemed.ok && redeemed.alreadyAccepted);
        await db.update(learnerCaregivers).set({ status: "REVOKED", revokedAt: new Date() }).where(eq(learnerCaregivers.tokenHash, record.tokenHash));
        const revoked = await bootstrap(db, raw, token, profile);
        assert.ok(!revoked.ok && revoked.status === 410);
      }
      if (role === "TEACHER") {
        await db.update(learnerTeachers).set({ expiresAt: new Date(0) }).where(eq(learnerTeachers.tokenHash, record.tokenHash));
        const expired = await bootstrap(db, raw, token, profile);
        assert.ok(!expired.ok && expired.status === 410);
      }
      const links = await db.select().from(identityLinks).where(and(eq(identityLinks.externalId, subject), eq(identityLinks.issuer, token.issuer)));
      assert.equal(links.length, 1);
      assert.equal(links[0]?.userId, first.user.id);
      assert.equal(links[0]?.migrationSource, "invitation");
      const registrations = await db.select().from(auditEvents).where(and(
        eq(auditEvents.userId, first.user.id), eq(auditEvents.eventType, "REGISTER"),
      ));
      assert.equal(registrations.length, 1);
    }
  } finally {
    await closeDb(db);
  }
});

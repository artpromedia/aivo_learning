import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  createDb,
  closeDb,
  tenants,
  users,
  learners,
  integrationConnections,
  integrationRosterMappings,
  studentMatchQueue,
} from "@aivo/db";
import {
  matchExternalStudents,
  resolveStudentMatchQueueItem,
} from "../instructional/student-matching.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const DATABASE_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

describe("D20 Phase B Proposal 3: automatic student matching (SIS ID -> email -> LTI) & school-admin queue", () => {
  it.skipIf(SKIP)(
    "real Postgres: matches by SIS ID, then email, then existing LTI link; queues unmatched & ambiguous; resolves cleanly and blocks cross-tenant learners",
    async () => {
      const db = createDb(DATABASE_URL!);
      const suffix = crypto.randomUUID().slice(0, 8);
      const [tenantA] = await db.insert(tenants).values({ name: `D20 P3 A ${suffix}` } as any).returning();
      const [tenantB] = await db.insert(tenants).values({ name: `D20 P3 B ${suffix}` } as any).returning();

      const [adminA] = await db
        .insert(users)
        .values({ tenantId: tenantA.id, email: `admin+${suffix}@p3a.test`, name: "Principal A", role: "SCHOOL_ADMIN" } as any)
        .returning();
      const [uSis] = await db
        .insert(users)
        .values({ tenantId: tenantA.id, email: `sis+${suffix}@p3a.test`, externalId: `SIS-${suffix}-1`, name: "Maya SIS", role: "LEARNER" } as any)
        .returning();
      const [uEmail] = await db
        .insert(users)
        .values({
          tenantId: tenantA.id,
          email: `email+${suffix}@p3a.test`,
          emailVerified: true,
          name: "Leo Email",
          role: "LEARNER",
        } as any)
        .returning();
      const [uUnverifiedEmail] = await db
        .insert(users)
        .values({
          tenantId: tenantA.id,
          email: `unverified+${suffix}@p3a.test`,
          emailVerified: false,
          name: "Unverified Email Learner",
          role: "LEARNER",
        } as any)
        .returning();
      const [uLti] = await db
        .insert(users)
        .values({ tenantId: tenantA.id, email: `lti+${suffix}@p3a.test`, name: "Sam LTI", role: "LEARNER" } as any)
        .returning();
      const [uManual] = await db
        .insert(users)
        .values({ tenantId: tenantA.id, email: `manual+${suffix}@p3a.test`, name: "Nadia Manual", role: "LEARNER" } as any)
        .returning();

      const [lSis] = await db
        .insert(learners)
        .values({ tenantId: tenantA.id, userId: uSis.id, parentId: adminA.id, name: "Maya SIS", gradeLevel: "5" } as any)
        .returning();
      const [lEmail] = await db
        .insert(learners)
        .values({ tenantId: tenantA.id, userId: uEmail.id, parentId: adminA.id, name: "Leo Email", gradeLevel: "5" } as any)
        .returning();
      const [_lUnverified] = await db
        .insert(learners)
        .values({
          tenantId: tenantA.id,
          userId: uUnverifiedEmail.id,
          parentId: adminA.id,
          name: "Unverified Email Learner",
          gradeLevel: "5",
        } as any)
        .returning();
      const [lLti] = await db
        .insert(learners)
        .values({ tenantId: tenantA.id, userId: uLti.id, parentId: adminA.id, name: "Sam LTI", gradeLevel: "5" } as any)
        .returning();
      const [lManual] = await db
        .insert(learners)
        .values({ tenantId: tenantA.id, userId: uManual.id, parentId: adminA.id, name: "Nadia Manual", gradeLevel: "5" } as any)
        .returning();

      // Cross-tenant learner with same SIS ID must NEVER be matched into tenantA
      const [adminB] = await db
        .insert(users)
        .values({ tenantId: tenantB.id, email: `admin+${suffix}@p3b.test`, name: "Principal B", role: "SCHOOL_ADMIN" } as any)
        .returning();
      const [uOther] = await db
        .insert(users)
        .values({ tenantId: tenantB.id, email: `other+${suffix}@p3b.test`, externalId: `SIS-${suffix}-OTHER`, name: "Other Kid", role: "LEARNER" } as any)
        .returning();
      const [lOther] = await db
        .insert(learners)
        .values({ tenantId: tenantB.id, userId: uOther.id, parentId: adminB.id, name: "Other Kid", gradeLevel: "5" } as any)
        .returning();

      const [connA] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenantA.id,
          connectorId: "canvas",
          connectorName: "Canvas",
          connectorType: "lms",
          status: "active",
          config: {},
        } as any)
        .returning();

      // Seed existing LTI/roster link for uLti
      await db.insert(integrationRosterMappings).values({
        connectionId: connA.id,
        externalType: "student",
        externalId: "ext-lti-1",
        aivoId: lLti.id,
        aivoType: "learner",
      } as any);

      try {
        const res = await matchExternalStudents(db, {
          tenantId: tenantA.id,
          connectionId: connA.id,
          provider: "canvas",
          students: [
            { externalStudentId: "ext-sis-1", sisId: `SIS-${suffix}-1`, email: "wrong@p3a.test", displayName: "Maya SIS" },
            { externalStudentId: "ext-email-1", email: `EMAIL+${suffix}@P3A.TEST`, displayName: "Leo Email" },
            { externalStudentId: "ext-unverified-1", email: `unverified+${suffix}@p3a.test`, displayName: "Unverified Email Learner" },
            { externalStudentId: "ext-lti-1", displayName: "Sam LTI" },
            { externalStudentId: "ext-unmatched-1", sisId: `SIS-${suffix}-OTHER`, displayName: "Nadia Unmatched" },
          ],
        });

        expect(res.matchedBySisId).toBe(1);
        expect(res.matchedByEmail).toBe(1);
        expect(res.matchedByExistingLink).toBe(1);
        expect(res.queuedUnmatched).toBe(2);

        // Verify queued items are pending: unverified email did NOT match, and tenantB's SIS-OTHER did NOT match
        const pending = await db
          .select()
          .from(studentMatchQueue)
          .where(and(eq(studentMatchQueue.tenantId, tenantA.id), eq(studentMatchQueue.status, "pending")));
        expect(pending).toHaveLength(2);
        const pendingExtIds = pending.map((p) => p.externalStudentId).sort();
        expect(pendingExtIds).toEqual(["ext-unmatched-1", "ext-unverified-1"]);
        const unmatchedRow = pending.find((p) => p.externalStudentId === "ext-unmatched-1")!;

        // Cross-tenant manual resolution is refused
        const crossRefuse = await resolveStudentMatchQueueItem(db, {
          tenantId: tenantA.id,
          queueItemId: unmatchedRow.id,
          actorUserId: adminA.id,
          action: "match",
          learnerId: lOther.id,
        });
        expect(crossRefuse).toEqual({ ok: false, error: "learner_not_in_tenant" });

        // Same-tenant school-admin resolution succeeds & creates roster mapping
        const resolved = await resolveStudentMatchQueueItem(db, {
          tenantId: tenantA.id,
          queueItemId: unmatchedRow.id,
          actorUserId: adminA.id,
          action: "match",
          learnerId: lManual.id,
        });
        expect(resolved).toEqual({ ok: true, status: "matched" });

        const [mapping] = await db
          .select()
          .from(integrationRosterMappings)
          .where(
            and(
              eq(integrationRosterMappings.connectionId, connA.id),
              eq(integrationRosterMappings.externalId, "ext-unmatched-1"),
            ),
          );
        expect(mapping?.aivoId).toBe(lManual.id);
      } finally {
        await db.delete(studentMatchQueue).where(eq(studentMatchQueue.tenantId, tenantA.id)).catch(() => {});
        await db.delete(integrationRosterMappings).where(eq(integrationRosterMappings.connectionId, connA.id)).catch(() => {});
        await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenantA.id)).catch(() => {});
        await db.delete(learners).where(eq(learners.tenantId, tenantA.id)).catch(() => {});
        await db.delete(learners).where(eq(learners.tenantId, tenantB.id)).catch(() => {});
        await db.delete(users).where(eq(users.tenantId, tenantA.id)).catch(() => {});
        await db.delete(users).where(eq(users.tenantId, tenantB.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenantA.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenantB.id)).catch(() => {});
        await closeDb(db);
      }
    },
  );
});

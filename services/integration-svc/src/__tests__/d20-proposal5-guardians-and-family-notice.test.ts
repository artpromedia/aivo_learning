import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import {
  createDb,
  closeDb,
  tenants,
  users,
  learners,
  integrationConnections,
  tenantStudentDataConsent,
  rosterGuardianContacts,
  integrationFamilyNotices,
} from "@aivo/db";
import {
  extractCleverGuardianContacts,
  syncGuardianContactsAndSendFamilyNotices,
  type FamilyNoticePayload,
} from "../services/guardian-notices.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const DATABASE_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

describe("D20 Phase B Proposal 5: Clever guardian contacts & idempotent family notice", () => {
  it("extractCleverGuardianContacts parses v3.0 roles.contact.student_relationships", () => {
    const contacts = extractCleverGuardianContacts([
      {
        id: "con-1",
        email: "Parent@Example.COM",
        name: { first: "Rosa", last: "Rivera" },
        roles: {
          contact: {
            phone: "+1-555-0100",
            student_relationships: [
              { student: "stu-1", relationship: "Parent", type: "Parent/Guardian" },
              { student: "stu-2", relationship: "Parent" },
            ],
          },
        },
      },
      { id: "stu-1", roles: { student: { grade: "5" } } },
    ]);
    expect(contacts).toHaveLength(2);
    expect(contacts[0]).toEqual({
      externalContactId: "con-1",
      externalStudentId: "stu-1",
      fullName: "Rosa Rivera",
      email: "parent@example.com",
      relationship: "Parent",
    });
    expect("phone" in contacts[0]).toBe(false);
  });

  it.skipIf(SKIP)(
    "real Postgres: requires district consent, upserts guardians, sends one idempotent notice naming provider, isolates cross-tenant learners, and records honest failure",
    async () => {
      const db = createDb(DATABASE_URL!);
      const suffix = crypto.randomUUID().slice(0, 8);
      const [tenantA] = await db.insert(tenants).values({ name: `D20 P5 A ${suffix}` } as any).returning();
      const [tenantB] = await db.insert(tenants).values({ name: `D20 P5 B ${suffix}` } as any).returning();

      const [parentA] = await db
        .insert(users)
        .values({ tenantId: tenantA.id, email: `p+${suffix}@a.test`, name: "Rosa Rivera", role: "PARENT" } as any)
        .returning();
      const [studentUserA] = await db
        .insert(users)
        .values({ tenantId: tenantA.id, email: `s+${suffix}@a.test`, name: "Maya Rivera", role: "LEARNER" } as any)
        .returning();
      const [learnerA] = await db
        .insert(learners)
        .values({ tenantId: tenantA.id, userId: studentUserA.id, parentId: parentA.id, name: "Maya Rivera", gradeLevel: "5" } as any)
        .returning();

      const [parentB] = await db
        .insert(users)
        .values({ tenantId: tenantB.id, email: `p+${suffix}@b.test`, name: "Other Parent", role: "PARENT" } as any)
        .returning();
      const [studentUserB] = await db
        .insert(users)
        .values({ tenantId: tenantB.id, email: `s+${suffix}@b.test`, name: "Other Kid", role: "LEARNER" } as any)
        .returning();
      const [learnerB] = await db
        .insert(learners)
        .values({ tenantId: tenantB.id, userId: studentUserB.id, parentId: parentB.id, name: "Other Kid", gradeLevel: "5" } as any)
        .returning();

      const [connA] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenantA.id,
          connectorId: "clever",
          connectorName: "Clever",
          connectorType: "sis",
          status: "active",
          config: {},
        } as any)
        .returning();

      const contacts = extractCleverGuardianContacts([
        {
          id: "con-1",
          email: `rosa+${suffix}@family.test`,
          name: { first: "Rosa", last: "Rivera" },
          roles: {
            contact: {
              student_relationships: [
                { student: "ext-stu-a", relationship: "Mother" },
                // Attempt to reference a learner in tenantB -> must be ignored
                { student: "ext-stu-b", relationship: "Mother" },
              ],
            },
          },
        },
      ]);

      const learnerMap = new Map<string, string>([
        ["ext-stu-a", learnerA.id],
        ["ext-stu-b", learnerB.id],
      ]);

      const sentPayloads: FamilyNoticePayload[] = [];

      try {
        // 1. Without live district consent -> skipped, 0 notices sent
        const noConsent = await syncGuardianContactsAndSendFamilyNotices(db, {
          tenantId: tenantA.id,
          connectionId: connA.id,
          provider: "clever",
          providerDisplayName: "Clever",
          contacts,
          learnerByExternalStudentId: learnerMap,
          sendNoticeFn: async (p) => {
            sentPayloads.push(p);
            return { ok: true };
          },
        });
        expect(noConsent.skippedNoConsent).toBe(true);
        expect(sentPayloads).toHaveLength(0);

        // 2. Grant live district consent -> first run fails delivery -> recorded honestly as 'failed'
        await db.insert(tenantStudentDataConsent).values({
          tenantId: tenantA.id,
          basis: "ferpa_school_official",
          recordedByUserId: parentA.id,
        } as any);

        const failedRun = await syncGuardianContactsAndSendFamilyNotices(db, {
          tenantId: tenantA.id,
          connectionId: connA.id,
          provider: "clever",
          providerDisplayName: "Clever",
          contacts,
          learnerByExternalStudentId: learnerMap,
          sendNoticeFn: async () => ({ ok: false }),
        });
        expect(failedRun.skippedNoConsent).toBe(false);
        expect(failedRun.noticesFailed).toBe(1);
        expect(failedRun.noticesSent).toBe(0);

        // 3. Retry succeeds -> sends 1 notice naming "Clever" (never touches tenantB learner!)
        const okRun = await syncGuardianContactsAndSendFamilyNotices(db, {
          tenantId: tenantA.id,
          connectionId: connA.id,
          provider: "clever",
          providerDisplayName: "Clever",
          contacts,
          learnerByExternalStudentId: learnerMap,
          sendNoticeFn: async (p) => {
            sentPayloads.push(p);
            return { ok: true };
          },
        });
        expect(okRun.noticesSent).toBe(1);
        expect(sentPayloads).toHaveLength(1);
        expect(sentPayloads[0].learnerId).toBe(learnerA.id);
        expect(sentPayloads[0].subject).toContain("Clever");
        expect(sentPayloads[0].body).toContain("Clever");

        // 4. Subsequent sync is idempotent -> 0 duplicate notices sent
        const repeatRun = await syncGuardianContactsAndSendFamilyNotices(db, {
          tenantId: tenantA.id,
          connectionId: connA.id,
          provider: "clever",
          providerDisplayName: "Clever",
          contacts,
          learnerByExternalStudentId: learnerMap,
          sendNoticeFn: async (p) => {
            sentPayloads.push(p);
            return { ok: true };
          },
        });
        expect(repeatRun.noticesSent).toBe(0);
        expect(repeatRun.noticesSkippedDuplicate).toBe(1);
        expect(sentPayloads).toHaveLength(1);
      } finally {
        await db.delete(integrationFamilyNotices).where(eq(integrationFamilyNotices.tenantId, tenantA.id)).catch(() => {});
        await db.delete(rosterGuardianContacts).where(eq(rosterGuardianContacts.tenantId, tenantA.id)).catch(() => {});
        await db.delete(tenantStudentDataConsent).where(eq(tenantStudentDataConsent.tenantId, tenantA.id)).catch(() => {});
        await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenantA.id)).catch(() => {});
        await db.delete(learners).where(eq(learners.id, learnerA.id)).catch(() => {});
        await db.delete(learners).where(eq(learners.id, learnerB.id)).catch(() => {});
        await db.delete(users).where(eq(users.tenantId, tenantA.id)).catch(() => {});
        await db.delete(users).where(eq(users.tenantId, tenantB.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenantA.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenantB.id)).catch(() => {});
        await closeDb(db);
      }
    },
  );
});

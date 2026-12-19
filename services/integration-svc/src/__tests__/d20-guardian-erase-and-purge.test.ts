/**
 * D20, counsel 2026-12-15. Before the production disconnect purge may be
 * switched on, `roster_guardian_contacts` and `integration_family_notices`
 * must be in the learner export and erase handlers, and the purge must take
 * the guardian contacts with the rest of the connection's data:
 *   - learner erasure removes the provider's student id and the guardian
 *     contact at once, and leaves no row with the student id but no learner;
 *   - a guardian linked to another learner keeps that learner's row;
 *   - the export carries both tables;
 *   - the disconnect purge removes the provider's guardian contacts with the
 *     tenant's last connection to that provider, and no other tenant's.
 */
import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import Fastify from "fastify";
import { eq, inArray } from "drizzle-orm";
import {
  createDb,
  closeDb,
  tenants,
  users,
  learners,
  integrationConnections,
  integrationDisconnectReceipts,
  integrationFamilyNotices,
  rosterGuardianContacts,
} from "@aivo/db";
import { eraseGuardianRecords, registerGovernanceRoutes } from "../routes/governance.js";
import {
  disconnectIntegrationConnection,
  runDueIntegrationDisconnectPurges,
} from "../services/disconnect-service.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const DATABASE_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const KEY = "d20-guardian-governance-key";

async function seedTenant(db: any, label: string, suffix: string) {
  const [tenant] = await db.insert(tenants).values({ name: `D20 guardian ${label} ${suffix}` } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, email: `p+${label}${suffix}@g.test`, name: "Rosa Rivera", role: "PARENT" } as any)
    .returning();
  const learnerRows = [];
  for (const name of ["Maya", "Leo"]) {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, email: `${name}+${label}${suffix}@g.test`, name, role: "LEARNER" } as any)
      .returning();
    const [l] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: u.id, parentId: parent.id, name, gradeLevel: "5" } as any)
      .returning();
    learnerRows.push(l);
  }
  const [conn] = await db
    .insert(integrationConnections)
    .values({
      tenantId: tenant.id,
      connectorId: "clever",
      connectorName: "Clever",
      connectorType: "sis",
      status: "active",
      config: {},
    } as any)
    .returning();
  const [maya, leo] = learnerRows;
  const contact = (learnerId: string | null, student: string) => ({
    tenantId: tenant.id,
    provider: "clever",
    externalContactId: "con-rosa",
    externalStudentId: student,
    learnerId,
    fullName: "Rosa Rivera",
    email: `rosa+${label}${suffix}@family.test`,
    relationship: "Mother",
  });
  // Rosa is the guardian of both children; one row is left from an earlier
  // learner link that was cleared, with Maya's provider student id on it.
  const [mayaContact, leoContact] = await db
    .insert(rosterGuardianContacts)
    .values([contact(maya.id, "stu-maya"), contact(leo.id, "stu-leo")])
    .returning();
  await db
    .insert(rosterGuardianContacts)
    .values({ ...contact(null, "stu-maya"), externalContactId: "con-rosa-old" });
  const notice = (learnerId: string, guardianContactId: string) => ({
    tenantId: tenant.id,
    connectionId: conn.id,
    learnerId,
    guardianContactId,
    recipientEmail: `rosa+${label}${suffix}@family.test`,
    providerDisplayName: "Clever",
    deliveryStatus: "sent",
    idempotencyKey: crypto.randomUUID(),
  });
  await db
    .insert(integrationFamilyNotices)
    .values([notice(maya.id, mayaContact.id), notice(leo.id, leoContact.id)]);
  return { tenant, parent, maya, leo, conn };
}

describe("D20 guardian contacts and family notices: learner export and erase, disconnect purge", () => {
  it.skipIf(SKIP)(
    "real Postgres: export carries both tables; erase removes the learner's rows and the unlinked student id, and keeps the sibling's",
    async () => {
      const db = createDb(DATABASE_URL!);
      const prevKey = process.env.INTERNAL_SERVICE_KEY;
      process.env.INTERNAL_SERVICE_KEY = KEY;
      const suffix = crypto.randomUUID().slice(0, 8);
      const app = Fastify({ logger: false });
      try {
        const a = await seedTenant(db, "a", suffix);
        const b = await seedTenant(db, "b", suffix);
        registerGovernanceRoutes(app, db as any);
        await app.ready();
        const call = (path: string, subjectId: string) =>
          app.inject({
            method: "POST",
            url: path,
            headers: { "x-internal-key": KEY },
            payload: { subjectId, subjectType: "learner", tenantId: a.tenant.id, dsarId: null },
          });

        const exp = await call("/__governance/export", a.maya.id);
        expect(exp.statusCode).toBe(200);
        const bundle = exp.json().bundle ?? exp.json().receipt?.bundle;
        expect(bundle.roster_guardian_contacts).toHaveLength(1);
        expect(bundle.roster_guardian_contacts[0]).toMatchObject({
          externalStudentId: "stu-maya",
          fullName: "Rosa Rivera",
          relationship: "Mother",
        });
        expect(bundle.integration_family_notices).toHaveLength(1);
        expect(Object.keys(bundle.integration_family_notices[0])).not.toContain("idempotencyKey");

        const erase = await call("/__governance/erase", a.maya.id);
        expect(erase.statusCode).toBe(200);
        const counts = erase.json().counts ?? erase.json().receipt?.counts;
        expect(counts.integration_family_notices).toBe(1);
        // Maya's row and the unlinked row with her provider student id.
        expect(counts.roster_guardian_contacts).toBe(2);

        const left = await db
          .select()
          .from(rosterGuardianContacts)
          .where(eq(rosterGuardianContacts.tenantId, a.tenant.id));
        expect(left.map((r: any) => r.externalStudentId)).toEqual(["stu-leo"]);
        expect(left[0].learnerId).toBe(a.leo.id);
        const notices = await db
          .select()
          .from(integrationFamilyNotices)
          .where(eq(integrationFamilyNotices.tenantId, a.tenant.id));
        expect(notices.map((n: any) => n.learnerId)).toEqual([a.leo.id]);

        // Another tenant's rows for the same provider student id are untouched.
        const other = await db
          .select()
          .from(rosterGuardianContacts)
          .where(eq(rosterGuardianContacts.tenantId, b.tenant.id));
        expect(other).toHaveLength(3);
      } finally {
        await app.close();
        if (prevKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
        else process.env.INTERNAL_SERVICE_KEY = prevKey;
        await closeDb(db);
      }
    },
  );

  it.skipIf(SKIP)(
    "real Postgres: a failed unlinked-row delete rolls back the linked delete, and a retry removes both",
    async () => {
      const db = createDb(DATABASE_URL!);
      const suffix = crypto.randomUUID().slice(0, 8);
      try {
        const a = await seedTenant(db, "fa", suffix);
        // The third delete is the unlinked-row delete (notices, linked rows, unlinked rows).
        const failing = {
          transaction: (cb: (tx: any) => Promise<unknown>) =>
            (db as any).transaction((tx: any) => {
              let deletes = 0;
              const proxy = new Proxy(tx, {
                get(target, key) {
                  if (key === "delete") {
                    return (table: unknown) => {
                      deletes += 1;
                      if (deletes === 3) throw new Error("injected unlinked-row delete failure");
                      return target.delete(table);
                    };
                  }
                  const value = target[key];
                  return typeof value === "function" ? value.bind(target) : value;
                },
              });
              return cb(proxy);
            }),
        };
        await expect(eraseGuardianRecords(failing as any, a.maya.id)).rejects.toThrow(/injected/);

        const rows = async () =>
          db.select().from(rosterGuardianContacts).where(eq(rosterGuardianContacts.tenantId, a.tenant.id));
        const notices = async () =>
          db.select().from(integrationFamilyNotices).where(eq(integrationFamilyNotices.tenantId, a.tenant.id));
        // Nothing was committed: Maya's linked row still carries the student id.
        expect(await rows()).toHaveLength(3);
        expect(await notices()).toHaveLength(2);

        const retry = await eraseGuardianRecords(db as any, a.maya.id);
        expect(retry).toEqual({ notices: 1, contacts: 2 });
        const left = await rows();
        expect(left.map((r: any) => r.externalStudentId)).toEqual(["stu-leo"]);
        expect(left[0].learnerId).toBe(a.leo.id);
        expect((await notices()).map((n: any) => n.learnerId)).toEqual([a.leo.id]);
      } finally {
        await closeDb(db);
      }
    },
  );

  it.skipIf(SKIP)(
    "real Postgres: the purge takes the provider's guardian contacts with the tenant's last connection to it, and no other tenant's",
    async () => {
      const db = createDb(DATABASE_URL!);
      const suffix = crypto.randomUUID().slice(0, 8);
      try {
        const a = await seedTenant(db, "pa", suffix);
        const b = await seedTenant(db, "pb", suffix);
        const c = await seedTenant(db, "pc", suffix);
        // Tenant c keeps a second live Clever connection: its roster sync still
        // owns the guardian contacts, so they stay.
        await db.insert(integrationConnections).values({
          tenantId: c.tenant.id,
          connectorId: "clever",
          connectorName: "Clever (second district)",
          connectorType: "sis",
          status: "active",
          config: {},
        } as any);

        for (const t of [a, c]) {
          const res = await disconnectIntegrationConnection(db, {
            tenantId: t.tenant.id,
            connectionId: t.conn.id,
            actorUserId: t.parent.id,
            purgeWindowDays: 0,
            env: {},
          });
          expect(res.ok).toBe(true);
        }

        const off = await runDueIntegrationDisconnectPurges(db, { env: {} });
        expect(off.gateEnabled).toBe(false);
        expect(
          await db.select().from(rosterGuardianContacts).where(eq(rosterGuardianContacts.tenantId, a.tenant.id)),
        ).toHaveLength(3);

        const on = await runDueIntegrationDisconnectPurges(db, {
          env: { INTEGRATION_DISCONNECT_PURGE_ENABLED: "true" },
          now: new Date(Date.now() + 1000),
        });
        expect(on.gateEnabled).toBe(true);

        const count = async (tenantId: string) => ({
          contacts: (
            await db.select().from(rosterGuardianContacts).where(eq(rosterGuardianContacts.tenantId, tenantId))
          ).length,
          notices: (
            await db.select().from(integrationFamilyNotices).where(eq(integrationFamilyNotices.tenantId, tenantId))
          ).length,
        });
        expect(await count(a.tenant.id)).toEqual({ contacts: 0, notices: 0 });
        expect(await count(b.tenant.id)).toEqual({ contacts: 3, notices: 2 });
        expect(await count(c.tenant.id)).toEqual({ contacts: 3, notices: 0 });

        const receipts = await db
          .select()
          .from(integrationDisconnectReceipts)
          .where(inArray(integrationDisconnectReceipts.connectionId, [a.conn.id, c.conn.id]));
        const byConn = new Map(receipts.map((r: any) => [r.connectionId, r.summary]));
        expect(byConn.get(a.conn.id)).toMatchObject({ purgedGuardianContacts: 3 });
        expect(byConn.get(c.conn.id)).toMatchObject({ purgedGuardianContacts: 0 });
      } finally {
        await closeDb(db);
      }
    },
  );
});

/**
 * Consent decisions on a REAL PostgreSQL server (gated on DATABASE_URL; skips
 * on PGlite-only runs, FAILS without a database under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * consent-decision-authority.test.ts pins the decision rules on PGlite, which
 * runs every statement on one connection. Two things only a server with
 * independent connections can show:
 *
 *   - the one-active-decision-per-authority index is enforced by the database
 *     the deployed app actually uses, with the migrated web journal;
 *   - concurrent decision writes for one learner are serialized. Before the
 *     per-learner lock, two grants that read at the same moment both inserted
 *     an active decision: the second failed on the index and the guardian's
 *     double click answered 500. A withdrawal racing a grant could end nothing
 *     and still report that no consent remained.
 *
 *   DATABASE_URL=postgres://…/aivo_web_cert \
 *     pnpm exec vitest run src/server/__tests__/consent-decision-authority.pg.test.ts
 *
 * The database must be the web app's OWN (migrated here with the web journal).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { and, eq, sql } from "drizzle-orm";
import * as schema from "../db/schema";
import { pgSuiteDatabaseUrl } from "@/test/pg-gate";
import type { Db } from "../db/client";
import type { Actor } from "../core/rbac";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => ({ get: () => null }),
}));

const URL_ = pgSuiteDatabaseUrl(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
// T3: a per-run tenant (and learners under it) so a database an earlier run
// used, or a run going on at the same time, never shares a row with this one.
const T = `tenant-consent-pg-${crypto.randomUUID()}`;

describe.skipIf(!URL_)("consent decisions on real Postgres", () => {
  let connA: Db;
  let connB: Db;
  let consent: typeof import("../services/compliance/consent");
  const closers: Array<() => Promise<void>> = [];
  let n = 0;
  const kids: string[] = [];

  const guardian = (id: string): Actor => ({ id, role: "parent", tenantId: T });
  const district: Actor = { id: "district-admin-pg", role: "district_admin", tenantId: T };

  /** A fresh learner with one guardian. */
  async function learner(guardianId: string): Promise<string> {
    const id = `kid-consent-pg-${T}-${(n += 1)}`;
    kids.push(id);
    await connA.insert(schema.learners).values({ id, tenantId: T, firstName: "Kid", lastName: id, grade: "Grade 3", guardianIds: [guardianId] });
    return id;
  }
  const decisions = (learnerId: string) =>
    connA
      .select()
      .from(schema.consents)
      .where(and(eq(schema.consents.tenantId, T), eq(schema.consents.learnerId, learnerId)));
  const active = async (learnerId: string) => (await decisions(learnerId)).filter((r) => r.status === "active");

  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const open = async (): Promise<Db> => {
      const client = postgres(URL_!, { max: 6, onnotice: () => undefined });
      closers.push(() => client.end({ timeout: 5 }));
      return drizzle(client, { schema }) as unknown as Db;
    };
    connA = await open();
    await migrate(connA as never, { migrationsFolder: path.join(process.cwd(), "src", "server", "db", "migrations") });
    connB = await open();
    // Open every pooled connection now. Otherwise the first request on each
    // pool finishes its whole transaction while the others are still
    // connecting, and the "concurrent" cases below run one after another.
    for (const conn of [connA, connB]) {
      await Promise.all(Array.from({ length: 6 }, () => conn.execute(sql`SELECT pg_sleep(0.05)`)));
    }
    consent = await import("../services/compliance/consent");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  }, 180_000);

  afterAll(async () => {
    if (connA) {
      await connA.delete(schema.consentEvents).where(eq(schema.consentEvents.tenantId, T));
      await connA.delete(schema.consents).where(eq(schema.consents.tenantId, T));
      await connA.delete(schema.learners).where(eq(schema.learners.tenantId, T));
      // The consent service's domain events; audit_events is WORM and keeps its rows.
      await connA.delete(schema.eventLog).where(eq(schema.eventLog.tenantId, T));
    }
    for (const c of closers) await c();
    vi.restoreAllMocks();
  });

  it("decision authority is the guardian's or the organisation's, never a reader's", async () => {
    const kid = await learner("g-auth");
    expect(await consent.resolveConsentDecisionAuthority(connA, guardian("g-auth"), kid)).toEqual({ authority: "guardian", guardianIds: ["g-auth"] });
    expect(await consent.resolveConsentDecisionAuthority(connA, guardian("someone-else"), kid)).toBeNull();
    expect(await consent.resolveConsentDecisionAuthority(connA, district, kid)).toMatchObject({ authority: "district" });
    for (const role of ["teacher", "therapist", "caregiver"] as const) {
      expect(await consent.resolveConsentDecisionAuthority(connA, { id: `${role}-1`, role, tenantId: T }, kid)).toBeNull();
    }
    // Another tenant's district admin has no authority over this learner.
    expect(await consent.resolveConsentDecisionAuthority(connA, { ...district, tenantId: `${T}-other` }, kid)).toBeNull();
  });

  it("a grant returns a stable receipt, a repeat writes nothing, a wider scope supersedes, and the database refuses a second active decision", async () => {
    const kid = await learner("g-receipt");
    const g = guardian("g-receipt");
    const first = await consent.recordConsent(connA, g, { learnerId: kid, guardianId: g.id, method: "in_app_attestation" });
    expect(first).toMatchObject({
      status: "active",
      decisionAuthority: "guardian",
      scope: "ai_tutoring,data_processing",
      policyVersion: consent.CONSENT_POLICY_VERSION,
      supersededIds: [],
      alreadyRecorded: false,
    });

    const repeat = await consent.recordConsent(connB, g, { learnerId: kid, guardianId: g.id, method: "in_app_attestation" });
    expect(repeat).toMatchObject({ id: first.id, alreadyRecorded: true, supersededIds: [] });
    expect(await decisions(kid)).toHaveLength(1);

    const wider = await consent.recordConsent(connB, g, { learnerId: kid, guardianId: g.id, method: "in_app_attestation", scope: "third_party_ai" });
    expect(wider.scope).toBe("ai_tutoring,data_processing,third_party_ai");
    expect(wider.supersededIds).toEqual([first.id]);
    const rows = await decisions(kid);
    expect(rows.find((r) => r.id === first.id)).toMatchObject({ status: "superseded", supersededBy: wider.id });
    expect((await active(kid)).map((r) => r.id)).toEqual([wider.id]);

    // The index, not the service, is what refuses a duplicate.
    await expect(
      connA.insert(schema.consents).values({ tenantId: T, learnerId: kid, guardianId: g.id, method: "in_app_attestation", status: "active", decisionAuthority: "guardian" }),
    ).rejects.toThrow();

    // A scope or method outside the allowlist writes nothing.
    await expect(consent.recordConsent(connA, g, { learnerId: kid, guardianId: g.id, method: "in_app_attestation", scope: "everything" })).rejects.toMatchObject({ code: "UNSUPPORTED_CONSENT_SCOPE" });
    await expect(consent.recordConsent(connA, g, { learnerId: kid, guardianId: g.id, method: "district_authority", decisionAuthority: "guardian" })).rejects.toMatchObject({ code: "UNSUPPORTED_CONSENT_METHOD" });
    expect(await decisions(kid)).toHaveLength(2);
  });

  it("concurrent grants for one learner on separate connections all succeed and leave exactly one active decision", async () => {
    const g = guardian("g-race");
    let kid = "";
    // Eight grants at once, alternating connection and scope, for four
    // learners in turn. Before the per-learner lock the loser of a pair failed
    // on the unique index.
    for (let round = 0; round < 4; round += 1) {
      kid = await learner(g.id);
      const settled = await Promise.allSettled(
        Array.from({ length: 8 }, (_, i) =>
          consent.recordConsent(i % 2 ? connA : connB, g, {
            learnerId: kid,
            guardianId: g.id,
            method: "in_app_attestation",
            ...(i % 2 ? { scope: "third_party_ai" } : {}),
          }),
        ),
      );
      expect(settled.filter((r) => r.status === "rejected").map((r) => String((r as PromiseRejectedResult).reason))).toEqual([]);
      expect(await active(kid)).toHaveLength(1);
    }

    const live = await active(kid);
    expect(live).toHaveLength(1);
    // Every scope any of the grants carried is on the decision that stands.
    expect(live[0].scope).toBe("ai_tutoring,data_processing,third_party_ai");
    const rows = await decisions(kid);
    for (const row of rows.filter((r) => r.id !== live[0].id)) {
      expect(row.status).toBe("superseded");
      expect(row.supersededBy).toBeTruthy();
      expect(row.revokedAt).not.toBeNull();
    }
    // The ledger has one granted event per decision row and one superseded event per retired row.
    const events = await connA.select().from(schema.consentEvents).where(and(eq(schema.consentEvents.tenantId, T), eq(schema.consentEvents.learnerId, kid)));
    expect(events.filter((e) => e.event === "granted")).toHaveLength(rows.length);
    expect(events.filter((e) => e.event === "superseded")).toHaveLength(rows.length - 1);
  });

  it("a withdrawal racing a grant never leaves two active decisions and never reports an ended row as standing", async () => {
    const g = guardian("g-withdraw-race");
    for (let round = 0; round < 6; round += 1) {
      const kid = await learner(g.id);
      await consent.recordConsent(connA, g, { learnerId: kid, guardianId: g.id, method: "in_app_attestation" });
      const [withdrawal, grant] = await Promise.allSettled([
        consent.revokeConsent(connA, g, kid, { decisionAuthority: "guardian" }),
        consent.recordConsent(connB, g, { learnerId: kid, guardianId: g.id, method: "in_app_attestation", scope: "third_party_ai" }),
      ]);
      expect(withdrawal.status).toBe("fulfilled");
      expect(grant.status).toBe("fulfilled");
      const rows = await decisions(kid);
      const live = rows.filter((r) => r.status === "active");
      expect(live.length).toBeLessThanOrEqual(1);
      if (withdrawal.status === "fulfilled") {
        // Whatever the withdrawal says it ended is ended.
        for (const id of withdrawal.value.revokedIds) {
          expect(rows.find((r) => r.id === id)?.status).toBe("revoked");
        }
        expect(withdrawal.value.revoked).toBe(withdrawal.value.revokedIds.length > 0);
      }
      // No decision is both ended and standing, and none is left without a status the ledger knows.
      for (const row of rows) expect(["active", "revoked", "superseded"]).toContain(row.status);
    }
  });

  it("the organisation's permission and the guardian's consent are separate decisions with separate withdrawals", async () => {
    const kid = await learner("g-separate");
    const g = guardian("g-separate");
    const byGuardian = await consent.recordConsent(connA, g, { learnerId: kid, guardianId: g.id, method: "in_app_attestation" });
    const byDistrict = await consent.recordConsent(connB, district, { learnerId: kid, guardianId: g.id, method: "district_authority", decisionAuthority: "district" });
    expect(byDistrict).toMatchObject({ decisionAuthority: "district", supersededIds: [] });
    expect((await active(kid)).map((r) => r.decisionAuthority).sort()).toEqual(["district", "guardian"]);

    // The district withdraws its own decision only.
    const districtOut = await consent.revokeConsent(connA, district, kid, { decisionAuthority: "district" });
    expect(districtOut).toEqual({ revoked: true, revokedIds: [byDistrict.id], active: true });
    expect((await active(kid)).map((r) => r.id)).toEqual([byGuardian.id]);

    // A guardian's withdrawal ends every decision that stands, the district's included.
    await consent.recordConsent(connB, district, { learnerId: kid, guardianId: g.id, method: "district_authority", decisionAuthority: "district" });
    const guardianOut = await consent.revokeConsent(connB, g, kid, { decisionAuthority: "guardian" });
    expect(guardianOut.revoked).toBe(true);
    expect(guardianOut.revokedIds).toHaveLength(2);
    expect(guardianOut.active).toBe(false);
    expect(await active(kid)).toEqual([]);
    expect(await consent.hasActiveConsent(connA, T, kid)).toBe(false);
    // The lock is transaction-scoped: no consent-decision lock of any learner
    // this suite wrote is left held, on either connection or anywhere else.
    // T3: counted per lock key in THIS database, not every advisory lock on
    // the server — a migration lock another suite holds on the same server
    // (provisionTestDatabase takes one) failed this case before.
    const keys = kids.map((kid) => sql`hashtext(${`${T}:${kid}`})::oid`);
    const [{ held }] = (await connA.execute(sql`
      SELECT count(*)::int AS held FROM pg_locks
       WHERE locktype = 'advisory'
         AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
         AND classid = hashtext('aivo.web.consent_decision')::oid
         AND objsubid = 2
         AND objid IN (${sql.join(keys, sql`, `)})`)) as unknown as Array<{ held: number }>;
    expect(held).toBe(0);
  });
});

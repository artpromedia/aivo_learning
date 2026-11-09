/**
 * DPA sign-off tests (PRD gap H — enterprise compliance). A district's Data Processing Agreement
 * moves pending → signed → revoked; every transition is audited (SOC 2 evidence); and the whole
 * lifecycle is tenant-scoped (a different tenant's actor can neither see nor sign this tenant's DPA).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { recordDpa, signDpa, revokeDpa, listDpa, currentDpaStatus } from "../services/compliance/dpa";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const other: Actor = { id: "ppl-rivera", role: "district_admin", tenantId: "tenant-other" };

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

async function auditCount(tenantId: string, action: string): Promise<number> {
  const rows = await db
    .select()
    .from(s.auditEvents)
    .where(and(eq(s.auditEvents.tenantId, tenantId), eq(s.auditEvents.action, action)));
  return rows.length;
}

describe("DPA sign-off lifecycle", () => {
  it("records a DPA as pending and audits it", async () => {
    const dpa = await recordDpa(db, admin, { districtName: "Springfield USD", version: "2026-v1" });
    expect(dpa.status).toBe("pending");
    expect(dpa.tenantId).toBe(T);
    expect(dpa.signedAt).toBeNull();
    expect(await auditCount(T, "dpa_recorded")).toBe(1);
  });

  it("signs a pending DPA → signed + signedAt + signedByUserId, with an audit row", async () => {
    const dpa = await recordDpa(db, admin, { districtName: "Shelbyville USD", version: "2026-v1" });
    const signed = await signDpa(db, admin, { dpaId: dpa.id, signedByName: "Dana Okafor" });
    expect(signed).not.toBeNull();
    expect(signed!.status).toBe("signed");
    expect(signed!.signedAt).toBeInstanceOf(Date);
    expect(signed!.signedByUserId).toBe(admin.id);
    expect(signed!.signedByName).toBe("Dana Okafor");
    expect(await auditCount(T, "dpa_signed")).toBe(1);
  });

  it("revokes a DPA → revoked + revokedAt, with an audit row", async () => {
    const dpa = await recordDpa(db, admin, { districtName: "Capital City USD", version: "2026-v1" });
    await signDpa(db, admin, { dpaId: dpa.id, signedByName: "Dana Okafor" });
    const revoked = await revokeDpa(db, admin, { dpaId: dpa.id });
    expect(revoked).not.toBeNull();
    expect(revoked!.status).toBe("revoked");
    expect(revoked!.revokedAt).toBeInstanceOf(Date);
    expect(await auditCount(T, "dpa_revoked")).toBe(1);
  });
});

describe("DPA tenant isolation", () => {
  it("a different tenant's actor cannot see or sign this tenant's DPA", async () => {
    const dpa = await recordDpa(db, admin, { districtName: "Ogdenville USD", version: "2026-v1" });

    // other tenant cannot see it
    const otherList = await listDpa(db, other);
    expect(otherList.find((d) => d.id === dpa.id)).toBeUndefined();

    // other tenant cannot sign it (scoped update finds nothing)
    const sneak = await signDpa(db, other, { dpaId: dpa.id, signedByName: "Intruder" });
    expect(sneak).toBeNull();

    // it is untouched in the owning tenant
    const [fresh] = await db.select().from(s.dpaAgreements).where(eq(s.dpaAgreements.id, dpa.id));
    expect(fresh.status).toBe("pending");
    expect(fresh.signedByUserId).toBe("");

    // owning tenant sees it
    const ownList = await listDpa(db, admin);
    expect(ownList.find((d) => d.id === dpa.id)).toBeDefined();
  });
});

describe("currentDpaStatus reflects the latest agreement", () => {
  it("returns 'none' when no DPA exists, then the latest agreement's status", async () => {
    const fresh: Actor = { id: "ppl-fresh", role: "district_admin", tenantId: "tenant-fresh" };
    expect(await currentDpaStatus(db, fresh)).toBe("none");

    const dpa = await recordDpa(db, fresh, { districtName: "North Haverbrook USD", version: "2026-v1" });
    expect(await currentDpaStatus(db, fresh)).toBe("pending");

    await signDpa(db, fresh, { dpaId: dpa.id, signedByName: "Fresh Admin" });
    expect(await currentDpaStatus(db, fresh)).toBe("signed");

    await revokeDpa(db, fresh, { dpaId: dpa.id });
    expect(await currentDpaStatus(db, fresh)).toBe("revoked");
  });

  it("rejects illegal state transitions (sign only on pending; revoke is idempotent)", async () => {
    const t = "tenant-dpa-transitions";
    const a: Actor = { id: "ppl-trans", role: "district_admin", tenantId: t };

    // Signing a revoked DPA must be refused and leave it revoked (no contradictory signed+revokedAt).
    const d1 = await recordDpa(db, a, { districtName: "Ogdenville", version: "v1" });
    await revokeDpa(db, a, { dpaId: d1.id });
    const reSign = await signDpa(db, a, { dpaId: d1.id, signedByName: "X" });
    expect(reSign).toBeNull();
    const [afterReSign] = await db.select().from(s.dpaAgreements).where(eq(s.dpaAgreements.id, d1.id));
    expect(afterReSign.status).toBe("revoked");
    expect(afterReSign.revokedAt).toBeInstanceOf(Date);
    expect(afterReSign.signedByUserId ?? "").toBe("");

    // Re-signing an already-signed DPA must be refused and preserve the original signer.
    const d2 = await recordDpa(db, a, { districtName: "North Haverbrook", version: "v1" });
    await signDpa(db, a, { dpaId: d2.id, signedByName: "First Signer" });
    const reSign2 = await signDpa(db, a, { dpaId: d2.id, signedByName: "Second Signer" });
    expect(reSign2).toBeNull();
    const [afterReSign2] = await db.select().from(s.dpaAgreements).where(eq(s.dpaAgreements.id, d2.id));
    expect(afterReSign2.signedByName).toBe("First Signer");

    // Revoking an already-revoked DPA is idempotent (no second audit row).
    const revAudits1 = await auditCount(t, "dpa_revoked");
    await revokeDpa(db, a, { dpaId: d1.id });
    const revAudits2 = await auditCount(t, "dpa_revoked");
    expect(revAudits2).toBe(revAudits1);
  });
});

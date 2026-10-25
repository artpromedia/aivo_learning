/**
 * G-065 — the anonymized research export honors research consent.
 *
 *   * only learners with an active, currently effective
 *     `research_participation` consent on the canonical ledger are exported
 *     (no consent, revoked, expired, not-yet-effective and other consent
 *     types are all excluded);
 *   * `functioningLevel` is absent by default and released only under an
 *     active research_study protocol that has an ethics approval ref and
 *     lists the field in `population.exportFields`;
 *   * every export writes an access audit row carrying scope only.
 *
 * DB-backed (real Postgres via DATABASE_URL); skipped without it.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { auditEvents, consents, createDb, learners, measurementProtocols, tenants, users } from "@aivo/db";
import { signJWT, pseudonymFor, type PseudonymKeyring } from "@aivo/security";
import { buildApp } from "../index.js";

const SKIP = !process.env.DATABASE_URL;
const DB_URL = process.env.DATABASE_URL ?? "";

const TEST_KEY = "research-consent-export-key";
const KEYRING: PseudonymKeyring = { keys: { 1: TEST_KEY }, activeVersion: 1 };
const RUN = randomUUID().slice(0, 8);
const DAY = 24 * 60 * 60 * 1000;

let app: FastifyInstance;
let db: ReturnType<typeof createDb>;

const tenantId = randomUUID();
const otherTenantId = randomUUID();
const adminId = randomUUID();
const L = {
  consented: randomUUID(),
  consentedNonVerbal: randomUUID(),
  noConsent: randomUUID(),
  revoked: randomUUID(),
  expired: randomUUID(),
  notYetEffective: randomUUID(),
  otherType: randomUUID(),
};
const allLearners = Object.values(L);
const protocols = {
  releasing: randomUUID(),
  unlisted: randomUUID(),
  noEthics: randomUUID(),
  draft: randomUUID(),
  foreign: randomUUID(),
};

let districtToken: string;

const pseudonym = (learnerId: string) => pseudonymFor(learnerId, `research-export:${tenantId}`, KEYRING);

function protocolRow(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    protocolKey: `g065-${RUN}-${id.slice(0, 8)}`,
    tenantId,
    title: "G-065 export protocol",
    purpose: "research_study",
    status: "active",
    population: { exportFields: ["functioningLevel"] },
    governanceRefs: { consentPurpose: "research_participation", ethicsApprovalRef: "IRB-2026-065" },
    createdBy: adminId,
    ...overrides,
  };
}

beforeAll(async () => {
  if (SKIP) return;
  db = createDb(DB_URL);
  process.env.AIVO_PSEUDONYM_KEY_V1 = TEST_KEY;
  delete process.env.AIVO_PSEUDONYM_KEY_V2;

  await db.insert(tenants).values([
    { id: tenantId, name: `G065 Tenant ${RUN}`, type: "B2B_DISTRICT" },
    { id: otherTenantId, name: `G065 Other ${RUN}`, type: "B2B_DISTRICT" },
  ]);
  for (const [label, learnerId] of Object.entries(L)) {
    const parentId = randomUUID();
    const childId = randomUUID();
    await db.insert(users).values([
      { id: parentId, tenantId, name: `${label} parent`, role: "PARENT" },
      { id: childId, tenantId, name: `${label} child`, role: "LEARNER" },
    ]);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: childId,
      parentId,
      name: `${label} learner`,
      functioningLevel: learnerId === L.consentedNonVerbal ? "NON_VERBAL" : "SUPPORTED",
    });
  }
  const now = Date.now();
  const research = { tenantId, consentType: "research_participation", actorRole: "parent" };
  await db.insert(consents).values([
    { ...research, subjectId: L.consented, granted: true },
    { ...research, subjectId: L.consentedNonVerbal, granted: true, effectiveFrom: new Date(now - DAY), effectiveUntil: new Date(now + 30 * DAY) },
    { ...research, subjectId: L.revoked, granted: false, revokedAt: new Date(now - DAY) },
    { ...research, subjectId: L.expired, granted: true, effectiveFrom: new Date(now - 60 * DAY), effectiveUntil: new Date(now - DAY) },
    { ...research, subjectId: L.notYetEffective, granted: true, effectiveFrom: new Date(now + 7 * DAY) },
    { ...research, subjectId: L.otherType, consentType: "child_data_collection", granted: true },
  ]);
  await db.insert(measurementProtocols).values([
    protocolRow(protocols.releasing),
    protocolRow(protocols.unlisted, { population: { exportFields: ["enrolledAt"] } }),
    protocolRow(protocols.noEthics, { governanceRefs: { consentPurpose: "research_participation" } }),
    protocolRow(protocols.draft, { status: "draft" }),
    protocolRow(protocols.foreign, { tenantId: otherTenantId }),
  ]);

  districtToken = await signJWT({ sub: adminId, tenantId, role: "DISTRICT_ADMIN" });
  app = await buildApp();
  await app.ready();
});

afterAll(async () => {
  if (SKIP) return;
  await app?.close();
  await db.delete(measurementProtocols).where(inArray(measurementProtocols.id, Object.values(protocols)));
  await db.delete(consents).where(inArray(consents.subjectId, allLearners));
  await db.delete(learners).where(inArray(learners.id, allLearners));
  await db.delete(users).where(inArray(users.tenantId, [tenantId, otherTenantId]));
  await db.delete(tenants).where(inArray(tenants.id, [tenantId, otherTenantId]));
});

function fetchExport(query = "") {
  return app.inject({
    method: "GET",
    url: `/api/research/export/anonymized${query}`,
    headers: { authorization: `Bearer ${districtToken}` },
  });
}

describe.skipIf(SKIP)("anonymized export honors research consent (G-065)", () => {
  it("exports only learners with an active, effective research_participation consent", async () => {
    const res = await fetchExport();
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.consentType).toBe("research_participation");
    const ids = body.participants.map((p: any) => p.participantId);
    expect(ids.sort()).toEqual([pseudonym(L.consented), pseudonym(L.consentedNonVerbal)].sort());
    for (const excluded of [L.noConsent, L.revoked, L.expired, L.notYetEffective, L.otherType]) {
      expect(ids).not.toContain(pseudonym(excluded));
    }
  });

  it("omits functioningLevel by default", async () => {
    const res = await fetchExport();
    const body = res.json();
    expect(body.fields).toEqual(["participantId", "enrolledAt"]);
    for (const p of body.participants) expect(p).not.toHaveProperty("functioningLevel");
    expect(res.body).not.toContain("functioningLevel");
    expect(res.body).not.toContain("NON_VERBAL");
  });

  it("releases functioningLevel only under a governed protocol that lists it", async () => {
    const released = await fetchExport(`?protocolId=${protocols.releasing}`);
    expect(released.statusCode).toBe(200);
    const body = released.json();
    expect(body.fields).toEqual(["participantId", "functioningLevel", "enrolledAt"]);
    const byId = new Map(body.participants.map((p: any) => [p.participantId, p]));
    expect((byId.get(pseudonym(L.consentedNonVerbal)) as any).functioningLevel).toBe("NON_VERBAL");
    expect(body.participants).toHaveLength(2);

    for (const id of [protocols.unlisted, protocols.noEthics, protocols.draft]) {
      const res = await fetchExport(`?protocolId=${id}`);
      expect(res.statusCode).toBe(200);
      for (const p of res.json().participants) expect(p).not.toHaveProperty("functioningLevel");
    }
  });

  it("refuses a malformed or out-of-scope protocol", async () => {
    expect((await fetchExport("?protocolId=not-a-uuid")).statusCode).toBe(400);
    expect((await fetchExport(`?protocolId=${protocols.foreign}`)).statusCode).toBe(404);
    expect((await fetchExport(`?protocolId=${randomUUID()}`)).statusCode).toBe(404);
  });

  it("records an access audit row carrying scope only", async () => {
    await fetchExport();
    const rows = await db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.eventType, "RESEARCH_ANONYMIZED_EXPORT_ACCESSED"), eq(auditEvents.tenantId, tenantId)))
      .orderBy(desc(auditEvents.seq));
    expect(rows.length).toBeGreaterThan(0);
    const row = rows[0] as any;
    expect(row.userId).toBe(adminId);
    expect(row.resourceType).toBe("research_export");
    expect(row.details).toMatchObject({
      scope: "tenant",
      consentType: "research_participation",
      participantCount: 2,
      fields: ["participantId", "enrolledAt"],
      callerRole: "DISTRICT_ADMIN",
    });
    const serialized = JSON.stringify(row.details);
    for (const id of allLearners) {
      expect(serialized).not.toContain(id);
      expect(serialized).not.toContain(pseudonym(id));
    }
  });
});

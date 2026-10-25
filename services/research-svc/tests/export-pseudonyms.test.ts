/**
 * Workstream A3 (GL-A3-5) — the anonymized research export uses keyed,
 * tenant-scoped, stable pseudonyms instead of positional P-numbers.
 *
 * DB-backed (real Postgres via DATABASE_URL): seeds two tenants with one
 * research-consented learner each (the export only carries learners with an
 * active research_participation consent — see anonymized-export-consent) and
 * verifies — fail-closed 503 without a keyring, stable
 * `p<v>_<hex16>` participant ids, no raw learner uuids on the wire, and
 * district-admin exports scoped to their own tenant.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { createDb, tenants, users, learners, consents } from "@aivo/db";
import { signJWT, pseudonymFor, type PseudonymKeyring } from "@aivo/security";
import { eq } from "drizzle-orm";
import { buildApp } from "../src/index.js";

// Skipped without DATABASE_URL (CI runs these in the DB-backed job).
const SKIP = !process.env.DATABASE_URL;
const DB_URL = process.env.DATABASE_URL ?? "";

const TEST_KEY = "research-export-test-key";
const KEYRING: PseudonymKeyring = { keys: { 1: TEST_KEY }, activeVersion: 1 };

let app: FastifyInstance;
let db: ReturnType<typeof createDb>;

const tenantA = randomUUID();
const tenantB = randomUUID();
const learnerA = randomUUID();
const learnerB = randomUUID();
const seededLearnerIds = [learnerA, learnerB];

let platformToken: string;
let districtAToken: string;

async function seedLearner(tenantId: string, learnerId: string, label: string) {
  const parentId = randomUUID();
  const childUserId = randomUUID();
  await db.insert(users).values([
    { id: parentId, tenantId, name: `${label} Parent`, role: "PARENT" },
    { id: childUserId, tenantId, name: `${label} Child`, role: "LEARNER" },
  ]);
  await db.insert(learners).values({
    id: learnerId,
    tenantId,
    userId: childUserId,
    parentId,
    name: `${label} Learner`,
  });
}

beforeAll(async () => {
  if (SKIP) return;
  db = createDb(DB_URL);
  await db.insert(tenants).values([
    { id: tenantA, name: "Pseudonym Test Tenant A", type: "B2B_DISTRICT" },
    { id: tenantB, name: "Pseudonym Test Tenant B", type: "B2B_DISTRICT" },
  ]);
  await seedLearner(tenantA, learnerA, "A");
  await seedLearner(tenantB, learnerB, "B");
  // G-065: the export only carries learners with an active research consent.
  await db.insert(consents).values([
    { tenantId: tenantA, subjectId: learnerA, consentType: "research_participation", granted: true, actorRole: "parent" },
    { tenantId: tenantB, subjectId: learnerB, consentType: "research_participation", granted: true, actorRole: "parent" },
  ]);

  platformToken = await signJWT({ sub: randomUUID(), tenantId: tenantA, role: "PLATFORM_ADMIN" });
  districtAToken = await signJWT({ sub: randomUUID(), tenantId: tenantA, role: "DISTRICT_ADMIN" });

  process.env.AIVO_PSEUDONYM_KEY_V1 = TEST_KEY;
  delete process.env.AIVO_PSEUDONYM_KEY_V2;

  app = await buildApp();
  await app.ready();
});

afterAll(async () => {
  if (SKIP) return;
  await app?.close();
  for (const id of seededLearnerIds) {
    await db.delete(consents).where(eq(consents.subjectId, id));
    await db.delete(learners).where(eq(learners.id, id));
  }
  for (const t of [tenantA, tenantB]) {
    await db.delete(users).where(eq(users.tenantId, t));
    await db.delete(tenants).where(eq(tenants.id, t));
  }
});

async function fetchExport(token: string) {
  return app.inject({
    method: "GET",
    url: "/api/research/export/anonymized",
    headers: { authorization: `Bearer ${token}` },
  });
}

describe.skipIf(SKIP)("anonymized export pseudonymization", () => {
  it("fails closed with a 503 unavailable envelope when no keyring is configured", async () => {
    const saved = process.env.AIVO_PSEUDONYM_KEY_V1;
    delete process.env.AIVO_PSEUDONYM_KEY_V1;
    try {
      const res = await fetchExport(platformToken);
      expect(res.statusCode).toBe(503);
      const body = res.json();
      expect(body.unavailable.state).toBe("unavailable");
      expect(body.unavailable.reasonCodes).toContain("pseudonym-keyring-not-configured");
      expect(body.unavailable.fallback).toBe("none");
    } finally {
      process.env.AIVO_PSEUDONYM_KEY_V1 = saved;
    }
  });

  it("emits stable keyed pseudonyms, never raw learner ids or P-numbers", async () => {
    const res = await fetchExport(platformToken);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    const ids = body.participants.map((p: any) => p.participantId);

    for (const id of ids) expect(id).toMatch(/^p1_[0-9a-f]{16}$/);
    // No positional P-numbers and no raw uuids anywhere on the wire.
    expect(res.body).not.toMatch(/"P\d{4}"/);
    for (const raw of seededLearnerIds) expect(res.body).not.toContain(raw);

    // The seeded learners appear under their expected tenant-scoped pseudonyms.
    const expectedA = pseudonymFor(learnerA, `research-export:${tenantA}`, KEYRING);
    const expectedB = pseudonymFor(learnerB, `research-export:${tenantB}`, KEYRING);
    expect(ids).toContain(expectedA);
    expect(ids).toContain(expectedB);

    // Stability: a second export maps the same learners to the same ids.
    const again = await fetchExport(platformToken);
    const againIds = again.json().participants.map((p: any) => p.participantId);
    expect(againIds).toContain(expectedA);
    expect(againIds).toContain(expectedB);
  });

  it("scopes a district admin's export to their own tenant", async () => {
    const res = await fetchExport(districtAToken);
    expect(res.statusCode).toBe(200);
    const ids = res.json().participants.map((p: any) => p.participantId);
    const expectedA = pseudonymFor(learnerA, `research-export:${tenantA}`, KEYRING);
    const expectedB = pseudonymFor(learnerB, `research-export:${tenantB}`, KEYRING);
    expect(ids).toContain(expectedA);
    expect(ids).not.toContain(expectedB);
  });

  it("rotates: a new active key version changes the emitted pseudonyms", async () => {
    process.env.AIVO_PSEUDONYM_KEY_V2 = "rotated-key-material";
    try {
      const res = await fetchExport(platformToken);
      expect(res.statusCode).toBe(200);
      const ids = res.json().participants.map((p: any) => p.participantId);
      for (const id of ids) expect(id).toMatch(/^p2_[0-9a-f]{16}$/);
      const v1A = pseudonymFor(learnerA, `research-export:${tenantA}`, KEYRING);
      expect(ids).not.toContain(v1A);
    } finally {
      delete process.env.AIVO_PSEUDONYM_KEY_V2;
    }
  });
});

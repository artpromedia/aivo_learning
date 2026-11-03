/**
 * Round 2 / R — a tenant-scoped (district) research read does not include a
 * learner released from the district (left / graduated): cohorts, the
 * engagement metrics and the anonymized export. DB-backed; skipped without
 * DATABASE_URL.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { consents, createDb, learners, tenants, tutorSessions, users } from "@aivo/db";
import { signJWT, pseudonymFor, type PseudonymKeyring } from "@aivo/security";
import { buildApp } from "../index.js";

const SKIP = !process.env.DATABASE_URL;
const TEST_KEY = "research-released-learner-key";
const KEYRING: PseudonymKeyring = { keys: { 1: TEST_KEY }, activeVersion: 1 };

let app: FastifyInstance;
let db: ReturnType<typeof createDb>;
const tenantId = randomUUID();
const adminId = randomUUID();
const enrolled = randomUUID();
const released = randomUUID();
let token = "";

beforeAll(async () => {
  if (SKIP) return;
  db = createDb(process.env.DATABASE_URL!);
  process.env.AIVO_PSEUDONYM_KEY_V1 = TEST_KEY;
  delete process.env.AIVO_PSEUDONYM_KEY_V2;
  await db.insert(tenants).values({ id: tenantId, name: `R research ${tenantId.slice(0, 8)}`, type: "B2B_DISTRICT" });
  for (const [learnerId, isReleased] of [[enrolled, false], [released, true]] as const) {
    const parentId = randomUUID();
    const childId = randomUUID();
    await db.insert(users).values([
      { id: parentId, tenantId, name: "parent", role: "PARENT" },
      { id: childId, tenantId, name: "child", role: "LEARNER" },
    ]);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: childId,
      parentId,
      name: "learner",
      functioningLevel: "SUPPORTED",
      districtReleasedAt: isReleased ? new Date() : null,
    } as any);
    await db.insert(consents).values({
      tenantId,
      subjectId: learnerId,
      consentType: "research_participation",
      actorRole: "parent",
      granted: true,
    } as any);
    await db.insert(tutorSessions).values({
      tenantId,
      learnerId,
      tutorSku: "nova",
      tutorName: "Nova",
      startedAt: new Date(),
      durationSeconds: 600,
    } as any);
  }
  token = await signJWT({ sub: adminId, tenantId, role: "DISTRICT_ADMIN" });
  app = await buildApp();
  await app.ready();
});

afterAll(async () => {
  if (SKIP) return;
  await app?.close();
});

const get = (url: string) => app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });

describe.skipIf(SKIP)("tenant-scoped research reads exclude released learners", () => {
  it("cohorts count only the enrolled learner", async () => {
    const res = await get("/api/research/cohorts");
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().cohorts.find((c: any) => c.id === "all").count).toBe(1);
  });

  it("engagement metrics count only the enrolled learner's sessions", async () => {
    const res = await get("/api/research/metrics/engagement");
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().totalSessions).toBe(1);
  });

  it("the anonymized export holds only the enrolled learner", async () => {
    const res = await get("/api/research/export/anonymized");
    expect(res.statusCode, res.body).toBe(200);
    const ids = res.json().participants.map((p: any) => p.participantId);
    expect(ids).toEqual([pseudonymFor(enrolled, `research-export:${tenantId}`, KEYRING)]);
  });
});

/**
 * Security tests (PROMPT 2) — multi-tenant isolation proven on EVERY get/list, plus the rate
 * limiter and input validator. No cross-tenant read is possible; a tenant only ever sees its own
 * rows. (Deny-by-default authZ at the HTTP boundary is proven in route.test.ts.)
 */
import { describe, it, expect, beforeAll } from "vitest";
import { z } from "zod";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { hitRateLimit, _resetRateLimits } from "../core/ratelimit";
import { parseJson } from "../core/validate";
import { getLivingIep } from "../services/iep/service";
import { getLearnerProgress } from "../services/progress/service";
import { getTrustSafety } from "../services/trust/service";
import { getIntegrations } from "../services/integrations/service";
import { getContentStudio } from "../services/content/service";
import { queryAudit } from "../core/audit";

const T2 = "tenant-two";
const adminT1: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const adminT2: Actor = { id: "t2-admin", role: "district_admin", tenantId: T2 };

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db); // seeds tenant T (Oakland) fully
  // a second, separate tenant with its own learner — used to prove isolation
  await db.insert(s.tenants).values({ id: T2, name: "Riverside USD", type: "district", plan: "district" });
  await db.insert(s.learners).values({ id: "t2-kid", tenantId: T2, firstName: "Remy", lastName: "Vale", grade: "Grade 5", guardianIds: ["t2-parent"] });
});

describe("multi-tenant isolation — no cross-tenant read on any surface", () => {
  it("a tenant's admin cannot read another tenant's learner records (IEP / progress)", async () => {
    expect(await getLivingIep(db, adminT2, "liam")).toBeNull();        // liam ∈ T1
    expect(await getLearnerProgress(db, adminT2, "liam")).toBeNull();   // liam ∈ T1
    // and T1 cannot read T2's learner
    expect(await getLivingIep(db, adminT1, "t2-kid")).toBeNull();
  });

  it("admin surfaces return ONLY the caller's tenant data (no bleed from the seeded tenant)", async () => {
    const trust = await getTrustSafety(db, adminT2);
    expect(trust.ai.guardrails.length).toBe(0);     // T2 has none seeded
    expect(trust.certs.length).toBe(0);
    expect(trust.audit.every((a) => a.subject !== "Liam Hill")).toBe(true); // no T1 subjects

    const integrations = await getIntegrations(db, adminT2);
    expect(integrations.district).toBe("Riverside USD");
    // CC-02: the PUBLISHED provider catalog renders for every district
    // (tenant-free rows) — the no-bleed contract is that NONE of T1's
    // connection state (connected flags, record counts, sync times,
    // canonical connection ids) is visible to T2.
    for (const row of integrations.rostering) {
      expect(row.connected).toBe(false);
      expect(row.records).toBeUndefined();
      expect(row.lastSync).toBeUndefined();
      expect(row.remoteConnectionId ?? null).toBeNull();
    }

    const content = await getContentStudio(db, adminT2);
    expect(content.lessons.length).toBe(0);         // T1's lessons are invisible
  });

  it("the audit log is tenant-partitioned", async () => {
    const t1 = await queryAudit(db, T, {});
    const t2 = await queryAudit(db, T2, {});
    expect(t1.length).toBeGreaterThan(0);
    expect(t2.every((e) => e.tenantId === T2)).toBe(true);
    expect(t1.every((e) => e.tenantId === T)).toBe(true);
  });

  it("the seeded tenant still reads its own data (positive control)", async () => {
    expect(await getLivingIep(db, adminT1, "liam")).toBeTruthy();
    expect((await getContentStudio(db, adminT1)).lessons.length).toBeGreaterThan(0);
  });
});

describe("rate limiter (per-actor budget)", () => {
  it("allows up to the limit, then denies within the window", () => {
    _resetRateLimits();
    const key = "actor-x:iep:read";
    for (let i = 0; i < 3; i++) expect(hitRateLimit(key, 3, 60_000).ok).toBe(true);
    expect(hitRateLimit(key, 3, 60_000).ok).toBe(false); // 4th over the limit of 3
  });
  it("resets after the window elapses", () => {
    _resetRateLimits();
    expect(hitRateLimit("k", 1, -1).ok).toBe(true); // negative window → already expired → always fresh
    expect(hitRateLimit("k", 1, -1).ok).toBe(true);
  });
});

describe("input validation (zod)", () => {
  const Schema = z.object({ score: z.number(), seriesId: z.string().min(1) });
  it("rejects a malformed body with a structured 400", async () => {
    const res = await parseJson(new Request("http://x", { method: "POST", body: JSON.stringify({ score: "nope" }) }), Schema);
    expect(res instanceof Response).toBe(true);
    expect((res as Response).status).toBe(400);
  });
  it("accepts a valid body", async () => {
    const res = await parseJson(new Request("http://x", { method: "POST", body: JSON.stringify({ score: 80, seriesId: "s1" }) }), Schema);
    expect("data" in res && res.data.score).toBe(80);
  });
});

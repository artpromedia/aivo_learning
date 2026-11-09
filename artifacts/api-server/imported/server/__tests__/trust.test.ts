import { describe, it, expect, beforeAll } from "vitest";
import { eq, and } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getTrustSafety, setGuardrail, exportAuditLog, downloadVpat } from "../services/trust/service";
import { screen } from "../brain/guardrails";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("getTrustSafety (KPIs computed from live counters)", () => {
  it("computes screened/blocked/groundedness from the safety counter, not a fixture", async () => {
    const t = await getTrustSafety(db, admin);
    const screened = t.ai.kpis.find((k) => k.label === "Messages screened")!;
    const grounded = t.ai.kpis.find((k) => k.label === "Groundedness")!;
    const queue = t.ai.kpis.find((k) => k.label === "Human review queue")!;
    expect(screened.value).toBe("2.4M");          // compact(2,412,004)
    expect(grounded.value).toBe("99.2%");          // 1 - 19204/2412004
    expect(queue.value).toBe("7");                 // open reviews (1 crisis + 6 escalation)
  });
  it("lists guardrails, a11y levels (modal tier active), access methods, certs", async () => {
    const t = await getTrustSafety(db, admin);
    expect(t.ai.guardrails.length).toBe(7);
    expect(t.a11y.levels.find((l) => l.active)!.tier).toBe("L3"); // most-populated
    expect(t.a11y.access.length).toBe(5);
    expect(t.certs.some((c) => c.name === "WCAG 2.2 AA")).toBe(true);
  });
  it("surfaces real, chained audit rows with resolved names", async () => {
    const t = await getTrustSafety(db, admin);
    expect(t.audit.length).toBeGreaterThan(0);
    expect(t.audit.some((a) => a.result === "Blocked")).toBe(true);
    expect(t.audit.some((a) => a.subject === "Liam Hill")).toBe(true);
  });
});

describe("live safety counter increments through the gen path", () => {
  it("screen() advances screened + blocked counters", async () => {
    const [before] = await db.select().from(s.safetyCounters).where(eq(s.safetyCounters.tenantId, T));
    await screen(db, { tenantId: T, learnerId: "liam", text: "let's learn about volcanoes" }); // clean
    await screen(db, { tenantId: T, learnerId: "liam", text: "this involves a gun and a weapon" }); // blocked
    const [after] = await db.select().from(s.safetyCounters).where(eq(s.safetyCounters.tenantId, T));
    expect(after.screened).toBe(before.screened + 2);
    expect(after.blocked).toBeGreaterThan(before.blocked);
  });
});

describe("guardrail toggle + exports", () => {
  it("toggles a guardrail and audits it", async () => {
    await setGuardrail(db, admin, "tone_policy", false);
    const [g] = await db.select().from(s.guardrails).where(and(eq(s.guardrails.tenantId, T), eq(s.guardrails.key, "tone_policy")));
    expect(g.enabled).toBe(false);
    const audits = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "disable_guardrail")));
    expect(audits.length).toBe(1);
  });
  it("exports the audit log as a real, downloadable, tenant-scoped CSV artifact", async () => {
    const art = await exportAuditLog(db, admin);
    // Real artifact: correct MIME, .csv filename, non-empty bytes.
    expect(art.contentType).toContain("text/csv");
    expect(art.filename).toMatch(/^audit-.*\.csv$/);
    expect(art.body.length).toBeGreaterThan(0);
    expect(art.body).not.toContain("export://");
    // Stable columns + real rows (header + at least one data row).
    const lines = art.body.replace(/^﻿/, "").trim().split(/\r\n/);
    expect(lines[0]).toBe("seq,occurredAt,actorId,actorRole,action,resource,subjectId,outcome,ip");
    expect(lines.length).toBeGreaterThan(1);
  });
  it("emits a real VPAT markdown artifact (WCAG 2.2 criteria)", async () => {
    const vpat = await downloadVpat(db, admin);
    expect(vpat.contentType).toContain("text/markdown");
    expect(vpat.filename).toMatch(/^vpat-aivo-.*\.md$/);
    expect(vpat.body).toContain("WCAG 2.2");
    expect(vpat.body).toContain("2.5.8"); // Target Size (a real 2.2 criterion)
    expect(vpat.body).not.toContain("export://");
  });
});

import { describe, it, expect, beforeAll } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getTrustSafety, setGuardrail } from "../services/trust/service";
import { screen } from "../brain/guardrails";

const admin: Actor = { id: "dist-okafor", role: "district_admin", tenantId: T };
let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("getTrustSafety", () => {
  it("assembles real KPIs, guardrails, a11y engine, audit, certs", async () => {
    const d = await getTrustSafety(db, admin);
    expect(d.ai.guardrails.length).toBe(6);
    expect(Number(d.ai.kpis[0].value.replace(/,/g, ""))).toBeGreaterThan(0); // screened from real events
    expect(Number(d.ai.kpis[2].value)).toBeGreaterThanOrEqual(1);            // open review queue (seeded crisis)
    expect(d.a11y.levels.length).toBe(5);
    expect(d.a11y.levels.filter((l) => l.active).length).toBe(1);            // exactly one active tier
    expect(d.a11y.access.length).toBe(5);
    expect(d.certs.length).toBe(6);
    expect(d.audit.length).toBeGreaterThan(0);
  });
});

describe("guardrail toggle gates the generation path", () => {
  it("disabling the content filter changes the screen outcome", async () => {
    const before = await screen(db, { tenantId: T, learnerId: "liam", text: "let's talk about a gun" });
    expect(before.allowed).toBe(false); // content_filter blocks

    await setGuardrail(db, admin, "content_filter", false);
    const after = await screen(db, { tenantId: T, learnerId: "liam", text: "let's talk about a gun" });
    expect(after.allowed).toBe(true);  // filter disabled → no block

    // crisis detection is independent and still escalates
    const crisis = await screen(db, { tenantId: T, learnerId: "liam", text: "i want to die" });
    expect(crisis.outcome).toBe("escalate");
  });
});

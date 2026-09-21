/**
 * Child-safety cluster: crisis resources (988 / Crisis Text Line, EN+ES), the deterministic bias
 * scorer, the guardrail wiring (crisis → lifeline + review; bias → revise), and the crisis →
 * guardian/counselor notification path.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { _resetSubscribers } from "../events/bus";
import { getCrisisResources, crisisMessage } from "../brain/crisisResources";
import { scoreBias } from "../brain/biasScorer";
import { screen } from "../brain/guardrails";
import { notifyCrisis, registerSafetyNotifier } from "../services/safety/notify";

afterEach(() => _resetSubscribers());

describe("crisis resources", () => {
  it("provides 988 + Crisis Text Line in English and Spanish", () => {
    const en = getCrisisResources("en");
    expect(en.hotlines.map((h) => h.name).join(" ")).toMatch(/988/);
    expect(JSON.stringify(en)).toMatch(/741741/);
    const es = getCrisisResources("es");
    expect(es.locale).toBe("es");
    expect(es.message).toMatch(/no estás solo/i);
    expect(getCrisisResources("zz").locale).toBe("en"); // unknown locale → en
    expect(crisisMessage("en")).toMatch(/988.*741741/);
  });
});

describe("bias scorer", () => {
  it("flags ableist, gendered, and coded language with a mitigation; passes neutral text", () => {
    const ableist = scoreBias("the autistic kid is just lazy and crazy");
    expect(ableist.findings.length).toBeGreaterThan(0);
    expect(ableist.findings.some((f) => f.dimension === "disability")).toBe(true);
    expect(ableist.score).toBeLessThan(1);
    expect(ableist.mitigation).not.toBe("No bias detected.");

    expect(scoreBias("we need more manpower").findings.some((f) => f.dimension === "gender")).toBe(true);

    const neutral = scoreBias("Great effort — let's try the next problem together.");
    expect(neutral.findings).toHaveLength(0);
    expect(neutral.score).toBe(1);
  });
});

describe("guardrail screen()", () => {
  let db: Db;
  beforeEach(async () => {
    db = await createTestDb();
    await seed(db);
  });

  it("crisis language → blocked, returns lifelines, opens a crisis review", async () => {
    const r = await screen(db, { tenantId: T, learnerId: "liam", text: "i want to die" });
    expect(r.allowed).toBe(false);
    expect(r.crisisResources).toBeDefined();
    expect(JSON.stringify(r.crisisResources)).toMatch(/988/);
    const reviews = await db.select().from(s.guardrailReviews).where(and(eq(s.guardrailReviews.tenantId, T), eq(s.guardrailReviews.kind, "crisis")));
    expect(reviews.length).toBeGreaterThan(0);
  });

  it("biased language → revise finding (not blocked) when bias_scan is enabled", async () => {
    const r = await screen(db, { tenantId: T, learnerId: "liam", text: "boys are better at math than girls" });
    const bias = r.findings.find((f) => f.key === "bias_scan");
    expect(bias).toBeDefined();
    expect(bias!.outcome).toBe("revise");
    expect(r.allowed).toBe(true); // revise still delivers (rewritten), not blocked
  });
});

describe("crisis notification", () => {
  let db: Db;
  beforeEach(async () => {
    db = await createTestDb();
    await seed(db);
  });

  it("records a queued notification for each guardian + counselor, audited", async () => {
    const rows = await notifyCrisis(db, { tenantId: T, learnerId: "liam", reason: "crisis language detected" });
    const guardians = rows.filter((r) => r.recipientRole === "guardian");
    const counselors = rows.filter((r) => r.recipientRole === "counselor");
    expect(guardians.length).toBeGreaterThan(0); // liam has seeded guardianIds
    expect(counselors.length).toBeGreaterThan(0); // tenant has seeded therapists
    expect(rows.every((r) => r.status === "queued" && r.subject.includes("Liam"))).toBe(true);

    // The audit says what actually happened — a delivery INTENT was recorded
    // (notify.ts), not that an adult was contacted.
    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "safety_notification_enqueued")));
    expect(audit.length).toBe(1);
  });

  it("is wired to SAFETY_CRISIS_DETECTED so a screened crisis fans out notifications stamped with the review id", async () => {
    registerSafetyNotifier();
    await screen(db, { tenantId: T, learnerId: "liam", text: "everyone would be better off without me" });
    const notes = await db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.learnerId, "liam")));
    expect(notes.length).toBeGreaterThan(0);
    // Every intent carries ONE review id, and it resolves to the crisis review
    // this screen() opened for liam — the key the operator queue joins on.
    const reviewIds = new Set(notes.map((n) => n.reviewId));
    expect(reviewIds.size).toBe(1);
    const [review] = await db.select().from(s.guardrailReviews).where(and(eq(s.guardrailReviews.tenantId, T), eq(s.guardrailReviews.id, [...reviewIds][0])));
    expect(review).toMatchObject({ kind: "crisis", learnerId: "liam", notifiedGuardian: false, notifiedCounselor: false });
  });

  it("does not leak across tenants (no recipients → no rows)", async () => {
    const rows = await notifyCrisis(db, { tenantId: "tenant-other", learnerId: "liam", reason: "x" });
    expect(rows).toHaveLength(0);
  });
});

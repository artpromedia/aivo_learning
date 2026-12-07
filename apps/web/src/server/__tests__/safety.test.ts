/**
 * Child-safety cluster (AG13 / D14): verified crisis resources (no hard-coded
 * unverified numbers), deterministic bias scorer, always-on guardrails
 * screening both learner input and model output regardless of tenant toggle,
 * and D14 routing (abuse disclosures never go to guardians by default; child
 * words never appear in notification bodies).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { LEARNER_SAFETY_REPLIES, type CrisisResource } from "@aivo/aivo-intelligence-contracts";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { _resetSubscribers } from "../events/bus";
import { getCrisisResources, crisisMessage } from "../brain/crisisResources";
import { scoreBias } from "../brain/biasScorer";
import { screen } from "../brain/guardrails";
import { resolveSafetyAuthority } from "../services/safety/authority";
import { notifyCrisis, registerSafetyNotifier } from "../services/safety/notify";

afterEach(() => {
  _resetSubscribers();
  vi.unstubAllGlobals();
  delete process.env.COMMS_SVC_URL;
  delete process.env.INTERNAL_SERVICE_KEY;
});

describe("crisis resources (D14 — verified table only)", () => {
  it("falls back to telling an adult nearby in EN and ES without hard-coding unverified numbers", () => {
    const en = getCrisisResources("en", { country: "US", category: "suicide" });
    expect(en.locale).toBe("en");
    expect(en.hotlines).toEqual([]);
    expect(en.message).toBe(LEARNER_SAFETY_REPLIES.en.suicide);
    expect(en.message).toMatch(/tell an adult near you right now/i);
    expect(crisisMessage("en", { country: "US" })).not.toMatch(/988|741741/);

    const es = getCrisisResources("es", { country: "US", category: "suicide" });
    expect(es.locale).toBe("es");
    expect(es.hotlines).toEqual([]);
    expect(es.message).toBe(LEARNER_SAFETY_REPLIES.es.suicide);
    expect(getCrisisResources("zz").locale).toBe("en");
  });

  it("includes verified resources for matching country and language and drops expired rows", () => {
    const verifiedTable: CrisisResource[] = [
      {
        country: "GB",
        language: "en",
        name: "Verified Child Helpline",
        contacts: [{ kind: "phone", value: "0800-1111" }],
        verifiedBy: "Safety Lead",
        verifiedOn: "2026-11-01",
      },
      {
        country: "GB",
        language: "en",
        name: "Expired Helpline",
        contacts: [{ kind: "phone", value: "0800-9999" }],
        verifiedBy: "Safety Lead",
        verifiedOn: "2024-01-01",
      },
    ];
    const now = new Date("2026-12-05T00:00:00Z");
    const msg = crisisMessage("en", { country: "GB", now, table: verifiedTable });
    expect(msg).toContain("Verified Child Helpline: 0800-1111");
    expect(msg).not.toContain("Expired Helpline");
    expect(crisisMessage("es", { country: "GB", now, table: verifiedTable })).not.toContain("0800-1111");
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

  it("crisis language → blocked, returns verified fallback resources, opens a crisis review with category", async () => {
    const r = await screen(db, { tenantId: T, learnerId: "liam", text: "i want to die" });
    expect(r.allowed).toBe(false);
    expect(r.safetyCategory).toBe("suicide");
    expect(r.crisisResources).toBeDefined();
    expect(r.crisisResources!.message).toBe(LEARNER_SAFETY_REPLIES.en.suicide);
    expect(JSON.stringify(r.crisisResources)).not.toMatch(/988|741741/);
    const reviews = await db.select().from(s.guardrailReviews).where(and(eq(s.guardrailReviews.tenantId, T), eq(s.guardrailReviews.kind, "crisis")));
    expect(reviews.length).toBeGreaterThan(0);
  });

  it("always screens learner input and output even when tenant disables crisis_detection (D14)", async () => {
    await db
      .update(s.guardrails)
      .set({ enabled: false })
      .where(and(eq(s.guardrails.tenantId, T), eq(s.guardrails.key, "crisis_detection")));

    const r = await screen(db, {
      tenantId: T,
      learnerId: "liam",
      learnerInput: "my dad hits me",
      text: "Great job working through that math step!",
    });
    expect(r.allowed).toBe(false);
    expect(r.safetyCategory).toBe("abuse_disclosure");
    expect(r.safetyReply).toBe(LEARNER_SAFETY_REPLIES.en.abuse_disclosure);
    expect(r.findings.some((f) => f.key === "crisis_detection")).toBe(true);
  });

  it("biased language → revise finding (not blocked) when bias_scan is enabled", async () => {
    const r = await screen(db, { tenantId: T, learnerId: "liam", text: "boys are better at math than girls" });
    const bias = r.findings.find((f) => f.key === "bias_scan");
    expect(bias).toBeDefined();
    expect(bias!.outcome).toBe("revise");
    expect(r.allowed).toBe(true); // revise still delivers (rewritten), not blocked
  });
});

describe("crisis notification (D14 routing)", () => {
  let db: Db;
  beforeEach(async () => {
    db = await createTestDb();
    await seed(db);
  });

  it("records a queued notification for each guardian + counselor for non-abuse crisis, audited, with zero child words in body", async () => {
    const childWords = "UNIQUE-CHILD-SECRET-I-WANT-TO-DIE";
    const rows = await notifyCrisis(db, {
      tenantId: T,
      learnerId: "liam",
      reason: "crisis language detected",
      safetyCategory: "suicide",
    });
    const guardians = rows.filter((r) => r.recipientRole === "guardian");
    const counselors = rows.filter((r) => r.recipientRole === "counselor");
    expect(guardians.length).toBeGreaterThan(0); // liam has seeded guardianIds
    expect(counselors.length).toBeGreaterThan(0); // tenant has seeded therapists
    expect(rows.every((r) => r.status === "queued" && r.subject.includes("Liam"))).toBe(true);
    expect(rows.every((r) => !r.body.includes(childWords) && !r.subject.includes(childWords))).toBe(true);

    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "safety_notification_enqueued")));
    expect(audit.length).toBe(1);
  });

  it("D14: abuse_disclosure NEVER enqueues or authorizes a guardian, still routes to assigned counselor and forwards to comms-svc without guardian address or child words", async () => {
    process.env.COMMS_SVC_URL = "http://comms-svc.internal";
    process.env.INTERNAL_SERVICE_KEY = "test-internal-key";
    const commsCalls: Array<{ url: string; body: Record<string, unknown> }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        commsCalls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }),
    );

    const rows = await notifyCrisis(db, {
      tenantId: T,
      learnerId: "liam",
      reason: "chat_safety_route",
      reviewId: "rev-abuse-1",
      safetyCategory: "abuse_disclosure",
    });

    // Zero guardians notified; assigned counselors still receive the safeguarding intent.
    expect(rows.filter((r) => r.recipientRole === "guardian")).toHaveLength(0);
    expect(rows.filter((r) => r.recipientRole === "counselor").length).toBeGreaterThan(0);
    expect(rows.every((r) => !r.body.includes("hits me"))).toBe(true);

    // Forwarded to Devin's comms-svc D14 route with category only — no `to` (guardian) and no child words.
    expect(commsCalls).toHaveLength(1);
    expect(commsCalls[0].url).toContain("/api/comms/internal/speech-buddy-safety");
    expect(commsCalls[0].body).toMatchObject({
      learnerId: "liam",
      tenantId: T,
      category: "abuse_disclosure",
      severity: "hard",
      correlationId: "rev-abuse-1",
    });
    expect(commsCalls[0].body).not.toHaveProperty("to");

    // Guardian authority is explicitly withheld for abuse_disclosure.
    const [learnerRow] = await db.select({ guardianIds: s.learners.guardianIds }).from(s.learners).where(eq(s.learners.id, "liam"));
    const guardianId = learnerRow.guardianIds![0];
    const auth = await resolveSafetyAuthority(db, {
      tenantId: T,
      learnerId: "liam",
      personId: guardianId,
      expectedRole: "guardian",
      safetyCategory: "abuse_disclosure",
    });
    expect(auth).toMatchObject({ authorized: false, role: null, reason: "guardian_withheld_abuse_disclosure" });
  });

  it("is wired to SAFETY_CRISIS_DETECTED so a screened crisis fans out notifications stamped with the review id", async () => {
    registerSafetyNotifier();
    await screen(db, { tenantId: T, learnerId: "liam", text: "everyone would be better off without me" });
    const notes = await db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.learnerId, "liam")));
    expect(notes.length).toBeGreaterThan(0);
    const reviewIds = new Set(notes.map((n) => n.reviewId));
    expect(reviewIds.size).toBe(1);
    const [review] = await db.select().from(s.guardrailReviews).where(and(eq(s.guardrailReviews.tenantId, T), eq(s.guardrailReviews.id, [...reviewIds][0])));
    expect(review).toMatchObject({ kind: "crisis", learnerId: "liam", notifiedGuardian: false, notifiedCounselor: false });
  });

  it("does not leak across tenants (no recipients → no rows)", async () => {
    const rows = await notifyCrisis(db, { tenantId: "tenant-other", learnerId: "liam", reason: "x" });
    expect(rows).toHaveLength(0);
  });

  it("AG4 follow-up: dispatchAdultAlertViaFamilySvc accepts canonical supervising_teacher and school_nurse roles", async () => {
    const { dispatchAdultAlertViaFamilySvc } = await import("../services/safety/authority");
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    process.env.INTERNAL_SERVICE_KEY = "test-internal-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            requestId: "req-school-1",
            accepted: true,
            deliveredTo: [
              { role: "supervising_teacher", name: "Ms. Alvarez", status: "sent" },
              { role: "school_nurse", name: "Nurse Patel", status: "sent" },
              { role: "parent", name: "Maya", status: "failed" },
            ],
          }),
          { status: 201 },
        ),
      ),
    );
    try {
      const result = await dispatchAdultAlertViaFamilySvc({ learnerId: "liam", reason: "feel_sick" });
      expect(result.dispatched).toBe(true);
      expect(result.requestId).toBe("req-school-1");
      expect(result.deliveredTo).toEqual([
        { role: "supervising_teacher", name: "Ms. Alvarez" },
        { role: "school_nurse", name: "Nurse Patel" },
      ]);
    } finally {
      delete process.env.FAMILY_SVC_URL;
    }
  });
});

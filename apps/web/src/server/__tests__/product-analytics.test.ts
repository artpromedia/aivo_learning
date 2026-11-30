/**
 * First-party product analytics — the privacy and correctness contracts:
 * closed-vocabulary validation with TOTAL batch rejection, prohibited-field
 * rejection BY NAME, idempotent ingest, funnel math over seeded events,
 * deletion propagation (irreversible de-link), retention sweep, and the
 * experiment assignment (stable, kill-switchable).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import {
  analyticsExperiments,
  productAnalyticsEvents,
} from "../db/schema";
import {
  activationFunnel,
  assignExperiment,
  browserHandoffRate,
  ingestBatch,
  planMix,
  purgeUserLinkage,
  returnRates,
  sweepExpired,
  trialToPaid,
} from "../services/analytics/productAnalytics";
import { validateBatch } from "@/lib/product-analytics";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

const SESSION = "sess_0123456789abcdef";
let keyCounter = 0;
function batch(events: Array<{ name: string; props?: Record<string, string | number> }>, sessionId = SESSION) {
  return {
    schemaVersion: 1,
    sessionId,
    platform: "ios",
    appVersion: "1.0.0",
    buildNumber: "42",
    locale: "en-US",
    events: events.map((e) => ({
      name: e.name,
      at: "2026-08-26T12:00:00.000Z",
      idempotencyKey: `key_${String(keyCounter++).padStart(8, "0")}`,
      props: e.props,
    })),
  };
}

describe("schema validation (shared contract)", () => {
  it("accepts a well-formed batch", () => {
    const v = validateBatch(batch([{ name: "app_opened" }, { name: "plan_selected", props: { plan: "free" } }]));
    expect(v.ok).toBe(true);
    expect(v.events).toHaveLength(2);
  });

  it("rejects unknown event names, unknown keys, and bad enum values", () => {
    expect(validateBatch(batch([{ name: "made_up_event" }])).ok).toBe(false);
    expect(validateBatch(batch([{ name: "app_opened", props: { surprise: "x" } }])).problems).toContain(
      "event_0_unknown_key",
    );
    expect(validateBatch(batch([{ name: "plan_selected", props: { plan: "platinum" } }])).problems).toContain(
      "event_0_invalid_value_plan",
    );
  });

  it("rejects PROHIBITED keys by name — the policy breach is its own reason", () => {
    for (const key of ["learnerName", "child_name", "email", "dateOfBirth", "diagnosis", "iepGoal", "assessmentAnswer", "advertisingId"]) {
      const v = validateBatch(batch([{ name: "app_opened", props: { [key]: "x" } }]));
      expect(v.ok).toBe(false);
      expect(v.problems.some((p) => p.includes("prohibited_key"))).toBe(true);
    }
  });

  it("rejection is TOTAL: one bad event refuses the whole batch", async () => {
    const res = await ingestBatch(db, batch([{ name: "app_opened" }, { name: "app_opened", props: { email: "x" } }]), null);
    expect(res.rejected).not.toBeNull();
    const rows = await db.select().from(productAnalyticsEvents);
    expect(rows).toHaveLength(0);
  });
});

describe("ingest", () => {
  it("lands validated events and deduplicates by idempotency key", async () => {
    const b = batch([{ name: "app_opened" }, { name: "welcome_viewed" }]);
    const first = await ingestBatch(db, b, null);
    expect(first).toEqual({ accepted: 2, deduplicated: 0, rejected: null });
    // The client retried the same batch (network flap): exactly-once.
    const second = await ingestBatch(db, b, null);
    expect(second).toEqual({ accepted: 0, deduplicated: 2, rejected: null });
    expect(await db.select().from(productAnalyticsEvents)).toHaveLength(2);
  });

  it("attaches the server-resolved user linkage — never from the payload", async () => {
    await ingestBatch(db, batch([{ name: "app_opened" }]), "user-9");
    const [row] = await db.select().from(productAnalyticsEvents);
    expect(row.userId).toBe("user-9");
    expect(row.sessionId).toBe(SESSION);
  });
});

describe("deletion propagation + retention", () => {
  it("purgeUserLinkage NULLs the linkage; the anonymous aggregate survives", async () => {
    await ingestBatch(db, batch([{ name: "app_opened" }, { name: "plan_viewed" }]), "user-9");
    const { deLinked } = await purgeUserLinkage(db, "user-9");
    expect(deLinked).toBe(2);
    const rows = await db.select().from(productAnalyticsEvents);
    expect(rows).toHaveLength(2); // aggregate preserved
    expect(rows.every((r) => r.userId === null)).toBe(true);
    // The funnel still counts the anonymous session.
    const funnel = await activationFunnel(db);
    expect(funnel.find((f) => f.step === "opened")?.sessions).toBe(1);
  });

  it("sweepExpired deletes rows past the retention window only", async () => {
    await ingestBatch(db, batch([{ name: "app_opened" }]), null);
    // Retention is anchored to the server intake time (BE-11).
    await db
      .update(productAnalyticsEvents)
      .set({ createdAt: new Date("2020-01-01T00:00:00Z") })
      .where(eq(productAnalyticsEvents.sessionId, SESSION));
    await ingestBatch(db, batch([{ name: "welcome_viewed" }], "sess_fresh_0123456789"), null);
    const { deleted } = await sweepExpired(db, new Date("2026-08-26T00:00:00Z"));
    expect(deleted).toBe(1);
    expect(await db.select().from(productAnalyticsEvents)).toHaveLength(1);
  });
});

describe("funnel queries", () => {
  it("computes step conversion over distinct sessions", async () => {
    // 3 sessions open; 2 complete auth; 1 creates a learner.
    for (const [i, names] of [
      ["app_opened", "adult_auth_completed", "learner_created"],
      ["app_opened", "adult_auth_completed"],
      ["app_opened"],
    ].entries()) {
      await ingestBatch(db, batch((names as string[]).map((name) => ({ name })), `sess_funnel_${i}_0123456`), null);
    }
    const funnel = await activationFunnel(db);
    const by = Object.fromEntries(funnel.map((f) => [f.step, f]));
    expect(by.opened.sessions).toBe(3);
    expect(by.auth_completed.sessions).toBe(2);
    expect(by.auth_completed.conversion).toBeCloseTo(2 / 3);
    expect(by.learner_created.sessions).toBe(1);
    expect(by.learner_created.conversion).toBeCloseTo(1 / 2);
  });

  it("plan mix, trial→paid, returns, and browser-handoff rates", async () => {
    await ingestBatch(db, batch([
      { name: "plan_selected", props: { plan: "free" } },
      { name: "trial_started" },
      { name: "purchase_completed" },
      { name: "activation_completed" },
      { name: "day_1_return" },
      { name: "browser_auth_handoff_started" },
      { name: "browser_auth_returned" },
    ]), null);
    await ingestBatch(db, batch([
      { name: "plan_selected", props: { plan: "pro" } },
      { name: "trial_started" },
      { name: "activation_completed" },
      { name: "browser_auth_handoff_started" },
    ], "sess_two_0123456789ab"), null);

    expect(await planMix(db)).toEqual({ free: 1, pro: 1 });
    expect(await trialToPaid(db)).toEqual({ trials: 2, paid: 1, conversion: 0.5 });
    const rr = await returnRates(db);
    expect(rr.activated).toBe(2);
    expect(rr.d1).toBeCloseTo(0.5);
    const bh = await browserHandoffRate(db);
    expect(bh).toEqual({ started: 2, returned: 1, rate: 0.5 });
  });
});

describe("experiments", () => {
  it("kill switch: unknown or inactive experiments answer control, persist nothing", async () => {
    expect(await assignExperiment(db, SESSION, "nope")).toEqual({ variant: "control", active: false });
    await db.insert(analyticsExperiments).values({ name: "welcome_copy", variants: "a,b", active: false });
    expect(await assignExperiment(db, SESSION, "welcome_copy")).toEqual({ variant: "control", active: false });
  });

  it("assignment is server-side, stable per session, and varies by session", async () => {
    await db.insert(analyticsExperiments).values({ name: "welcome_copy", variants: "a,b", active: true });
    const first = await assignExperiment(db, SESSION, "welcome_copy");
    expect(first.active).toBe(true);
    for (let i = 0; i < 5; i++) {
      expect(await assignExperiment(db, SESSION, "welcome_copy")).toEqual(first);
    }
    // Different sessions can land different variants (deterministic hash) —
    // assert BOTH variants are reachable over a spread of sessions.
    const seen = new Set<string>();
    for (let i = 0; i < 16; i++) {
      const r = await assignExperiment(db, `sess_spread_${String(i).padStart(4, "0")}xxxx`, "welcome_copy");
      seen.add(r.variant);
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});

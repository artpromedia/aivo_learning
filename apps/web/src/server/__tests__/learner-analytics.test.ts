/**
 * First-party learner-safe analytics: the intake route and the ingest service.
 *
 * The privacy and correctness contracts pinned here:
 *  - REQUIRED MUTATION TEST (DECISIONS "Testing and gates plan", item 6): a
 *    payload carrying a free-text prop, an unknown prop key, or an unknown
 *    event name is refused IN TOTAL and lands nothing;
 *  - a compliant batch is accepted and deduplicated on replay;
 *  - the learner subject comes from the AUTHENTICATED SESSION and never from
 *    the payload, and a payload that tries to name its own subject is refused;
 *  - only a learner session may post;
 *  - the route never 500s over malformed telemetry;
 *  - deletion removes the rows and retention is bounded.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";

let currentCookie: string | undefined; // aivo_session for the acting user
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined,
  }),
  headers: async () => ({ get: () => null }),
}));

import { _resetRateLimits } from "../core/ratelimit";
import { createTestDb, type Db } from "../db/client";
import { webLearnerEvents } from "../db/schema";
import {
  LEARNER_ANALYTICS_RETENTION_DAYS,
  ingestLearnerBatch,
  purgeLearnerAnalytics,
  sweepExpiredLearnerEvents,
} from "../services/analytics/learnerAnalytics";
import { LEARNER_ANALYTICS_SCHEMA_VERSION } from "@/lib/learner-analytics";

const LEA = { learnerId: "la-lea", tenantId: "tenant-demo" };
const MIA = { learnerId: "la-mia", tenantId: "tenant-demo" };

let keyCounter = 0;
function ev(name: string, props?: Record<string, unknown>) {
  return {
    name,
    at: "2026-08-29T12:00:00.000Z",
    idempotencyKey: `k_${String(keyCounter++).padStart(10, "0")}`,
    ...(props === undefined ? {} : { props }),
  };
}

function batch(events: Array<Record<string, unknown>>, extra: Record<string, unknown> = {}) {
  return {
    schemaVersion: LEARNER_ANALYTICS_SCHEMA_VERSION,
    surface: "web",
    events,
    ...extra,
  };
}

/* ------------------------------ ingest service ---------------------------- */

describe("ingest service", () => {
  let db: Db;
  beforeEach(async () => {
    db = await createTestDb();
  });

  it("lands a compliant batch and deduplicates a replay of it", async () => {
    const b = batch([
      ev("mission_shown", { state: "resume", step: 2, total: 6 }),
      ev("support_used", { id: "read_aloud", representation: "iconic" }),
    ]);
    expect(await ingestLearnerBatch(db, b, LEA)).toEqual({
      accepted: 2,
      deduplicated: 0,
      rejected: null,
    });
    // The client retried the same batch after a network flap: exactly-once.
    expect(await ingestLearnerBatch(db, b, LEA)).toEqual({
      accepted: 0,
      deduplicated: 2,
      rejected: null,
    });
    const rows = await db.select().from(webLearnerEvents);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.learnerId === LEA.learnerId)).toBe(true);
    expect(rows.every((r) => r.tenantId === LEA.tenantId)).toBe(true);
    expect(JSON.parse(rows[0].props)).toEqual({ state: "resume", step: 2, total: 6 });
  });

  it("REQUIRED MUTATION TEST: a free-text prop refuses the batch in total", async () => {
    const res = await ingestLearnerBatch(
      db,
      batch([
        ev("mission_shown", { state: "resume" }),
        ev("support_used", { learnerNote: "Lea said she hates fractions" }),
      ]),
      LEA,
    );
    expect(res.rejected).not.toBeNull();
    expect(res.rejected?.some((p) => p.includes("prohibited_key"))).toBe(true);
    expect(res.accepted).toBe(0);
    // Nothing landed: not even the compliant sibling event.
    expect(await db.select().from(webLearnerEvents)).toHaveLength(0);
  });

  it("REQUIRED MUTATION TEST: an unknown prop key refuses the batch in total", async () => {
    const res = await ingestLearnerBatch(
      db,
      batch([ev("mission_shown", { state: "resume" }), ev("calm_opened", { vibe: "chill" })]),
      LEA,
    );
    expect(res.rejected).toContain("event_1_unknown_key");
    expect(await db.select().from(webLearnerEvents)).toHaveLength(0);
  });

  it("REQUIRED MUTATION TEST: an unknown event name refuses the batch in total", async () => {
    const res = await ingestLearnerBatch(
      db,
      batch([ev("mission_shown", { state: "resume" }), ev("learner_seemed_frustrated")]),
      LEA,
    );
    expect(res.rejected).toContain("event_1_unknown_name");
    expect(await db.select().from(webLearnerEvents)).toHaveLength(0);
  });

  it("refuses prose smuggled into an allowed key, so free text is unrepresentable", async () => {
    const res = await ingestLearnerBatch(
      db,
      batch([ev("tutor_preview_started", { tutor: "Nova, who Lea likes best" })]),
      LEA,
    );
    expect(res.rejected).toContain("event_0_invalid_value_tutor");
    expect(await db.select().from(webLearnerEvents)).toHaveLength(0);
  });

  it("ignores any learner identifier in the payload: the subject is the session", async () => {
    // (a) A batch that tries to name its own subject is refused outright.
    const named = await ingestLearnerBatch(
      db,
      batch([ev("mission_shown", { state: "resume" })], { learnerId: MIA.learnerId }),
      LEA,
    );
    expect(named.rejected).toContain("batch_prohibited_key_learner");
    expect(await db.select().from(webLearnerEvents)).toHaveLength(0);

    // (b) The identical compliant payload, ingested under two different
    // sessions, lands under each session's OWN learner. Nothing in the payload
    // can move a row to another child, and the per-learner dedup scope means
    // one device cannot squat another learner's idempotency key.
    const shared = batch([ev("quiz_submitted", { count: 10 })]);
    expect((await ingestLearnerBatch(db, shared, LEA)).accepted).toBe(1);
    expect((await ingestLearnerBatch(db, shared, MIA)).accepted).toBe(1);
    const rows = await db.select().from(webLearnerEvents);
    expect(rows.map((r) => r.learnerId).sort()).toEqual([MIA.learnerId, LEA.learnerId].sort());
  });

  it("deletes a learner's rows outright and sweeps past the bounded window", async () => {
    await ingestLearnerBatch(db, batch([ev("recognition_viewed", { band: "g35" })]), LEA);
    await ingestLearnerBatch(db, batch([ev("recognition_viewed", { band: "g68" })]), MIA);
    // A child-record deletion removes the rows; there is no anonymous
    // aggregate worth keeping when every row names a real child.
    expect(await purgeLearnerAnalytics(db, LEA.learnerId)).toEqual({ deleted: 1, cohortKeysDeleted: 0 });
    const left = await db.select().from(webLearnerEvents);
    expect(left).toHaveLength(1);
    expect(left[0].learnerId).toBe(MIA.learnerId);

    await db
      .update(webLearnerEvents)
      .set({ occurredAt: new Date("2020-01-01T00:00:00Z") })
      .where(eq(webLearnerEvents.learnerId, MIA.learnerId));
    await ingestLearnerBatch(db, batch([ev("calm_opened", { from: "lesson" })]), MIA);
    const { deleted } = await sweepExpiredLearnerEvents(db, new Date("2026-08-29T00:00:00Z"));
    expect(deleted).toBe(1);
    expect(await db.select().from(webLearnerEvents)).toHaveLength(1);
    expect(LEARNER_ANALYTICS_RETENTION_DAYS).toBeLessThan(400); // shorter than the adult funnel
  });
});

/* ------------------------------- intake route ----------------------------- */

let T: string;
let asLea: string;
let asMia: string;
let asParent: string;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-learner-analytics-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const { getDb } = await import("../db/client");
  await getDb();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  asLea = await sealSession({ userId: "route-lea", role: "learner", tenantId: T });
  asMia = await sealSession({ userId: "route-mia", role: "learner", tenantId: T });
  asParent = await sealSession({ userId: "route-parent", role: "parent", tenantId: T });
}, 120_000);

async function post(body: unknown, headers: Record<string, string> = {}) {
  const { POST } = await import("../../app/api/learner-analytics/route");
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  return POST(
    new Request("http://localhost/api/learner-analytics", {
      method: "POST",
      body: raw,
      headers: { "content-length": String(Buffer.byteLength(raw, "utf8")), ...headers },
    }),
  );
}

async function json(res: Response) {
  return res.json() as Promise<{
    status: string;
    data?: { accepted: number; deduplicated: number };
    error?: { code: string; message: string };
  }>;
}

describe("POST /api/learner-analytics", () => {
  beforeEach(() => {
    _resetRateLimits();
    currentCookie = asLea;
  });
  afterEach(() => {
    currentCookie = undefined;
  });

  it("requires a learner session", async () => {
    currentCookie = undefined;
    expect((await post(batch([ev("mission_shown", { state: "resume" })]))).status).toBe(401);
    currentCookie = asParent;
    const res = await post(batch([ev("mission_shown", { state: "resume" })]));
    expect(res.status).toBe(403);
    expect((await json(res)).error?.code).toBe("FORBIDDEN");
  });

  it("accepts a compliant batch and deduplicates the retry", async () => {
    const b = batch([
      ev("mission_shown", { state: "resume", step: 1, total: 5 }),
      ev("support_opened"),
    ]);
    const first = await post(b);
    expect(first.status).toBe(200);
    expect((await json(first)).data).toEqual({ accepted: 2, deduplicated: 0 });
    const second = await post(b);
    expect((await json(second)).data).toEqual({ accepted: 0, deduplicated: 2 });
  });

  it("REQUIRED MUTATION TEST: free text, unknown keys and unknown names are 400 in total", async () => {
    for (const events of [
      [ev("mission_shown", { state: "resume" }), ev("support_used", { childName: "Lea" })],
      [ev("mission_shown", { state: "resume" }), ev("support_used", { transcript: "hi there" })],
      [ev("mission_shown", { state: "resume" }), ev("calm_opened", { vibe: "chill" })],
      [ev("mission_shown", { state: "resume" }), ev("learner_seemed_frustrated")],
      [ev("why_expanded", { why: "because Lea asked about it" })],
    ]) {
      const res = await post(batch(events));
      expect(res.status).toBe(400);
      const body = await json(res);
      expect(body.error?.code).toBe("BAD_BATCH");
      // Reasons are structural codes, free of payload content.
      expect(body.error?.message).toMatch(/^rejected: [a-z0-9_,]+$/);
      expect(body.error?.message).not.toMatch(/Lea|chill|hi there/);
    }
    // Not one of those events landed under this learner.
    const { getDb } = await import("../db/client");
    const db = await getDb();
    const rows = await db
      .select()
      .from(webLearnerEvents)
      .where(eq(webLearnerEvents.learnerId, "route-lea"));
    expect(rows.every((r) => r.name !== "support_used" && r.name !== "calm_opened")).toBe(true);
  });

  it("refuses a payload that names its own subject (strict body)", async () => {
    const res = await post(
      batch([ev("mission_shown", { state: "resume" })], { learnerId: "route-mia" }),
    );
    expect(res.status).toBe(400);
    expect((await json(res)).error?.code).toBe("BAD_BATCH");
  });

  it("attaches the session learner: the same payload from two learners lands twice", async () => {
    // A single shared payload, posted by two different learner sessions. Each
    // row belongs to the session that sent it, so neither the payload nor a
    // reused idempotency key can move a row onto another child.
    const shared = batch([ev("homework_practice_completed")]);
    currentCookie = asLea;
    expect((await json(await post(shared))).data).toEqual({ accepted: 1, deduplicated: 0 });
    _resetRateLimits();
    currentCookie = asMia;
    expect((await json(await post(shared))).data).toEqual({ accepted: 1, deduplicated: 0 });

    const { getDb } = await import("../db/client");
    const db = await getDb();
    const key = (shared.events[0] as { idempotencyKey: string }).idempotencyKey;
    const rows = (await db.select().from(webLearnerEvents)).filter(
      (r) => r.idempotencyKey === key,
    );
    expect(rows.map((r) => r.learnerId).sort()).toEqual(["route-lea", "route-mia"]);
  });

  it("enforces the intake posture: length, byte cap, JSON and rate limit", async () => {
    const body = JSON.stringify(batch([ev("mission_shown", { state: "resume" })]));
    const { POST } = await import("../../app/api/learner-analytics/route");
    const noLength = await POST(
      new Request("http://localhost/api/learner-analytics", { method: "POST", body }),
    );
    expect(noLength.status).toBe(411);

    const { LEARNER_ANALYTICS_LIMITS } = await import("@/lib/learner-analytics");
    const oversize = await post(body, {
      "content-length": String(LEARNER_ANALYTICS_LIMITS.maxBodyBytes + 1),
    });
    expect(oversize.status).toBe(413);

    expect((await post("{ not json")).status).toBe(400);

    _resetRateLimits();
    let limited = 0;
    for (let i = 0; i < 40; i++) {
      const res = await post(batch([ev("why_expanded")]));
      if (res.status === 429) {
        limited += 1;
        expect(res.headers.get("retry-after")).toBeTruthy();
      }
    }
    expect(limited).toBeGreaterThan(0);
  });

  it("never 500s over malformed telemetry", async () => {
    _resetRateLimits();
    for (const body of ["null", "[]", '"a string"', "{}", '{"schemaVersion":1}']) {
      const res = await post(body);
      expect(res.status).toBeLessThan(500);
      expect(res.status).toBeGreaterThanOrEqual(400);
    }
  });
});

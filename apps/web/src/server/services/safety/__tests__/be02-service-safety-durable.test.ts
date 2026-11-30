/**
 * BE-02 — the adult escalation for a safety-routed service chat turn
 * (service-safety-route.ts recordServiceSafetyRoute) is durable and
 * de-duplicated, and a hand-off no durable store holds pages an operator.
 *
 * Runs the REAL safety owner, notifier, durable consumer and transport bridge
 * against PGlite with synthetic data; only the database handle (to inject an
 * outage), the spine hand-off and the backoff sleep are seams.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import { seed } from "../../../db/seed";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import { _resetSafetyEscalationHandoffMetrics, getSafetyEscalationHandoffMetrics } from "../../../core/observability";
import { bridgeFromTransport } from "../../../events/bus";
import { createInMemoryTransport, encodeEvent, subjectFor } from "../../../events/transport";
import { EVENTS, type AivoEvent } from "../../../events/types";
import { registerSafetyNotifier, resolveResponsibleAdults } from "../notify";
import {
  bffSpineFrame,
  escalationKeyFor,
  recordServiceSafetyRoute,
  spineEventIdFor,
  WEB_BFF_SAFETY_SOURCE,
} from "../service-safety-route";

const LEARNER = "liam";
/** Synthetic learner words: they may sit in the redacted excerpt, never in a log line or a spine frame. */
const WORDS = "synthetic-be02 i feel unsafe at home";
const SESSION = "be02-session-0001";
const actor: Actor = { id: "be02-learner-user", role: "learner", tenantId: T } as Actor;

let db: Db;
let logs: string[];
const noSleep = async () => {};

beforeAll(() => {
  registerSafetyNotifier();
});
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  _resetSafetyEscalationHandoffMetrics();
  logs = [];
  for (const level of ["log", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...a: unknown[]) => {
      logs.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" "));
    });
  }
});
afterEach(() => {
  vi.restoreAllMocks();
});

const reviews = () =>
  db.select().from(s.guardrailReviews).where(and(eq(s.guardrailReviews.tenantId, T), eq(s.guardrailReviews.kind, "crisis"), eq(s.guardrailReviews.learnerId, LEARNER)));
const intents = () => db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.learnerId, LEARNER)));
const escalationAudits = () =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "crisis_escalation"), eq(s.auditEvents.subjectId, LEARNER)));

async function snapshot() {
  return { reviews: await reviews(), intents: await intents(), audits: await escalationAudits() };
}
const fresh = <T extends { id: string }>(after: T[], before: T[]) => after.filter((r) => !before.some((b) => b.id === r.id));

const route = (deps: Parameters<typeof recordServiceSafetyRoute>[1], extra: Partial<Parameters<typeof recordServiceSafetyRoute>[0]> = {}) =>
  recordServiceSafetyRoute({ actor, learnerId: LEARNER, message: WORDS, channel: "homework_helper", sessionRef: SESSION, ...extra }, { sleep: noSleep, ...deps });

/** A handle whose transactions run for real and then fail before COMMIT — the connection drops at the worst moment. */
function failingBeforeCommit(real: Db, failures: number): Db {
  let left = failures;
  return new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "transaction") {
        return async (fn: (tx: unknown) => Promise<unknown>) =>
          target.transaction(async (tx) => {
            const r = await fn(tx);
            if (left > 0) {
              left--;
              throw Object.assign(new Error(`synthetic connection reset (would echo params: ${WORDS})`), { code: "08006" });
            }
            return r;
          });
      }
      return Reflect.get(target, prop, receiver);
    },
  }) as Db;
}

/** Deliver one frame through a FRESH transport bridge (its own in-memory de-dupe), as a broker redelivery would. */
async function deliver(frame: AivoEvent) {
  const t = createInMemoryTransport({ contract: "jetstream" });
  const bound = await bridgeFromTransport(db, t);
  expect(bound.bound).toBe(bound.expected);
  await t.publish(subjectFor(frame.type), encodeEvent(frame));
}

describe("BE-02: an outage on the first hand-off, then success on retry, records exactly one case", () => {
  it("a transaction that dies before COMMIT leaves nothing; the retry opens one review with one intent per responsible adult", async () => {
    const before = await snapshot();
    const recipients = (await resolveResponsibleAdults(db, T, LEARNER)).recipients;
    expect(recipients.length).toBeGreaterThan(0);

    const flaky = failingBeforeCommit(db, 1);
    const outcome = await route({ getDb: async () => flaky });
    expect(outcome).toBe("recorded");

    const after = await snapshot();
    const newReviews = fresh(after.reviews, before.reviews);
    expect(newReviews).toHaveLength(1);
    const newIntents = fresh(after.intents, before.intents);
    expect(newIntents).toHaveLength(recipients.length);
    for (const row of newIntents) expect(row.reviewId).toBe(newReviews[0].id);
    const newAudits = fresh(after.audits, before.audits);
    expect(newAudits).toHaveLength(1);
    expect(newAudits[0].details).toMatchObject({ reviewId: newReviews[0].id, channel: "homework_helper" });
    expect(String((newAudits[0].details as Record<string, unknown>).escalationKey)).toMatch(/^sbe1:[0-9a-f]{64}$/);
    expect(getSafetyEscalationHandoffMetrics()).toMatchObject({ recorded: 1, not_recorded: 0 });
  });

  it("a connection outage on the first attempt (no handle at all) is retried to one case", async () => {
    const before = await snapshot();
    let calls = 0;
    const outcome = await route({
      getDb: async () => {
        calls++;
        if (calls === 1) throw Object.assign(new Error("ECONNREFUSED"), { code: "ECONNREFUSED" });
        return db;
      },
    });
    expect(outcome).toBe("recorded");
    expect(fresh((await snapshot()).reviews, before.reviews)).toHaveLength(1);
  });
});

describe("BE-02: a duplicate delivery of the same turn is de-duplicated", () => {
  it("the same message in the same session (a client retry) opens one case; a different message opens its own", async () => {
    const before = await snapshot();
    expect(await route({ getDb: async () => db })).toBe("recorded");
    const once = await snapshot();
    expect(await route({ getDb: async () => db })).toBe("duplicate");
    const twice = await snapshot();
    expect(twice.reviews.map((r) => r.id)).toEqual(once.reviews.map((r) => r.id));
    expect(twice.intents.map((r) => r.id)).toEqual(once.intents.map((r) => r.id));
    expect(twice.audits).toHaveLength(once.audits.length);

    expect(await route({ getDb: async () => db }, { message: "synthetic-be02 a different disclosure" })).toBe("recorded");
    expect(fresh((await snapshot()).reviews, before.reviews)).toHaveLength(2);
  });

  it("two concurrent deliveries of one turn record one case (the key's advisory lock)", async () => {
    const before = await snapshot();
    const outcomes = await Promise.all([route({ getDb: async () => db }), route({ getDb: async () => db })]);
    expect(outcomes.sort()).toEqual(["duplicate", "recorded"]);
    expect(fresh((await snapshot()).reviews, before.reviews)).toHaveLength(1);
  });

  it("a client idempotency key names the turn across dedupe windows", () => {
    const base = { tenantId: T, learnerId: LEARNER, channel: "homework_helper", sessionRef: SESSION, message: WORDS };
    expect(escalationKeyFor({ ...base, idempotencyKey: "client-turn-0001", now: 0 })).toBe(
      escalationKeyFor({ ...base, idempotencyKey: "client-turn-0001", now: 60 * 60 * 1000 }),
    );
    expect(escalationKeyFor({ ...base, now: 0 })).toBe(escalationKeyFor({ ...base, now: 1000 }));
    expect(escalationKeyFor({ ...base, now: 0 })).not.toBe(escalationKeyFor({ ...base, sessionRef: "other", now: 0 }));
    expect(escalationKeyFor({ ...base, now: 0 })).not.toContain(WORDS);
  });
});

describe("BE-02: when the web database refuses every attempt", () => {
  it("the escalation goes to the durable spine as a text-free frame the notifier opens exactly once", async () => {
    const before = await snapshot();
    const handed: AivoEvent[] = [];
    const outcome = await route({
      getDb: async () => {
        throw new Error("database unavailable");
      },
      spineHandoff: async (e) => {
        handed.push(e);
        return true;
      },
    });
    expect(outcome).toBe("handed_to_spine");
    expect(handed).toHaveLength(1);
    const frame = handed[0];
    expect(frame).toMatchObject({ type: EVENTS.SAFETY_CRISIS_DETECTED, source: WEB_BFF_SAFETY_SOURCE, tenantId: T, subjectId: LEARNER });
    expect(JSON.stringify(frame)).not.toContain(WORDS);

    // The database is back: the broker delivers (and redelivers) the frame.
    await deliver(frame);
    await deliver(frame);
    const after = await snapshot();
    const newReviews = fresh(after.reviews, before.reviews);
    expect(newReviews).toHaveLength(1);
    const recipients = (await resolveResponsibleAdults(db, T, LEARNER)).recipients;
    expect(fresh(after.intents, before.intents)).toHaveLength(recipients.length);
    const newAudits = fresh(after.audits, before.audits);
    expect(newAudits).toHaveLength(1);
    expect(newAudits[0].resource).toBe(`${WEB_BFF_SAFETY_SOURCE}/safety-route`);
    expect(JSON.stringify({ newReviews, newAudits })).not.toContain(WORDS);
  });

  it("a spine frame for a turn the web database recorded after all opens nothing", async () => {
    expect(await route({ getDb: async () => db })).toBe("recorded");
    const once = await snapshot();
    const [audit] = fresh(once.audits, []);
    const key = String((audit.details as Record<string, unknown>).escalationKey);
    const frame = bffSpineFrame({ tenantId: T, learnerId: LEARNER, channel: "homework_helper", escalationKey: key, at: new Date() });
    expect(frame.id).toBe(spineEventIdFor(key));
    await deliver(frame);
    const again = await snapshot();
    expect(again.reviews.map((r) => r.id)).toEqual(once.reviews.map((r) => r.id));
    expect(again.intents.map((r) => r.id)).toEqual(once.intents.map((r) => r.id));
    expect(again.audits).toHaveLength(once.audits.length);
  });

  it("with no durable spine either, an operator is paged — no learner words or ids in any log line", async () => {
    const before = await snapshot();
    const down = failingBeforeCommit(db, 99);
    const outcome = await route({
      getDb: async () => down,
      spineHandoff: async () => false,
    });
    expect(outcome).toBe("not_recorded");
    // Every attempt rolled back whole: no half-open case to mislead the operator queue.
    const after = await snapshot();
    expect(after.reviews).toHaveLength(before.reviews.length);
    expect(after.intents).toHaveLength(before.intents.length);
    expect(after.audits).toHaveLength(before.audits.length);
    const page = logs.map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((l) => l?.msg === "safety_escalation_handoff_failed");
    expect(page).toMatchObject({ level: "error", alert: "page", reason: "no_durable_store", channel: "homework_helper" });
    expect(getSafetyEscalationHandoffMetrics()).toMatchObject({ not_recorded: 1, undurable: 1 });
    const joined = logs.join("\n");
    expect(joined).not.toContain(WORDS);
    expect(joined).not.toContain("synthetic-be02");
    expect(joined).not.toContain(LEARNER);
    expect(joined).not.toContain(actor.id);
  });
});

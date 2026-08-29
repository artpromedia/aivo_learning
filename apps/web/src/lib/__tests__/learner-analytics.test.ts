/**
 * The learner-safe analytics CONTRACT and CLIENT TRANSPORT.
 *
 * Two things are being pinned here. First the privacy contract: a closed event
 * vocabulary, a closed property vocabulary, free text that is structurally
 * unrepresentable, and TOTAL batch rejection so a leaking build cannot land
 * its compliant half. Second the transport honesty: a bounded drop-oldest
 * queue, 2xx confirms, 4xx drops the poisoned batch, 5xx and network requeue,
 * and the offline and reconciliation states are themselves reported rather
 * than guessed at by a surface.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore } from "../offline/storage";
import {
  ALLOWED_EVENT_PROPS,
  LEARNER_ANALYTICS_LIMITS,
  LEARNER_ANALYTICS_PATH,
  LEARNER_ANALYTICS_QUEUE_KEY,
  LEARNER_ANALYTICS_SCHEMA_VERSION,
  LEARNER_EVENT_NAMES,
  PROHIBITED_KEY_FRAGMENTS,
  _resetLearnerAnalytics,
  configureLearnerAnalytics,
  flushLearnerAnalytics,
  learnerAnalyticsQueueSnapshot,
  learnerDurationBucket,
  pendingLearnerAnalyticsCount,
  trackLearnerEvent,
  validateLearnerEventBatch,
  type LearnerAnalyticsEvent,
  type LearnerEventName,
} from "../learner-analytics";

let keyCounter = 0;
function event(
  name: string,
  props?: Record<string, unknown>,
): Record<string, unknown> {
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

describe("event vocabulary", () => {
  it("is closed, unique and covers every surface the redesign emits from", () => {
    const names = new Set<string>(LEARNER_EVENT_NAMES);
    expect(names.size).toBe(LEARNER_EVENT_NAMES.length);
    for (const required of [
      "mission_shown",
      "mission_started",
      "mission_resumed",
      "mission_completed",
      "mission_abandoned",
      "adult_rescue_requested",
      "support_opened",
      "support_used",
      "break_requested",
      "break_completed",
      "recommendation_reason_shown",
      "recommendation_accepted",
      "recommendation_rejected",
      "interest_action",
      "interest_opt_out",
      "regulation_selected",
      "regulation_return",
      "explainer_played",
      "explainer_skipped",
      "explainer_fallback",
      "profile_resolution",
      "accessibility_method",
      "offline_state",
      "reconciliation_state",
      "pref_changed",
      "session_choice",
      "adult_request_created",
      "adult_request_cancelled",
      "recognition_viewed",
      "quiet_mode_toggled",
      "focus_state_changed",
      "emergency_assist_used",
      "quiz_flagged",
      "quiz_submitted",
      "hint_rung_shown",
      "homework_practice_completed",
      "safe_unknown_entered",
      "safe_unknown_recovered",
      "profile_read_failed",
      "pin_help_requested",
      "tutor_preview_started",
      "why_expanded",
      "response_method_changed",
      "calm_opened",
      "support_floor_shown",
    ]) {
      expect(names.has(required)).toBe(true);
    }
  });

  it("names are snake_case only, matching the client telemetry convention", () => {
    for (const name of LEARNER_EVENT_NAMES) expect(name).toMatch(/^[a-z][a-z0-9_]*$/);
  });

  it("no allowed property key trips the prohibited-fragment list", () => {
    // A key that is both allowed and banned would be dead on arrival, and the
    // ban is a substring match, so this is a real trap (a key holding "age",
    // "level" or "text" anywhere inside it is refused).
    for (const key of Object.keys(ALLOWED_EVENT_PROPS)) {
      const lower = key.toLowerCase();
      const banned = PROHIBITED_KEY_FRAGMENTS.find((frag) => lower.includes(frag));
      expect(banned, `allowed prop "${key}" collides with banned fragment "${banned}"`).toBeUndefined();
    }
  });
});

describe("batch validation", () => {
  it("accepts a well-formed batch", () => {
    const v = validateLearnerEventBatch(
      batch([
        event("mission_shown", { state: "resume", step: 3, total: 8 }),
        event("support_used", { id: "read_aloud", representation: "iconic" }),
        event("regulation_return", { outcome: "returned", bucket: "lt_2m" }),
      ]),
    );
    expect(v.problems).toEqual([]);
    expect(v.ok).toBe(true);
    expect(v.events).toHaveLength(3);
  });

  it("REQUIRED MUTATION TEST: an unknown event name refuses the whole batch", () => {
    const v = validateLearnerEventBatch(
      batch([event("mission_shown", { state: "resume" }), event("learner_felt_sad")]),
    );
    expect(v.ok).toBe(false);
    expect(v.problems).toContain("event_1_unknown_name");
    // TOTAL rejection: the compliant sibling does not survive.
    expect(v.events).toHaveLength(0);
  });

  it("REQUIRED MUTATION TEST: an unknown prop key refuses the whole batch", () => {
    const v = validateLearnerEventBatch(
      batch([event("mission_shown", { state: "resume" }), event("calm_opened", { surprise: "x" })]),
    );
    expect(v.ok).toBe(false);
    expect(v.problems).toContain("event_1_unknown_key");
    expect(v.events).toHaveLength(0);
  });

  it("REQUIRED MUTATION TEST: a free-text prop refuses the whole batch", () => {
    // Two shapes of free text, both refused, each with its own reason code.
    // (a) a key the policy bans by name, whatever the value.
    for (const key of [
      "learnerName",
      "childName",
      "note",
      "comment",
      "chatTranscript",
      "diagnosis",
      "iepGoal",
      "assessmentAnswer",
      "message",
      "freeText",
      "supportLevel",
      "gradeBand",
      "durationMs",
      "detail",
      "rawValue",
    ]) {
      const v = validateLearnerEventBatch(
        batch([event("mission_shown", { state: "resume" }), event("support_used", { [key]: "x" })]),
      );
      expect(v.ok, `prop key "${key}" must be refused`).toBe(false);
      expect(v.problems.some((p) => p.includes("prohibited_key"))).toBe(true);
      expect(v.events).toHaveLength(0);
    }
    // (b) prose smuggled into an ALLOWED key. Bounded identifiers only.
    for (const value of [
      "Jordan seemed upset about fractions today",
      "he said he hates this",
      "Nova, the math tutor",
      "https://example.test/notes",
      "A".repeat(64),
    ]) {
      const v = validateLearnerEventBatch(batch([event("tutor_preview_started", { tutor: value })]));
      expect(v.ok, `value "${value.slice(0, 16)}" must be refused`).toBe(false);
      expect(v.problems).toContain("event_0_invalid_value_tutor");
      expect(v.events).toHaveLength(0);
    }
  });

  it("refuses a batch that tries to name its own subject", () => {
    // Identity is server-attached. There is nowhere on the wire to put it, and
    // an attempt to add one is a policy breach with its own reason code.
    const withLearner = validateLearnerEventBatch(
      batch([event("mission_shown", { state: "resume" })], { learnerId: "someone-else" }),
    );
    expect(withLearner.ok).toBe(false);
    expect(withLearner.problems).toContain("batch_prohibited_key_learner");

    const withTenant = validateLearnerEventBatch(
      batch([event("mission_shown", { state: "resume" })], { tenantId: "tenant-x" }),
    );
    expect(withTenant.ok).toBe(false);
    expect(withTenant.problems.some((p) => p.startsWith("batch_"))).toBe(true);

    const eventLevelIdentity = validateLearnerEventBatch(
      batch([{ ...event("mission_shown", { state: "resume" }), learnerId: "someone-else" }]),
    );
    expect(eventLevelIdentity.ok).toBe(false);
    expect(eventLevelIdentity.problems).toContain("event_0_prohibited_key_learner");
  });

  it("rejects bad enum values, bad envelopes and over-cap batches", () => {
    expect(
      validateLearnerEventBatch(batch([event("mission_shown", { state: "vibing" })])).problems,
    ).toContain("event_0_invalid_value_state");
    expect(
      validateLearnerEventBatch(batch([event("support_used", { id: "secret_menu" })])).problems,
    ).toContain("event_0_invalid_value_id");
    expect(validateLearnerEventBatch(batch([], {})).problems).toContain("events_empty");
    expect(validateLearnerEventBatch({ ...batch([event("calm_opened")]), surface: "smarttv" }).problems).toContain(
      "surface",
    );
    expect(
      validateLearnerEventBatch({ ...batch([event("calm_opened")]), schemaVersion: 2 }).problems,
    ).toContain("schema_version");
    expect(validateLearnerEventBatch(null).problems).toEqual(["not_an_object"]);
    const overCap = validateLearnerEventBatch(
      batch(
        Array.from({ length: LEARNER_ANALYTICS_LIMITS.maxEventsPerBatch + 1 }, () =>
          event("calm_opened"),
        ),
      ),
    );
    expect(overCap.problems).toContain("events_over_cap");
    const tooManyProps = validateLearnerEventBatch(
      batch([
        event("mission_shown", {
          state: "resume",
          mode: "standard",
          band: "g35",
          kind: "continue",
          step: 1,
          total: 4,
          count: 1,
          depth: 0,
          attempt: 0,
        }),
      ]),
    );
    expect(tooManyProps.problems).toContain("event_0_props_over_cap");
  });

  it("rejects a malformed idempotency key or timestamp", () => {
    const bad = validateLearnerEventBatch({
      schemaVersion: LEARNER_ANALYTICS_SCHEMA_VERSION,
      surface: "web",
      events: [{ name: "calm_opened", at: "yesterday", idempotencyKey: "short" }],
    });
    expect(bad.problems).toContain("event_0_at");
    expect(bad.problems).toContain("event_0_idempotency");
  });
});

describe("durations", () => {
  it("buckets rather than reporting raw milliseconds", () => {
    expect(learnerDurationBucket(1_200)).toBe("lt_5s");
    expect(learnerDurationBucket(20_000)).toBe("lt_30s");
    expect(learnerDurationBucket(90_000)).toBe("lt_2m");
    expect(learnerDurationBucket(200_000)).toBe("lt_5m");
    expect(learnerDurationBucket(600_000)).toBe("lt_15m");
    expect(learnerDurationBucket(3_600_000)).toBe("gte_15m");
    expect(learnerDurationBucket(Number.NaN)).toBe("lt_5s");
    // The only duration-shaped prop is the bucket. A raw one cannot be sent.
    expect(ALLOWED_EVENT_PROPS.bucket).toBeTypeOf("function");
    expect(ALLOWED_EVENT_PROPS.durationMs).toBeUndefined();
  });
});

/* -------------------------------- transport ------------------------------- */

interface Sent {
  url: string;
  body: Record<string, unknown>;
}

function fakeFetch(statuses: number[]) {
  const sent: Sent[] = [];
  let call = 0;
  const fn = vi.fn(async (url: unknown, init?: unknown) => {
    const opts = init as { body?: string } | undefined;
    sent.push({ url: String(url), body: JSON.parse(opts?.body ?? "{}") as Record<string, unknown> });
    const status = statuses[Math.min(call, statuses.length - 1)];
    call += 1;
    if (status === 0) throw new Error("network down");
    return { ok: status >= 200 && status < 300, status } as Response;
  });
  return { fn: fn as unknown as typeof fetch, sent };
}

describe("client transport", () => {
  beforeEach(() => {
    _resetLearnerAnalytics();
  });
  afterEach(() => {
    _resetLearnerAnalytics();
  });

  it("is inert before configuration, so a server pass queues nothing", () => {
    trackLearnerEvent("mission_shown", { state: "resume" });
    expect(pendingLearnerAnalyticsCount()).toBe(0);
  });

  it("batches to the intake route and confirms on 2xx", async () => {
    const { fn, sent } = fakeFetch([200]);
    configureLearnerAnalytics({ surface: "web", store: null, fetchFn: fn, autoFlushMs: null });
    trackLearnerEvent("mission_shown", { state: "resume" });
    trackLearnerEvent("support_opened");
    const res = await flushLearnerAnalytics();
    expect(res).toEqual({ sent: 2, kept: 0 });
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe(LEARNER_ANALYTICS_PATH);
    expect(sent[0].body.schemaVersion).toBe(LEARNER_ANALYTICS_SCHEMA_VERSION);
    expect(sent[0].body.surface).toBe("web");
    // The wire batch carries no identity of any kind.
    expect(Object.keys(sent[0].body).sort()).toEqual(["events", "schemaVersion", "surface"]);
    // And what it does carry passes the shared contract unchanged.
    expect(validateLearnerEventBatch(sent[0].body).ok).toBe(true);
  });

  it("drops a poisoned batch on 4xx and reports the drop honestly", async () => {
    const { fn } = fakeFetch([400, 200]);
    configureLearnerAnalytics({ surface: "web", store: null, fetchFn: fn, autoFlushMs: null });
    trackLearnerEvent("quiz_flagged");
    const first = await flushLearnerAnalytics();
    expect(first.sent).toBe(0);
    const queued = learnerAnalyticsQueueSnapshot();
    // The refused event is gone; a report of the drop took its place.
    expect(queued.map((e) => e.name)).toEqual(["reconciliation_state"]);
    expect(queued[0].props).toMatchObject({ state: "dropped", reason: "poisoned_batch" });
  });

  it("requeues on 5xx and on a network failure, and never fabricates a send", async () => {
    const { fn } = fakeFetch([503]);
    configureLearnerAnalytics({ surface: "web", store: null, fetchFn: fn, autoFlushMs: null });
    trackLearnerEvent("mission_started");
    const res = await flushLearnerAnalytics();
    expect(res.sent).toBe(0);
    expect(learnerAnalyticsQueueSnapshot().some((e) => e.name === "mission_started")).toBe(true);

    _resetLearnerAnalytics();
    const net = fakeFetch([0]);
    configureLearnerAnalytics({ surface: "web", store: null, fetchFn: net.fn, autoFlushMs: null });
    trackLearnerEvent("mission_started");
    await flushLearnerAnalytics();
    expect(learnerAnalyticsQueueSnapshot().some((e) => e.name === "mission_started")).toBe(true);
  });

  it("requeues a 429 rather than treating a rate limit as a poisoned batch", async () => {
    const { fn } = fakeFetch([429]);
    configureLearnerAnalytics({ surface: "web", store: null, fetchFn: fn, autoFlushMs: null });
    trackLearnerEvent("mission_started");
    await flushLearnerAnalytics();
    expect(learnerAnalyticsQueueSnapshot().some((e) => e.name === "mission_started")).toBe(true);
  });

  it("reports its own offline and reconciliation state", async () => {
    const { fn } = fakeFetch([0, 200, 200]);
    configureLearnerAnalytics({ surface: "web", store: null, fetchFn: fn, autoFlushMs: null });
    trackLearnerEvent("emergency_assist_used", { delivery: "queued" });
    await flushLearnerAnalytics();
    expect(learnerAnalyticsQueueSnapshot().some((e) => e.name === "offline_state")).toBe(true);
    // Connectivity returns: the held events replay, and the replay itself is
    // reported. The report is QUEUED for the next flush rather than claimed as
    // already delivered.
    const replayed = await flushLearnerAnalytics();
    expect(replayed.sent).toBe(2);
    expect(learnerAnalyticsQueueSnapshot().map((e) => e.name)).toEqual(["reconciliation_state"]);
    expect(learnerAnalyticsQueueSnapshot()[0].props).toMatchObject({ state: "reconciled", count: 2 });
    // And it drains on the flush after that, leaving nothing behind.
    await flushLearnerAnalytics();
    expect(pendingLearnerAnalyticsCount()).toBe(0);
  });

  it("is bounded and drops the OLDEST events, reporting the overflow once", async () => {
    configureLearnerAnalytics({
      surface: "web",
      store: null,
      fetchFn: fakeFetch([200]).fn,
      autoFlushMs: null,
    });
    for (let i = 0; i < 260; i++) trackLearnerEvent("why_expanded");
    expect(pendingLearnerAnalyticsCount()).toBe(200);
    const overflow = learnerAnalyticsQueueSnapshot().filter(
      (e) => e.name === "reconciliation_state",
    );
    expect(overflow).toHaveLength(1);
    expect(overflow[0].props).toMatchObject({ state: "dropped", reason: "queue_overflow" });
  });

  it("persists through the injected store and rehydrates on the next start", async () => {
    const store = createMemoryStore();
    configureLearnerAnalytics({
      surface: "mobile",
      store,
      fetchFn: fakeFetch([503]).fn,
      autoFlushMs: null,
    });
    trackLearnerEvent("safe_unknown_entered", { reason: "profile_read_failed" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const persisted = await store.getItem(LEARNER_ANALYTICS_QUEUE_KEY);
    expect(persisted).toBeTruthy();
    expect((JSON.parse(persisted as string) as LearnerAnalyticsEvent[])[0].name).toBe(
      "safe_unknown_entered",
    );

    // App restart: the same store, a fresh transport.
    _resetLearnerAnalytics();
    const { fn, sent } = fakeFetch([200]);
    configureLearnerAnalytics({ surface: "mobile", store, fetchFn: fn, autoFlushMs: null });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(pendingLearnerAnalyticsCount()).toBe(1);
    await flushLearnerAnalytics();
    expect((sent[0].body.events as LearnerAnalyticsEvent[])[0].name).toBe("safe_unknown_entered");
  });

  it("drops queue entries past the bounded offline retention and says so", async () => {
    const stale: LearnerAnalyticsEvent = {
      name: "mission_shown" as LearnerEventName,
      at: new Date(Date.now() - 96 * 3_600_000).toISOString(),
      idempotencyKey: "stale_key_0000001",
      props: { state: "resume" },
    };
    const store = createMemoryStore({ [LEARNER_ANALYTICS_QUEUE_KEY]: JSON.stringify([stale]) });
    configureLearnerAnalytics({
      surface: "mobile",
      store,
      fetchFn: fakeFetch([200]).fn,
      autoFlushMs: null,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const names = learnerAnalyticsQueueSnapshot().map((e) => e.name);
    expect(names).not.toContain("mission_shown");
    expect(names).toContain("reconciliation_state");
  });

  it("survives a store that refuses to read or write", async () => {
    const hostile = {
      async getItem() {
        throw new Error("blocked");
      },
      async setItem() {
        throw new Error("quota");
      },
      async removeItem() {
        throw new Error("blocked");
      },
    };
    configureLearnerAnalytics({
      surface: "web",
      store: hostile,
      fetchFn: fakeFetch([200]).fn,
      autoFlushMs: null,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    trackLearnerEvent("pin_help_requested", { attempt: 5 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(pendingLearnerAnalyticsCount()).toBe(1);
    await expect(flushLearnerAnalytics()).resolves.toEqual({ sent: 1, kept: 0 });
  });
});

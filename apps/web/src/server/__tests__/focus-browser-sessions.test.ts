/**
 * Browser-owned Focus sessions (audit F10 / Code 6): the browser's session
 * belongs to the browser — learner-authenticated, tab-scoped, policy- and
 * entitlement-gated on ITS OWN terms. Pins the isolation rules the audit
 * demanded: a linked verified Pad's hardware inclusion never entitles a
 * browser, native focus_sessions rows are untouched by browser lifecycle,
 * the absolute deadline lazily expires, replays converge, and a fresh start
 * in the same tab context supersedes its predecessor.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { DEFAULT_FOCUS_POLICY } from "@aivo/focus-contract";
import { applyFocusAddonLifecycle } from "../services/billing/focusAddons";
import { upsertParentFocusPolicy } from "../services/focus/policy";
import { setFocusRolloutOverrideLoader } from "../services/focus/sessions";
import { createEnrollment, redeemEnrollment } from "../services/devices/enrollment";
import {
  latestBrowserFocusSession,
  reconcileBrowserFocusSession,
  settleBrowserFocusSession,
  startBrowserFocusSession,
} from "../services/focus/browserSessions";

const learnerActor: Actor = { id: "liam", role: "learner", tenantId: T };
const parent: Actor = { id: "ppl-sarah", role: "parent", tenantId: T };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  // The tenant rollout admits browser starts in these tests.
  setFocusRolloutOverrideLoader(async () => ({ focusSessions: true, focusSessionV2Protocol: true }));
});
afterEach(() => setFocusRolloutOverrideLoader(null));

const entitle = () =>
  applyFocusAddonLifecycle(db, T, {
    learnerId: "liam", addOnId: "focus", status: "active", origin: "stripe", externalRef: "sub_web",
    currentPeriodEnd: null, graceExpiresAt: null, cancelAtPeriodEnd: false, catalogVersion: "v",
    effectiveAt: new Date().toISOString(),
  });

const enablePolicy = () =>
  upsertParentFocusPolicy(db, parent, "liam", {
    ...DEFAULT_FOCUS_POLICY,
    enabled: true,
    protectedSessionTypes: ["tutor_lesson", "quiz"],
  });

const startInput = (over: Partial<Parameters<typeof startBrowserFocusSession>[2]> = {}) => ({
  learnerId: "liam",
  operationId: "op-browser-000001",
  browserContextId: "ctx-tab-000001",
  sessionType: "tutor_lesson",
  sessionRef: "lesson-web-1",
  ...over,
});

describe("admission", () => {
  it("a web-only learner with entitlement + an enabled policy starts a tab-scope session", async () => {
    await entitle();
    await enablePolicy();
    const res = await startBrowserFocusSession(db, learnerActor, startInput());
    if ("error" in res) throw new Error(`unexpected ${res.error}`);
    expect(res.replayed).toBe(false);
    expect(res.session).toMatchObject({ state: "active", scope: "tab", sessionType: "tutor_lesson" });
    expect(new Date(res.session.localDeadline).getTime()).toBeGreaterThan(Date.now());
  });

  it("F10 isolation: a linked verified Pad's inclusion never entitles the browser", async () => {
    await enablePolicy();
    // A GENUINE admin-enrolled Pad, linked to the learner.
    const minted = await createEnrollment(db, { id: "adm-1", role: "district_admin", tenantId: T }, { apiBase: "" });
    const pad = await redeemEnrollment(db, { code: minted.code, serial: "PAD-WEB-1" });
    if ("error" in pad) throw new Error("unexpected enrollment denial");
    await db.insert(s.learnerDeviceLinks).values({ tenantId: T, deviceId: pad.deviceId, learnerId: "liam", state: "active" });

    const res = await startBrowserFocusSession(db, learnerActor, startInput());
    expect(res).toEqual({ error: "ENTITLEMENT_DENIED" }); // inclusion is device-scoped
  });

  it("policy gates: disabled (the default) and unprotected types refuse", async () => {
    await entitle();
    expect(await startBrowserFocusSession(db, learnerActor, startInput())).toEqual({ error: "POLICY_DISABLED" });
    await enablePolicy();
    expect(
      await startBrowserFocusSession(db, learnerActor, startInput({ sessionType: "baseline_assessment" })),
    ).toEqual({ error: "POLICY_DISABLED" });
  });

  it("tenant rollout OFF refuses NEW starts but never a replay", async () => {
    await entitle();
    await enablePolicy();
    const started = await startBrowserFocusSession(db, learnerActor, startInput());
    if ("error" in started) throw new Error("unexpected");

    setFocusRolloutOverrideLoader(async () => ({ focusSessions: false }));
    expect(
      await startBrowserFocusSession(db, learnerActor, startInput({ operationId: "op-browser-000002" })),
    ).toEqual({ error: "FOCUS_UNAVAILABLE" });
    const replay = await startBrowserFocusSession(db, learnerActor, startInput());
    if ("error" in replay) throw new Error("a replay must never be rollout-gated");
    expect(replay.replayed).toBe(true);
    expect(replay.session.id).toBe(started.session.id);
  });
});

describe("lifecycle", () => {
  beforeEach(async () => {
    await entitle();
    await enablePolicy();
  });

  it("start is idempotent by operationId; a same-context fresh start supersedes", async () => {
    const first = await startBrowserFocusSession(db, learnerActor, startInput());
    if ("error" in first) throw new Error("unexpected");
    const replay = await startBrowserFocusSession(db, learnerActor, startInput());
    if ("error" in replay) throw new Error("unexpected");
    expect(replay.replayed).toBe(true);
    expect(replay.session.id).toBe(first.session.id);

    const second = await startBrowserFocusSession(db, learnerActor, startInput({ operationId: "op-browser-000002", sessionRef: "lesson-web-2" }));
    if ("error" in second) throw new Error("unexpected");
    const [old] = await db.select().from(s.browserFocusSessions).where(eq(s.browserFocusSessions.id, first.session.id));
    expect(old).toMatchObject({ state: "settled", outcome: "superseded", releaseReason: "session_end" });
    expect(second.session.state).toBe("active");
  });

  it("reconcile bumps the heartbeat; past the absolute deadline it settles expired", async () => {
    const started = await startBrowserFocusSession(db, learnerActor, startInput());
    if ("error" in started) throw new Error("unexpected");
    const beat = await reconcileBrowserFocusSession(db, learnerActor, { learnerId: "liam", id: started.session.id });
    expect(beat?.state).toBe("active");
    expect(new Date(beat!.lastSeenAt).getTime()).toBeGreaterThanOrEqual(new Date(started.session.lastSeenAt).getTime());

    await db
      .update(s.browserFocusSessions)
      .set({ localDeadline: new Date(Date.now() - 1_000) })
      .where(eq(s.browserFocusSessions.id, started.session.id));
    const expired = await reconcileBrowserFocusSession(db, learnerActor, { learnerId: "liam", id: started.session.id });
    expect(expired).toMatchObject({ state: "settled", outcome: "expired", releaseReason: "max_duration" });
  });

  it("terminal is idempotent: the first outcome wins and replays read it back", async () => {
    const started = await startBrowserFocusSession(db, learnerActor, startInput());
    if ("error" in started) throw new Error("unexpected");
    const done = await settleBrowserFocusSession(db, learnerActor, { learnerId: "liam", id: started.session.id, outcome: "released" });
    expect(done).toMatchObject({ state: "settled", outcome: "released", releaseReason: "session_end" });
    const again = await settleBrowserFocusSession(db, learnerActor, { learnerId: "liam", id: started.session.id, outcome: "released" });
    expect(again && !("error" in again) ? again.outcome : null).toBe("released"); // first outcome is the truth
  });

  it("F10 isolation: browser lifecycle never touches native focus_sessions, and vice versa", async () => {
    const before = await db.select().from(s.focusSessions).where(eq(s.focusSessions.tenantId, T));
    const started = await startBrowserFocusSession(db, learnerActor, startInput());
    if ("error" in started) throw new Error("unexpected");
    await settleBrowserFocusSession(db, learnerActor, { learnerId: "liam", id: started.session.id, outcome: "released" });
    const after = await db.select().from(s.focusSessions).where(eq(s.focusSessions.tenantId, T));
    expect(after.length).toBe(before.length); // no native rows minted

    // A native device session existing does not become the browser's view.
    await db.insert(s.focusSessions).values({
      tenantId: T, clientOperationId: "op-native-1", deviceId: "dev-native", learnerId: "liam",
      sessionType: "tutor_lesson", sessionRef: "lesson-native", requestedCapability: "aivoos_verified",
      verifiedCapability: "aivoos_verified", localDeadline: new Date(Date.now() + 30 * 60_000), state: "active",
    });
    const latest = await latestBrowserFocusSession(db, T, "liam");
    expect(latest?.id).toBe(started.session.id); // the browser row, not the Pad's
    expect(latest?.scope).toBe("tab");
  });

  it("learner/tenant binding: another learner's id cannot reconcile or settle this session", async () => {
    const started = await startBrowserFocusSession(db, learnerActor, startInput());
    if ("error" in started) throw new Error("unexpected");
    expect(await reconcileBrowserFocusSession(db, learnerActor, { learnerId: "maya", id: started.session.id })).toBeNull();
    expect(
      await settleBrowserFocusSession(db, learnerActor, { learnerId: "maya", id: started.session.id, outcome: "released" }),
    ).toBeNull();
    const [row] = await db.select().from(s.browserFocusSessions).where(and(eq(s.browserFocusSessions.id, started.session.id), eq(s.browserFocusSessions.state, "active")));
    expect(row).toBeTruthy(); // untouched
  });
});

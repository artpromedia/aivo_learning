/**
 * Lesson Lock controller — the pure state machine behind the AIVO Pad lock.
 * Exercises: policy gating, engage-first ordering, offline queue + pair-
 * cancellation, unlockOn semantics, server-verified override, sync
 * reconciliation (reboot re-engage + remote unlock), and the watchdog.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  LessonLockController,
  type LessonLockDeps,
  type LessonLockMode,
  type LessonLockPolicy,
  type StartResult,
} from "../lessonLock/lessonLockController.ts";

const basePolicy: LessonLockPolicy = {
  enabled: true,
  lockOnSessionStart: true,
  unlockOn: "lesson_complete",
  allowTeacherOverride: true,
  maxSessionMinutes: 45,
};

interface Harness {
  controller: LessonLockController;
  calls: string[];
  queued: { starts: string[]; completes: string[] };
  setPolicy(p: LessonLockPolicy | null): void;
  setEngageMode(m: LessonLockMode): void;
  setStartResult(r: StartResult): void;
  setOverrideResult(r: "released" | "denied" | "offline"): void;
}

function makeHarness(policy: LessonLockPolicy | null = basePolicy): Harness {
  const calls: string[] = [];
  const queued = { starts: [] as string[], completes: [] as string[] };
  let currentPolicy = policy;
  let engageMode: LessonLockMode = "lock_task";
  let startResult: StartResult = { ok: true, sessionId: "ls-1" };
  let overrideResult: "released" | "denied" | "offline" = "released";

  const deps: LessonLockDeps = {
    policy: () => currentPolicy,
    native: {
      engage: async () => {
        calls.push("native.engage");
        return engageMode;
      },
      release: async () => {
        calls.push("native.release");
      },
    },
    api: {
      startSession: async (_learnerId, lessonRef) => {
        calls.push(`api.start:${lessonRef}`);
        return startResult;
      },
      completeSession: async (sessionId) => {
        calls.push(`api.complete:${sessionId}`);
        return { ok: true, transient: false };
      },
      overrideSession: async (sessionId) => {
        calls.push(`api.override:${sessionId}`);
        return overrideResult;
      },
    },
    queue: {
      enqueueStart: async (_learnerId, lessonRef) => {
        queued.starts.push(lessonRef);
      },
      enqueueComplete: async (sessionId) => {
        queued.completes.push(sessionId);
      },
      cancelStart: async (lessonRef) => {
        const i = queued.starts.indexOf(lessonRef);
        if (i < 0) return false;
        queued.starts.splice(i, 1);
        calls.push(`queue.cancel:${lessonRef}`);
        return true;
      },
    },
  };
  return {
    controller: new LessonLockController(deps),
    calls,
    queued,
    setPolicy: (p) => {
      currentPolicy = p;
    },
    setEngageMode: (m) => {
      engageMode = m;
    },
    setStartResult: (r) => {
      startResult = r;
    },
    setOverrideResult: (r) => {
      overrideResult = r;
    },
  };
}

let h: Harness;
beforeEach(() => {
  h = makeHarness();
});

test("no policy / disabled policy → no lock, no native calls", async () => {
  const off = makeHarness(null);
  assert.equal(await off.controller.beginLesson("liam", "lesson-1"), false);
  assert.deepEqual(off.calls, []);

  const disabled = makeHarness({ ...basePolicy, enabled: false });
  assert.equal(await disabled.controller.beginLesson("liam", "lesson-1"), false);
  assert.deepEqual(disabled.calls, []);
});

test("beginLesson engages the native lock BEFORE the server write and stores the session id", async () => {
  assert.equal(await h.controller.beginLesson("liam", "lesson-1"), true);
  assert.deepEqual(h.calls, ["native.engage", "api.start:lesson-1"]);
  const snap = h.controller.snapshot();
  assert.equal(snap.phase, "locked");
  assert.equal(snap.mode, "lock_task");
  assert.equal(snap.sessionId, "ls-1");
  // Idempotent per lessonRef: no duplicate engage/start.
  await h.controller.beginLesson("liam", "lesson-1");
  assert.deepEqual(h.calls, ["native.engage", "api.start:lesson-1"]);
});

test("transient start failure queues the event; the device still locks (fail safe)", async () => {
  h.setStartResult({ ok: false, transient: true });
  await h.controller.beginLesson("liam", "lesson-1");
  assert.equal(h.controller.snapshot().phase, "locked");
  assert.equal(h.controller.snapshot().sessionId, null);
  assert.deepEqual(h.queued.starts, ["lesson-1"]);
});

test("completeLesson reports then releases; offline start+complete pair-cancels", async () => {
  await h.controller.beginLesson("liam", "lesson-1");
  await h.controller.completeLesson();
  assert.deepEqual(h.calls, ["native.engage", "api.start:lesson-1", "api.complete:ls-1", "native.release"]);
  assert.equal(h.controller.snapshot().phase, "idle");

  // Fully-offline lesson: queued start is cancelled instead of replayed.
  const off = makeHarness();
  off.setStartResult({ ok: false, transient: true });
  await off.controller.beginLesson("liam", "lesson-2");
  await off.controller.completeLesson();
  assert.deepEqual(off.queued.starts, []); // pair-cancelled
  assert.ok(off.calls.includes("queue.cancel:lesson-2"));
  assert.ok(off.calls.includes("native.release"));
});

test("endSession honors unlockOn: lesson_complete keeps the device locked; session_end releases", async () => {
  await h.controller.beginLesson("liam", "lesson-1");
  assert.equal(await h.controller.endSession(), "kept");
  assert.equal(h.controller.snapshot().phase, "locked");

  const se = makeHarness({ ...basePolicy, unlockOn: "session_end" });
  await se.controller.beginLesson("liam", "lesson-1");
  assert.equal(await se.controller.endSession(), "released");
  assert.equal(se.controller.snapshot().phase, "idle");
});

test("override is server-verified: released unlocks, denied keeps the lock, offline start refuses", async () => {
  await h.controller.beginLesson("liam", "lesson-1");
  h.setOverrideResult("denied");
  assert.equal(await h.controller.requestOverride("0000"), "denied");
  assert.equal(h.controller.snapshot().phase, "locked");
  h.setOverrideResult("released");
  assert.equal(await h.controller.requestOverride("2468"), "released");
  assert.equal(h.controller.snapshot().phase, "idle");
  assert.equal(await h.controller.requestOverride("2468"), "not_locked");

  // Start still queued (no server session) → override cannot be verified.
  const off = makeHarness();
  off.setStartResult({ ok: false, transient: true });
  await off.controller.beginLesson("liam", "lesson-3");
  assert.equal(await off.controller.requestOverride("2468"), "offline");
  assert.equal(off.controller.snapshot().phase, "locked");
});

test("adoptServerSession re-engages after a reboot and releases after a remote override", async () => {
  // Reboot recovery: idle device, server reports an active lock.
  await h.controller.adoptServerSession({ id: "ls-9", lessonRef: "lesson-9", learnerId: "liam" });
  const snap = h.controller.snapshot();
  assert.equal(snap.phase, "locked");
  assert.equal(snap.sessionId, "ls-9");
  assert.ok(h.calls.includes("native.engage"));

  // Remote unlock (console override / expiry): server reports no active lock.
  await h.controller.adoptServerSession(null);
  assert.equal(h.controller.snapshot().phase, "idle");
  assert.ok(h.calls.includes("native.release"));
});

test("adoptServerSession fills in the session id for a flushed queued start", async () => {
  h.setStartResult({ ok: false, transient: true });
  await h.controller.beginLesson("liam", "lesson-1");
  assert.equal(h.controller.snapshot().sessionId, null);
  await h.controller.adoptServerSession({ id: "ls-77", lessonRef: "lesson-1", learnerId: "liam" });
  assert.equal(h.controller.snapshot().sessionId, "ls-77");
  assert.equal(h.controller.snapshot().phase, "locked");
});

test("adoptServerSession never engages when the policy is off", async () => {
  const off = makeHarness({ ...basePolicy, enabled: false });
  await off.controller.adoptServerSession({ id: "ls-9", lessonRef: "lesson-9", learnerId: "liam" });
  assert.equal(off.controller.snapshot().phase, "idle");
  assert.deepEqual(off.calls, []);
});

test("watchdog reEngage re-locks only while a session is active", async () => {
  await h.controller.reEngage();
  assert.deepEqual(h.calls, []); // idle → nothing
  await h.controller.beginLesson("liam", "lesson-1");
  h.calls.length = 0;
  await h.controller.reEngage();
  assert.deepEqual(h.calls, ["native.engage"]);
});

test("F14: engage returning unavailable never reports phase locked and starts no server lock session", async () => {
  h.setEngageMode("unavailable");
  const engaged = await h.controller.beginLesson("liam", "lesson-unavail");
  assert.equal(engaged, false);
  const snap = h.controller.snapshot();
  assert.equal(snap.phase, "unavailable");
  assert.equal(snap.mode, "unavailable");
  assert.equal(snap.sessionId, null);
  assert.deepEqual(h.calls, ["native.engage"]);
  assert.equal(await h.controller.requestOverride("2468"), "not_locked");
  assert.equal(await h.controller.endSession(), "released");
  assert.equal(h.controller.snapshot().phase, "idle");
});

test("F14: engage returning screen_pinning reports phase pinned (not locked) and keeps mode screen_pinning", async () => {
  h.setEngageMode("screen_pinning");
  const engaged = await h.controller.beginLesson("liam", "lesson-pin");
  assert.equal(engaged, true);
  const snap = h.controller.snapshot();
  assert.equal(snap.phase, "pinned");
  assert.equal(snap.mode, "screen_pinning");
  assert.equal(snap.sessionId, "ls-1");
});

test("F14: adoptServerSession and reEngage reflect unavailable/screen_pinning honestly instead of claiming locked", async () => {
  h.setEngageMode("unavailable");
  await h.controller.adoptServerSession({ id: "ls-unavail", lessonRef: "lesson-9", learnerId: "liam" });
  assert.equal(h.controller.snapshot().phase, "unavailable");
  assert.equal(h.controller.snapshot().mode, "unavailable");

  h.setEngageMode("screen_pinning");
  await h.controller.reEngage();
  assert.equal(h.controller.snapshot().phase, "pinned");
  assert.equal(h.controller.snapshot().mode, "screen_pinning");
});

test("Finding 57(a): reEngage after beginLesson unavailable does not lock without a server session", async () => {
  h.setEngageMode("unavailable");
  const engaged = await h.controller.beginLesson("liam", "lesson-unavail-reengage");
  assert.equal(engaged, false);
  assert.equal(h.controller.snapshot().phase, "unavailable");
  assert.equal(h.controller.snapshot().sessionId, null);

  h.calls.length = 0;
  h.setEngageMode("lock_task");
  await h.controller.reEngage();

  // Must not enter locked/pinned with sessionId: null and nothing queued (which
  // would trap requestOverride in "offline" forever and hide the lock from the console).
  const snap = h.controller.snapshot();
  assert.equal(snap.phase, "unavailable");
  assert.equal(snap.mode, "unavailable");
  assert.equal(snap.sessionId, null);
  assert.deepEqual(h.calls, []);
  assert.equal(await h.controller.requestOverride("2468"), "not_locked");
});

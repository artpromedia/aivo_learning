/**
 * MEASURED timing baseline (P06) — the numbers the shard planner packs by.
 *  - job logs parse from the runner's own journal (wall clock per flow) or,
 *    when a lane never printed it, from its per-flow start markers;
 *  - the fold is explicit and reproducible (worst sample + margin; a
 *    failure-only flow is scaled up; iOS flows the primary lane never reached
 *    are DERIVED from Android × the measured p90 ratio and labelled so);
 *  - a flow with no measurement fails planning (never a guessed duration);
 *  - the COMMITTED baseline is internally consistent with that method and
 *    every sample traces back to a named run/job/SHA.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FAILURE_ONLY_FACTOR,
  MEASUREMENT_MARGIN,
  buildBaseline,
  extendBaseline,
  jobsOfBaseline,
  loadBaseline,
  parseJobLog,
  planBasis,
  planSeconds,
  profileOfLane,
  // @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
} from "../../scripts/e2e-timing-baseline.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { manifest } from "../../scripts/maestro-fixture-manifest.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { flowTimeoutSeconds, plan } from "../../scripts/e2e-plan.mjs";

const journalLog = [
  "﻿2026-09-23T05:00:00.0000000Z Current runner version: '2.328.0'",
  "2026-09-23T05:09:12.0000000Z ── flow 1/3: a.yaml (attempt 1) ──",
  '2026-09-23T06:13:33.6235600Z {"kind":"run-start","suiteName":"ios-shard1","flows":["a.yaml","b.yaml","c.yaml"]}',
  '2026-09-23T06:13:33.6255010Z {"kind":"flow-final","flow":"a.yaml","status":"passed","attempts":1,"startedAt":"2026-09-23T05:09:12.951Z","finishedAt":"2026-09-23T05:10:40.169Z","durationMs":87218}',
  '2026-09-23T06:13:33.6272050Z {"kind":"flow-final","flow":"b.yaml","status":"failed","attempts":2,"startedAt":"2026-09-23T05:10:40.201Z","finishedAt":"2026-09-23T05:20:40.201Z","durationMs":600000}',
  '2026-09-23T06:13:33.6282050Z {"kind":"flow-final","flow":"c.yaml","status":"not-executed","attempts":0,"durationMs":0}',
  "2026-09-23T06:10:00.0000000Z per-flow runner: 1 passed, 1 failed, 1 not-executed (of 3)",
  "2026-09-23T06:20:00.0000000Z Cleaning up orphan processes",
].join("\n");

const markerLog = [
  "2026-09-23T05:00:00.0000000Z Current runner version: '2.328.0'",
  "2026-09-23T05:06:27.8413916Z ── flow 1/3: x.yaml (attempt 1) ──",
  "2026-09-23T05:08:30.8007061Z [Passed] x (1m 40s)",
  "2026-09-23T05:08:32.0572064Z ── flow 2/3: y.yaml (attempt 1) ──",
  "2026-09-23T05:10:32.0000000Z ── flow 2/3: y.yaml (attempt 2) ──",
  "2026-09-23T05:12:39.7421409Z [Failed] y (2m 07s) (No visible element found)",
  "2026-09-23T05:12:40.6927112Z ── flow 3/3: z.yaml (attempt 1) ──",
  "2026-09-23T05:15:18.6021134Z [Passed] z (2m 24s)",
  "2026-09-23T05:15:20.0000000Z per-flow runner: 2 passed, 1 failed, 0 not-executed (of 3)",
  "2026-09-23T05:15:22.0000000Z lane-result: lane=android-device-small-phone-api30 ok=false",
  "2026-09-23T05:25:20.0000000Z Cleaning up orphan processes",
].join("\n");

const gateWaitLog = [
  "2026-10-12T00:00:00.0000000Z Current runner version: '2.337.0'",
  "2026-10-12T00:01:00.0000000Z ── flow 1/2: a.yaml (attempt 1) ──",
  "2026-10-12T00:02:00.0000000Z [Passed] a (1m 00s)",
  "2026-10-12T00:02:01.0000000Z [lease] waiting for exclusive resource",
  "2026-10-12T00:17:01.0000000Z [lease] waiting for exclusive resource",
  "2026-10-12T00:31:59.0000000Z [lease] waiting for exclusive resource",
  "2026-10-12T00:32:00.0000000Z ── flow 2/2: b.yaml (attempt 1) ──",
  "2026-10-12T00:33:00.0000000Z 1/1 Flow Passed in 1m 00s",
  "2026-10-12T00:33:01.0000000Z per-flow runner: 2 passed, 0 failed, 0 not-executed (of 2)",
  "2026-10-12T00:33:02.0000000Z lane-result: lane=android-device-small-phone-api30 ok=true",
  "2026-10-12T00:40:00.0000000Z Cleaning up orphan processes",
].join("\n");

const missingVerdictLog = [
  "2026-10-12T01:00:00.0000000Z Current runner version: '2.337.0'",
  "2026-10-12T01:01:00.0000000Z ── flow 1/2: a.yaml (attempt 1) ──",
  "2026-10-12T01:31:59.0000000Z [lease] waiting for exclusive resource",
  "2026-10-12T01:32:00.0000000Z ── flow 2/2: b.yaml (attempt 1) ──",
  "2026-10-12T01:33:00.0000000Z [Passed] b (1m 00s)",
  "2026-10-12T01:33:01.0000000Z per-flow runner: 1 passed, 0 failed, 1 not-executed (of 2)",
  "2026-10-12T01:33:02.0000000Z lane-result: lane=android-device-small-phone-api30 ok=false",
  "2026-10-12T01:40:00.0000000Z Cleaning up orphan processes",
].join("\n");

test("parseJobLog: attempt-1 journal samples are kept and attempt-2 flow-final samples are omitted", () => {
  const r = parseJobLog(journalLog);
  assert.equal(r.lane, "ios-shard1");
  assert.deepEqual(
    r.flows.map((f: { flow: string; status: string; seconds: number; source: string }) => [f.flow, f.status, f.seconds, f.source]),
    [["a", "passed", 87.2, "journal"]],
  );
  assert.equal(r.jobStartedAt, "2026-09-23T05:00:00.0000000Z", "a BOM on the first line must not hide the job start");
  assert.equal(r.firstFlowStartedAt, "2026-09-23T05:09:12.0000000Z");
  // b was retried, so it is not a duration sample, but it still ran on the
  // device: teardown starts after it, not after a.
  assert.equal(r.lastFlowEndedAt, "2026-09-23T05:20:40.201Z");
});

test("parseJobLog: marker fallback omits flows with attempt-2 markers", () => {
  const r = parseJobLog(markerLog);
  assert.equal(r.lane, "android-device-small-phone-api30");
  const byFlow = Object.fromEntries(r.flows.map((f: { flow: string; seconds: number; status: string }) => [f.flow, [f.seconds, f.status]]));
  assert.deepEqual(byFlow, {
    x: [123, "passed"], // 05:06:27.84 → its own verdict at 05:08:30.80
    z: [157.9, "passed"], // 05:12:40.69 → its own verdict at 05:15:18.60
  });
});

test("parseJobLog: a retried LAST flow is not a sample but still ends the flow time before teardown", () => {
  const r = parseJobLog(
    [
      "2026-12-12T04:00:00.0000000Z Current runner version: '2.337.0'",
      "2026-12-12T04:05:00.0000000Z ── flow 1/2: a.yaml (attempt 1) ──",
      "2026-12-12T04:08:00.0000000Z [Passed] a (3m 00s)",
      "2026-12-12T04:08:01.0000000Z ── flow 2/2: b.yaml (attempt 1) ──",
      "2026-12-12T04:11:00.0000000Z [Failed] b (2m 59s)",
      "2026-12-12T04:11:01.0000000Z ── flow 2/2: b.yaml (attempt 2) ──",
      "2026-12-12T04:14:00.0000000Z [Passed] b (2m 59s)",
      "2026-12-12T04:14:01.0000000Z per-flow runner: 2 passed, 0 failed, 0 not-executed (of 2)",
      "2026-12-12T04:14:02.0000000Z lane-result: lane=android-shard4 ok=true",
      "2026-12-12T04:14:17.0000000Z Cleaning up orphan processes",
    ].join("\n"),
  );
  assert.deepEqual(
    r.flows.map((f: { flow: string }) => f.flow),
    ["a"],
  );
  assert.equal(r.lastFlowEndedAt, "2026-12-12T04:14:00.0000000Z");
  const baseline = buildBaseline([{ runId: 1, jobId: 11, sha: "a".repeat(40), parsed: r }]);
  assert.equal(baseline.overhead.android.teardownSeconds, 20);
});

test("parseJobLog: marker durations stop at their verdict before gate waits and drive teardown", () => {
  const r = parseJobLog(gateWaitLog);
  assert.deepEqual(
    r.flows.map((f: { flow: string; status: string; seconds: number; source: string }) => [f.flow, f.status, f.seconds, f.source]),
    [
      ["a", "passed", 60, "markers"],
      ["b", "passed", 60, "markers"],
    ],
  );
  assert.equal(r.lastFlowEndedAt, "2026-10-12T00:33:00.0000000Z");
  const baseline = buildBaseline([{ runId: 1, jobId: 11, sha: "a".repeat(40), parsed: r }]);
  assert.equal(baseline.overhead["android-device:small-phone-api30"].teardownSeconds, 420);
});

test("parseJobLog: a marker without a verdict before the next flow marker is not sampled", () => {
  const r = parseJobLog(missingVerdictLog);
  assert.deepEqual(
    r.flows.map((f: { flow: string; seconds: number; status: string }) => [f.flow, f.status, f.seconds]),
    [["b", "passed", 60]],
  );
  assert.equal(r.lastFlowEndedAt, "2026-10-12T01:33:00.0000000Z");
});

test("profileOfLane maps lanes to planning profiles (primary shards vs device lanes)", () => {
  assert.equal(profileOfLane("android-shard2"), "android");
  assert.equal(profileOfLane("ios-shard1"), "ios");
  assert.equal(profileOfLane("ios-device-ipad"), "ios-device:ipad");
  assert.equal(profileOfLane("android-device-small-phone-api30"), "android-device:small-phone-api30");
  assert.equal(profileOfLane("something-else"), null);
});

test("buildBaseline: worst sample + margin; failure-only scaled; iOS derived from the p90 ratio; overhead from job edges", () => {
  const job = (lane: string, flows: [string, string, number][], edges = ["05:00:00", "05:05:00", "05:30:00", "05:40:00"]) => ({
    lane,
    jobStartedAt: `2026-09-23T${edges[0]}Z`,
    firstFlowStartedAt: `2026-09-23T${edges[1]}Z`,
    lastFlowEndedAt: `2026-09-23T${edges[2]}Z`,
    jobEndedAt: `2026-09-23T${edges[3]}Z`,
    flows: flows.map(([flow, status, seconds]) => ({ flow, status, seconds, source: "journal" })),
  });
  const b = buildBaseline([
    { runId: 1, jobId: 11, sha: "a".repeat(40), parsed: job("android-shard1", [["p", "passed", 100], ["q", "passed", 200], ["r", "passed", 50]]) },
    { runId: 2, jobId: 21, sha: "b".repeat(40), parsed: job("android-shard1", [["p", "passed", 120], ["q", "failed", 90]]) },
    { runId: 2, jobId: 22, sha: "b".repeat(40), parsed: job("ios-shard1", [["p", "passed", 300], ["q", "failed", 400]], ["05:00:00", "05:08:00", "05:30:00", "05:52:00"]) },
  ]);
  assert.equal(b.flows.android.p.planSeconds, Math.ceil((120 * (1 + MEASUREMENT_MARGIN)) / 5) * 5); // 135
  assert.equal(b.flows.android.q.planSeconds, 220); // worst 200 (a pass exists) × 1.1
  assert.equal(b.flows.ios.q.basis, "measured-failure-only");
  assert.equal(b.flows.ios.q.planSeconds, Math.ceil((400 * FAILURE_ONLY_FACTOR * (1 + MEASUREMENT_MARGIN)) / 5) * 5); // 660
  // ratios: p 300/120 = 2.5, q 400/200 = 2 → p90 of [2, 2.5] = 2.5
  assert.equal(b.derivations.iosFromAndroidRatioP90, 2.5);
  assert.equal(planSeconds("ios", "r", b), Math.ceil((50 * 2.5 * 1.1) / 5) * 5); // derived, 140
  assert.equal(planBasis("ios", "r", b), "derived-from-android");
  assert.deepEqual(
    { setup: b.overhead.ios.setupSeconds, teardown: b.overhead.ios.teardownSeconds },
    { setup: 480, teardown: 1320 },
  );
  assert.deepEqual(buildBaseline([...[{ runId: 2, jobId: 22, sha: "b".repeat(40), parsed: job("ios-shard1", []) }]]).flows, {});
});

test("planSeconds FAILS CLOSED for a flow nobody measured (a guessed duration is how shards over-pack)", () => {
  const b = { schemaVersion: 1, flows: { android: {} }, derivations: {} };
  assert.throws(() => planSeconds("android", "brand-new-flow", b), /no timing baseline for brand-new-flow on android/);
  assert.throws(() => planSeconds("ios", "brand-new-flow", b), /no timing baseline/);
  assert.equal(planBasis("android", "brand-new-flow", b), "missing");
});

test("the committed baseline covers every flow any first-release plan schedules", () => {
  const baseline = loadBaseline();
  for (const event of ["pull_request", "push", "workflow_run", "schedule"]) {
    const p = plan({ event });
    for (const platform of ["android", "ios"]) {
      if ((platform === "android" && !p.runAndroid) || (platform === "ios" && !p.runIos)) continue;
      for (const f of Object.keys(manifest({ suite: p.suite, platform }).flows)) {
        assert.ok(planSeconds(platform, f, baseline) > 0, `${event}/${platform}: ${f}`);
      }
    }
  }
});

test("the committed baseline is consistent with its method and every sample traces to a named run/job/SHA", () => {
  const b = loadBaseline();
  const sources = new Map(b.sources.map((s: { jobId: number; runId: number; sha: string }) => [s.jobId, s]));
  assert.ok(sources.size >= 10, "the baseline must rest on several scheduled runs");
  for (const s of b.sources) assert.match(s.sha, /^[0-9a-f]{40}$/);
  for (const [profile, flows] of Object.entries(b.flows as Record<string, Record<string, { planSeconds: number; maxObservedSeconds: number; basis: string; samples: { runId: number; jobId: number; seconds: number; status: string }[] }>>)) {
    for (const [flow, rec] of Object.entries(flows)) {
      assert.ok(rec.samples.length > 0, `${profile}/${flow}: no samples`);
      for (const s of rec.samples) {
        const src = sources.get(s.jobId) as { runId: number } | undefined;
        assert.ok(src && src.runId === s.runId, `${profile}/${flow}: sample from unlisted job ${s.jobId}`);
      }
      const worst = Math.max(...rec.samples.map((s) => s.seconds));
      const passed = rec.samples.some((s) => s.status === "passed");
      const expected = Math.ceil(((passed ? worst : worst * FAILURE_ONLY_FACTOR) * (1 + MEASUREMENT_MARGIN)) / 5) * 5;
      assert.equal(rec.maxObservedSeconds, worst, `${profile}/${flow}`);
      assert.equal(rec.planSeconds, expected, `${profile}/${flow}: planSeconds was edited by hand`);
    }
  }
  assert.ok(b.derivations.iosFromAndroidRatioP90 >= 1, "the iOS simulator is not faster than the Android emulator");
});

// ── Folding new logs into an existing baseline (--base) ──────────────────────
// Job logs expire, so the baseline must be extendable from itself. Before
// this the tool could only rebuild from every log at once; nobody could, and
// the iOS numbers stayed where run 35815707186 left them.

test("jobsOfBaseline: the committed baseline rebuilds to itself from its own samples", () => {
  const b = loadBaseline();
  assert.deepEqual(buildBaseline(jobsOfBaseline(b)), b);
});

test("extendBaseline: a new job adds its samples, raises the worst case and keeps every earlier job", () => {
  const first = buildBaseline([
    { runId: 1, jobId: 10, sha: "a".repeat(40), parsed: parseJobLog(journalLog) },
    { runId: 1, jobId: 11, sha: "a".repeat(40), parsed: parseJobLog(markerLog) },
  ]);
  const slower = [
    "2026-11-12T20:00:00.0000000Z Current runner version: '2.338.2'",
    "2026-11-12T20:05:00.0000000Z ── flow 1/2: a.yaml (attempt 1) ──",
    "2026-11-12T20:08:20.0000000Z [Passed] a (3m 20s)",
    "2026-11-12T20:08:30.0000000Z ── flow 2/2: n.yaml (attempt 1) ──",
    "2026-11-12T20:10:10.0000000Z [Passed] n (1m 40s)",
    "2026-11-12T20:10:12.0000000Z lane-result: lane=ios-shard1 ok=true",
    "2026-11-12T20:20:12.0000000Z Cleaning up orphan processes",
  ].join("\n");
  const next = extendBaseline(first, [{ runId: 2, jobId: 20, sha: "b".repeat(40), parsed: parseJobLog(slower) }]);

  assert.deepEqual(next.sources.map((s: { jobId: number }) => s.jobId), [10, 11, 20]);
  // a: 87.2 s in run 1, 200 s in run 2. The plan follows the worst sample.
  assert.deepEqual(next.flows.ios.a.samples.map((s: { runId: number; seconds: number }) => [s.runId, s.seconds]), [[1, 87.2], [2, 200]]);
  assert.equal(next.flows.ios.a.maxObservedSeconds, 200);
  assert.equal(next.flows.ios.a.planSeconds, 220);
  assert.equal(next.flows.ios.n.planSeconds, 110);
  // The other lane's samples and overhead are untouched.
  assert.deepEqual(next.flows["android-device:small-phone-api30"], first.flows["android-device:small-phone-api30"]);
  assert.deepEqual(next.overhead["android-device:small-phone-api30"], first.overhead["android-device:small-phone-api30"]);
  assert.equal(next.overhead.ios.samples.length, first.overhead.ios.samples.length + 1);
});

test("extendBaseline: folding a job in twice counts it once", () => {
  const job = { runId: 1, jobId: 10, sha: "a".repeat(40), parsed: parseJobLog(journalLog) };
  const once = buildBaseline([job]);
  assert.deepEqual(extendBaseline(once, [job]), once);
});

test("the iOS lesson walk's cap rests on its current measurement, with room over it", () => {
  // Exact-release run 43282471920: the walk reached the completion screen
  // after 1149 s of commands and was killed by the 1200 s cap that the stale
  // 641 s sample produced. Run 43114038194 measured 1154.7 s for a pass.
  const lesson = loadBaseline().flows.ios["learner-lesson-complete"];
  assert.ok(lesson.maxObservedSeconds >= 1154.7, "the baseline must hold the current walk, not the pre-studio one");
  const cap = flowTimeoutSeconds("ios", "learner-lesson-complete", (f: string) => planSeconds("ios", f));
  assert.ok(cap >= lesson.maxObservedSeconds * 1.25, `cap ${cap} s leaves under 25% over the worst measured walk`);
});

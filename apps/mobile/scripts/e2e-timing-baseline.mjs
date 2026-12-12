#!/usr/bin/env node
/**
 * MEASURED per-flow timing baseline for Mobile E2E shard planning (P06).
 *
 * WHY: the planner used ONE platform-agnostic estimate table (Android
 * journals of nightly 34434510318) and a flow-COUNT heuristic
 * (`names.length * 150`) capped at two iOS shards. The iOS simulator runs
 * the same flows ~1.5–3x slower than the Android emulator, so every
 * scheduled iOS run exhausted its budget with mandatory flows unexecuted:
 *   35815707186  ios shard1 14/20 run (budget stop at 2959 s), shard2 9/12
 *   35684413862  ios shard1 15/20, shard2  8/12
 *   35304423184  ios shard1 18/20, shard2 11/13
 *   35179413228  ios shard1 18/20, shard2 10/13
 * — and the flows cut were always the same tail (login-*, parent-learner-
 * switch, push-deeplink-open, rbac, teacher-/therapist-journey).
 *
 * This module turns ACTUAL job logs into the baseline the planner consumes:
 * the runner's own journal (`{"kind":"flow-final",…,"durationMs":…}` —
 * wall clock including Maestro start-up, exactly what the run budget counts)
 * or, for lanes that never printed their journal, the runner's per-flow
 * start markers (`── flow i/N: x.yaml (attempt k) ──`). Flows with infra
 * retries are omitted because retry recovery is budgeted separately. Job
 * start/end and first/last flow timestamps give setup and teardown overhead;
 * marker durations end at each flow's own verdict, not the next marker.
 *
 * The committed JSON (e2e-timing-baseline.json) records every sample with
 * its run/job/lane so any number in a plan can be traced back to a log.
 *
 * CLI (regenerate after a scheduled run; logs via the Actions API):
 *   node scripts/e2e-timing-baseline.mjs \
 *     --log <runId>:<jobId>:<sha>:<path/to/job-log.txt> [--log …] \
 *     [--base scripts/e2e-timing-baseline.json] \
 *     [--out scripts/e2e-timing-baseline.json]
 *
 * --base folds the new logs INTO an existing baseline instead of replacing
 * it. Job logs expire, so a baseline can only be regenerated from scratch
 * while every log it rests on still exists; without --base the next refresh
 * silently drops every older run. The committed baseline went stale that
 * way: its iOS primary-lane samples stopped at run 35815707186, the lesson
 * walk they measured at 641 s had grown to 1155 s, and exact-release run
 * 43282471920 lost learner-lesson-complete to a 1200 s cap that the stale
 * number produced (the flow was on its completion screen when it was killed).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const BASELINE_PATH = join(ROOT, "scripts", "e2e-timing-baseline.json");

/** Planning margin over the worst observed sample (runner/staging variance). */
export const MEASUREMENT_MARGIN = 0.1;
/**
 * A flow observed ONLY failing may have stopped early (caregiver-journey died
 * at its third step; the onboarding flows before their school step), so a
 * failure-only maximum under-states a passing run. Scale it up, explicitly.
 */
export const FAILURE_ONLY_FACTOR = 1.5;

const TS_RE = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z) (.*)$/;
const MARKER_RE = /── flow (\d+)\/(\d+): (\S+?)(?:\.yaml)? \(attempt (\d+)\) ──/;
const RESULT_RE = /\[(Passed|Failed)\] (\S+) \(/;
const SINGLE_FLOW_RESULT_RE = /\b1\/1 Flow (Passed|Failed)\b/;
const SUITE_RE = /--suite-name "?([a-z0-9$.{}_-]+)"?/i;
const LANE_RESULT_RE = /lane-result: lane=([a-z0-9._-]+)/i;

const toMs = (iso) => Date.parse(iso);

/**
 * Parse ONE GitHub Actions job log. Pure.
 * Returns { lane, jobStartedAt, jobEndedAt, firstFlowStartedAt,
 * lastFlowEndedAt, flows: [{ flow, status, seconds, source }] }.
 */
export function parseJobLog(text) {
  const lines = String(text).split(/\r?\n/);
  let jobStartedAt = null;
  let jobEndedAt = null;
  let lane = null;
  const finals = new Map(); // flow → record (journal source wins)
  const markers = []; // { at, flow, attempt }
  const retriedFlows = new Set();
  const verdicts = new Map(); // flow → { at, status }
  let currentMarker = null;
  let laneFromResult = null;

  for (const raw of lines) {
    const m = TS_RE.exec(raw.replace(/^\uFEFF/, ""));
    if (!m) continue;
    const [, at, body] = m;
    if (!jobStartedAt) jobStartedAt = at;
    jobEndedAt = at;

    const j = body.indexOf('{"kind":');
    if (j >= 0) {
      try {
        const e = JSON.parse(body.slice(j));
        if (e.kind === "run-start" && e.suiteName) lane = e.suiteName;
        if (e.kind === "flow-final") {
          const flow = e.flow.replace(/\.yaml$/, "");
          if (Number(e.attempts ?? 1) > 1) retriedFlows.add(flow);
          if (!finals.has(flow) && e.status !== "not-executed") {
            finals.set(flow, {
              flow,
              status: e.status,
              seconds: Math.round(((e.durationMs ?? 0) / 1000) * 10) / 10,
              startedAt: e.startedAt ?? null,
              finishedAt: e.finishedAt ?? null,
              source: "journal",
            });
          }
        }
      } catch {
        /* a wrapped/corrupt journal line — the marker source covers it */
      }
      continue;
    }
    const mk = MARKER_RE.exec(body);
    if (mk) {
      const flow = mk[3].replace(/\.yaml$/, "");
      const attempt = Number(mk[4]);
      if (attempt > 1) retriedFlows.add(flow);
      currentMarker = { at, flow, attempt };
      markers.push(currentMarker);
      continue;
    }
    const rs = RESULT_RE.exec(body);
    if (rs) {
      const flow = rs[2].replace(/\.yaml$/, "");
      verdicts.set(flow, { at, status: rs[1] === "Passed" ? "passed" : "failed" });
      continue;
    }
    const singleFlowResult = SINGLE_FLOW_RESULT_RE.exec(body);
    if (singleFlowResult && currentMarker && !verdicts.has(currentMarker.flow)) {
      verdicts.set(currentMarker.flow, {
        at,
        status: singleFlowResult[1] === "Passed" ? "passed" : "failed",
      });
    }
    const lr = LANE_RESULT_RE.exec(body);
    if (lr) laneFromResult = lr[1];
    if (!lane) {
      const sm = SUITE_RE.exec(body);
      if (sm && !sm[1].includes("$")) lane = sm[1];
    }
  }

  // Use each flow's own verdict; a gate wait before the next marker is not flow time.
  const byFlow = new Map();
  for (let i = 0; i < markers.length; i++) {
    const cur = markers[i];
    if (cur.attempt > 1 || retriedFlows.has(cur.flow)) continue;
    const next = markers.slice(i + 1).find((x) => x.flow !== cur.flow || x.attempt === 1);
    const verdict = verdicts.get(cur.flow);
    if (
      !verdict ||
      toMs(verdict.at) <= toMs(cur.at) ||
      (next && toMs(verdict.at) >= toMs(next.at))
    ) {
      continue;
    }
    byFlow.set(cur.flow, {
      flow: cur.flow,
      status: verdict.status,
      seconds: Math.round((toMs(verdict.at) - toMs(cur.at)) / 100) / 10,
      startedAt: cur.at,
      finishedAt: verdict.at,
      source: "markers",
    });
  }

  const flows = [...new Set([...byFlow.keys(), ...finals.keys()])]
    .map((f) => finals.get(f) ?? byFlow.get(f))
    .filter((r) => r && r.seconds > 0 && r.status !== "unknown" && !retriedFlows.has(r.flow));
  const starts = flows.map((f) => f.startedAt).filter(Boolean).sort();
  // Teardown starts where the LAST flow ended, sampled or not. A retried flow
  // is left out of the duration samples, but its device time is still flow
  // time: run 48925160766 android shard 4 ended on two retried flows, and
  // reading the end from the sampled flows only put 14 minutes of flow time
  // into the lane's teardown (846 s against a real 17 s).
  const ends = [
    ...[...finals.values()].map((f) => f.finishedAt),
    ...[...verdicts.values()].map((v) => v.at),
  ].filter((at) => at && Number.isFinite(toMs(at)));
  const lastFlowEndedAt = ends.reduce((latest, at) => (latest === null || toMs(at) > toMs(latest) ? at : latest), null);
  return {
    lane: lane ?? laneFromResult,
    jobStartedAt,
    jobEndedAt,
    firstFlowStartedAt: markers[0]?.at ?? starts[0] ?? null,
    lastFlowEndedAt,
    flows,
  };
}

/** `android-shard2` → `android`; `ios-device-ipad` → `ios-device:ipad`; `android-device-tablet-api36` → `android-device:tablet-api36`. */
export function profileOfLane(lane) {
  const s = String(lane ?? "");
  let m = /^(android|ios)-shard\d+$/.exec(s);
  if (m) return m[1];
  m = /^(android|ios)-device-(.+)$/.exec(s);
  if (m) return `${m[1]}-device:${m[2]}`;
  return null;
}

// Rounded to the millisecond first: 200 × 1.1 is 220.00000000000003 in
// binary floating point, which must plan as 220, not 225.
const roundUp = (n, step = 5) => Math.ceil(Math.round(n * 1000) / 1000 / step) * step;

/**
 * Fold parsed job logs into the committed baseline. Pure and deterministic
 * (samples sorted by run, job, flow). `jobs` = [{ runId, jobId, sha, parsed }].
 */
export function buildBaseline(jobs) {
  const samples = {}; // profile → flow → [sample]
  const overheadSamples = {}; // profile → [{ setupSeconds, teardownSeconds, runId, jobId }]
  const sources = [];
  for (const { runId, jobId, sha, parsed } of [...jobs].sort((a, b) => String(a.jobId).localeCompare(String(b.jobId)))) {
    const profile = profileOfLane(parsed.lane);
    if (!profile) continue;
    sources.push({ runId: Number(runId), jobId: Number(jobId), sha, lane: parsed.lane, profile, flows: parsed.flows.length });
    for (const f of parsed.flows) {
      ((samples[profile] ??= {})[f.flow] ??= []).push({
        runId: Number(runId),
        jobId: Number(jobId),
        seconds: f.seconds,
        status: f.status,
        source: f.source,
      });
    }
    if (parsed.jobStartedAt && parsed.firstFlowStartedAt && parsed.lastFlowEndedAt && parsed.jobEndedAt) {
      (overheadSamples[profile] ??= []).push({
        runId: Number(runId),
        jobId: Number(jobId),
        setupSeconds: Math.round((toMs(parsed.firstFlowStartedAt) - toMs(parsed.jobStartedAt)) / 1000),
        teardownSeconds: Math.round((toMs(parsed.jobEndedAt) - toMs(parsed.lastFlowEndedAt)) / 1000),
      });
    }
  }

  const planFor = (list) => {
    const passing = list.filter((s) => s.status === "passed");
    const worst = Math.max(...list.map((s) => s.seconds));
    const base = passing.length > 0 ? worst : worst * FAILURE_ONLY_FACTOR;
    return {
      planSeconds: roundUp(base * (1 + MEASUREMENT_MARGIN)),
      maxObservedSeconds: worst,
      basis: passing.length > 0 ? "measured" : "measured-failure-only",
    };
  };

  const flows = {};
  for (const [profile, byFlow] of Object.entries(samples)) {
    flows[profile] = {};
    for (const flow of Object.keys(byFlow).sort()) {
      const list = byFlow[flow].sort((a, b) => a.runId - b.runId || a.jobId - b.jobId);
      flows[profile][flow] = { ...planFor(list), samples: list };
    }
  }

  // Flows measured on the Android primary lane but never EXECUTED on the iOS
  // primary lane (they were always the budget-cut tail) are DERIVED from the
  // measured iOS/Android ratio of the flows both lanes did execute — the
  // 90th percentile, so the estimate errs long. Recorded as derived, with the
  // arithmetic, never passed off as a measurement.
  const derivations = {};
  if (flows.android && flows.ios) {
    const ratios = Object.keys(flows.ios)
      .filter((f) => flows.android[f])
      .map((f) => flows.ios[f].maxObservedSeconds / flows.android[f].maxObservedSeconds)
      .sort((a, b) => a - b);
    if (ratios.length > 0) {
      const p90 = ratios[Math.min(ratios.length - 1, Math.floor(0.9 * (ratios.length - 1) + 0.5))];
      derivations.iosFromAndroidRatioP90 = Math.round(p90 * 100) / 100;
      derivations.ratioSampleCount = ratios.length;
    }
  }

  const overhead = {};
  for (const [profile, list] of Object.entries(overheadSamples)) {
    overhead[profile] = {
      setupSeconds: roundUp(Math.max(...list.map((s) => s.setupSeconds)), 10),
      teardownSeconds: roundUp(Math.max(...list.map((s) => s.teardownSeconds)), 10),
      samples: list.sort((a, b) => a.runId - b.runId || a.jobId - b.jobId),
    };
  }

  return {
    schemaVersion: 1,
    method: {
      duration:
        "wall clock per flow from the runner journal (flow-final durationMs: Maestro start-up included — what the run budget counts); " +
        "flows with infra retries are omitted because retry recovery is budgeted separately; " +
        "lanes that never printed their journal use marker-to-verdict spans and omit flows with no verdict before the next marker",
      planSeconds: `ceil5(worst observed sample x (1 + ${MEASUREMENT_MARGIN})); failure-only flows x ${FAILURE_ONLY_FACTOR} first (a failed run may have stopped early)`,
      derived: "iOS flows never executed on the iOS primary lane: Android worst sample x the p90 iOS/Android ratio of the flows both lanes executed",
      overhead: "setup = job start → first flow start; teardown = last flow end → job end; worst sample, ceil10",
    },
    sources,
    derivations,
    overhead,
    flows,
  };
}

/**
 * The jobs a baseline was folded from, rebuilt from the baseline itself, so
 * that new job logs can be folded in after the old logs have expired.
 *
 * Every per-job fact buildBaseline reads is in the committed file: a source
 * names the job and its lane, each sample carries its run and job, and the
 * overhead samples carry setup and teardown seconds. buildBaseline reads
 * overhead as differences between four instants, so the instants are rebuilt
 * from those two numbers. Round trip: buildBaseline(jobsOfBaseline(b)) is b
 * (a unit test holds the committed file to that).
 */
export function jobsOfBaseline(baseline) {
  const at = (seconds) => new Date(seconds * 1000).toISOString();
  return (baseline.sources ?? []).map((src) => {
    const flows = [];
    for (const [flow, rec] of Object.entries(baseline.flows?.[src.profile] ?? {})) {
      for (const s of rec.samples) {
        if (s.runId === src.runId && s.jobId === src.jobId) {
          flows.push({ flow, seconds: s.seconds, status: s.status, source: s.source });
        }
      }
    }
    const o = (baseline.overhead?.[src.profile]?.samples ?? []).find(
      (x) => x.runId === src.runId && x.jobId === src.jobId,
    );
    return {
      runId: src.runId,
      jobId: src.jobId,
      sha: src.sha,
      parsed: {
        lane: src.lane,
        flows,
        jobStartedAt: o ? at(0) : null,
        firstFlowStartedAt: o ? at(o.setupSeconds) : null,
        lastFlowEndedAt: o ? at(o.setupSeconds) : null,
        jobEndedAt: o ? at(o.setupSeconds + o.teardownSeconds) : null,
      },
    };
  });
}

/**
 * Fold `jobs` into `baseline`. A job already in the baseline is replaced by
 * its new parse, never counted twice.
 */
export function extendBaseline(baseline, jobs) {
  const added = new Set(jobs.map((j) => Number(j.jobId)));
  return buildBaseline([...jobsOfBaseline(baseline).filter((j) => !added.has(Number(j.jobId))), ...jobs]);
}

let cached = null;
/** The committed baseline (read once per process). */
export function loadBaseline(path = BASELINE_PATH) {
  if (path === BASELINE_PATH && cached) return cached;
  const b = JSON.parse(readFileSync(path, "utf8"));
  if (b.schemaVersion !== 1) throw new Error(`timing baseline ${path}: unsupported schemaVersion ${b.schemaVersion}`);
  if (path === BASELINE_PATH) cached = b;
  return b;
}

/**
 * A NEW flow may be scheduled before its first measurement ONLY as a
 * declared composition of MEASURED flows whose work it contains (P04). Its
 * planning bound is the sum of their measured planning numbers — an upper
 * bound made of logs, never a guess — and every plan labels it
 * "composed-from-measured". The first baseline regeneration that sees the
 * flow's own samples replaces the bound (a measured entry always wins), and
 * a component missing on the platform still throws (fail-closed).
 */
export const COMPOSED_FLOW_BOUNDS = {
  "homework-typed-entry-guided": {
    of: ["login-learner", "deeplink-homework-assignment-scheme", "offline-resume"],
    why:
      "the measured learner PIN sign-in and the measured open of the homework.ready session by link, " +
      "plus an offline-resume-sized allowance for opening the chat and two helper round trips",
  },
  "homework-photo-unavailable-typed-entry": {
    of: ["login-learner", "deeplink-homework-assignment-scheme"],
    why:
      "the measured learner PIN sign-in, plus a link-open-sized allowance for opening the intake by link, " +
      "typing one problem and the detection round trip",
  },
  "learner-quiz-take-submit": {
    of: ["login-learner", "deeplink-learner-quiz-cold", "deeplink-learner-quiz-warm"],
    why:
      "the measured learner PIN sign-in and warm quiz open, plus a cold-link-sized allowance for the " +
      "kill, relaunch to the stored session and second open; the taps and one submit add seconds",
  },
  "learner-special-needs-feelings": {
    of: ["login-learner", "offline-resume"],
    why: "the measured learner PIN sign-in plus a learner-shell walk bounds the menu, Supports tabs and one check-in",
  },
  "persona-s8-reserve": {
    of: ["login-learner", "offline-resume", "offline-resume", "offline-resume"],
    why: "learner sign-in plus three opens after airplane mode and a cold app resume",
  },
  "persona-s13-high-support": {
    of: ["login-learner", "learner-lesson-lock"],
    why: "learner sign-in followed by the authored Studio task and single-switch response",
  },
  "entry-check-rhythm": {
    of: ["login-learner", "offline-resume"],
    why: "the measured learner PIN sign-in plus a learner-shell walk bounds the entry-check open/tap/submit path; the bound adds the timing-task interaction",
  },
  "learner-lesson-complete-recovery": {
    of: ["learner-lesson-complete", "offline-resume"],
    why:
      "the same sign-in, tutor discovery and lesson walk as learner-lesson-complete (stopping before its last claim), " +
      "plus one airplane-mode loss / kill / relaunch / reconnect cycle of the kind offline-resume measures",
  },
  "deeplink-wrong-role-recovery-scheme": {
    of: ["deeplink-wrong-role-recovery"],
    why: "the same learner sign-in, link and recovery assertions as its universal-link twin; only the link transport differs",
  },
  "deeplink-parent-edit-form-scheme": {
    of: ["deeplink-parent-edit-form"],
    why: "the same parent sign-in, link and form assertions as its universal-link twin; only the link transport differs",
  },
  "deeplink-resource-slug-scheme": {
    of: ["deeplink-resource-slug"],
    why: "the same parent sign-in, link and article walk as its universal-link twin; only the link transport differs",
  },
  "collaboration-invitation-acceptance": {
    of: ["push-deeplink-open", "login-parent"],
    why: "the same invitation deep-link boot and adult credential entry as the measured push and parent-login flows, plus the acceptance and consumed-replay assertions",
  },
  "care-team-invitation-access": {
    of: ["android-back-navigation", "caregiver-restricted-section"],
    why: "the same parent navigation and caregiver permission-boundary work as the measured flows, plus real invite/revoke controls",
  },
  "iep-lifecycle": {
    of: ["teacher-journey", "login-parent"],
    why: "the measured teacher shell and parent sign-in cover role setup; the bound adds the server-backed IEP draft lifecycle",
  },
  "baseline-handoff": {
    of: ["login-parent", "login-learner", "offline-resume"],
    why: "the measured parent/learner handoff and offline resume cover the relaunch behavior; the bound adds baseline item interaction",
  },
  "messages-notification-destinations": {
    of: ["parent-learner-switch", "deeplink-back-restores-context"],
    why: "the measured parent context switch and destination/back restoration cover notification navigation and read convergence",
  },
  "parent-curriculum-sources-plans": {
    of: ["deeplink-parent-curriculum-tab", "deeplink-parent-edit-form-scheme"],
    why:
      "the same parent sign-in and curriculum-tab deep link as deeplink-parent-curriculum-tab, plus a " +
      "deeplink-parent-edit-form-scheme-sized allowance (a second sign-in, link, scroll and form) for the " +
      "effective-sources scroll and the weekly-plan panel, composer and cancel",
  },
  "session-review": {
    of: ["deeplink-back-restores-context"],
    why: "the measured parent destination/back restoration bounds opening a completed review and a not-found review",
  },
  "classroom-sync": {
    of: ["teacher-journey"],
    why: "the measured teacher role journey bounds the teacher weekly freshness card and web handoff",
  },
  // Runs 48925160766 and 48926746078, Android shard 1: the teacher-journey +
  // login-teacher bound (255 s) planned these flows at about 60% of what they
  // take. Their measured sibling below took 430 s and 387 s, and this flow's
  // own passing attempts took 435 s and 403 s (left out of the samples because
  // each followed an infrastructure retry). The shard's budget ran out before
  // its third flow in both runs.
  "teacher-curriculum-dirty-publish-blocked": {
    of: ["teacher-curriculum-revision-publish"],
    why: "the same teacher sign-in, curriculum tab and seeded-version open as the measured teacher-curriculum-revision-publish; editing one objective and asserting the publish gate replaces its save, check and publish round trips",
  },
  "teacher-curriculum-revision-publish": {
    of: ["teacher-journey", "login-teacher"],
    why: "the measured teacher sign-in and shell navigation of teacher-journey, plus a login-teacher-sized allowance for the save, check and publish round trips on the seeded version",
  },
  "teacher-curriculum-web-handoff": {
    of: ["teacher-curriculum-revision-publish"],
    why: "the same teacher sign-in, curriculum tab and seeded-version open as the measured teacher-curriculum-revision-publish; the source view and the web handoff open/return replace its save, check and publish round trips",
  },
};

/**
 * Planning seconds for `flow` on `platform` ("android" | "ios"). FAIL-CLOSED:
 * a flow with no measurement — and, on iOS, no Android measurement to derive
 * from, and no composition of measured flows — throws, so a new flow must
 * get a baseline before it is scheduled.
 */
export function planSeconds(platform, flow, baseline = loadBaseline()) {
  const name = String(flow).replace(/\.yaml$/, "");
  const own = baseline.flows?.[platform]?.[name];
  if (own) return own.planSeconds;
  const composed = COMPOSED_FLOW_BOUNDS[name];
  if (composed) return composed.of.reduce((sum, part) => sum + planSeconds(platform, part, baseline), 0);
  if (platform === "ios") {
    const android = baseline.flows?.android?.[name];
    const ratio = baseline.derivations?.iosFromAndroidRatioP90;
    if (android && ratio) return roundUp(android.maxObservedSeconds * ratio * (1 + MEASUREMENT_MARGIN));
  }
  throw new Error(
    `no timing baseline for ${name} on ${platform} — measure it (scripts/e2e-timing-baseline.mjs --log …) ` +
      "before scheduling it; a guessed duration is how shards silently over-pack",
  );
}

/** How a flow's planning number was obtained (for the plan summary / evidence). */
export function planBasis(platform, flow, baseline = loadBaseline()) {
  const name = String(flow).replace(/\.yaml$/, "");
  const own = baseline.flows?.[platform]?.[name];
  if (own) return own.basis;
  if (COMPOSED_FLOW_BOUNDS[name]) return "composed-from-measured";
  if (platform === "ios" && baseline.flows?.android?.[name]) return "derived-from-android";
  return "missing";
}

/** Measured job overhead for a profile (android | ios | <platform>-device:<label>). */
export function overheadFor(profile, baseline = loadBaseline()) {
  const o = baseline.overhead?.[profile];
  if (!o) throw new Error(`no measured setup/teardown overhead for ${profile} in the timing baseline`);
  return { setupSeconds: o.setupSeconds, teardownSeconds: o.teardownSeconds };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const logs = [];
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === "--log") {
      const spec = process.argv[++i] ?? "";
      const [runId, jobId, sha, ...rest] = spec.split(":");
      const path = rest.join(":");
      if (!runId || !jobId || !sha || !path) {
        console.error(`--log expects <runId>:<jobId>:<sha>:<path>, got "${spec}"`);
        process.exit(2);
      }
      logs.push({ runId, jobId, sha, parsed: parseJobLog(readFileSync(path, "utf8")) });
    }
  }
  if (logs.length === 0) {
    console.error("usage: e2e-timing-baseline.mjs --log <runId>:<jobId>:<sha>:<path> [--log …] [--base <json>] [--out <json>]");
    process.exit(2);
  }
  // A log that names no lane, or no flow, would be folded in as nothing and
  // the refresh would look done. Refuse it.
  for (const l of logs) {
    if (!profileOfLane(l.parsed.lane) || l.parsed.flows.length === 0) {
      console.error(`job ${l.jobId}: no lane or no measured flow in its log (lane=${l.parsed.lane ?? "none"}, flows=${l.parsed.flows.length})`);
      process.exit(2);
    }
  }
  const outIdx = process.argv.indexOf("--out");
  const out = outIdx >= 0 ? process.argv[outIdx + 1] : BASELINE_PATH;
  const baseIdx = process.argv.indexOf("--base");
  const base = baseIdx >= 0 ? JSON.parse(readFileSync(process.argv[baseIdx + 1], "utf8")) : null;
  if (base && base.schemaVersion !== 1) {
    console.error(`--base: unsupported schemaVersion ${base.schemaVersion}`);
    process.exit(2);
  }
  writeFileSync(out, `${JSON.stringify(base ? extendBaseline(base, logs) : buildBaseline(logs), null, 2)}\n`);
  console.log(`timing baseline: ${logs.length} job log(s)${base ? ` folded into ${base.sources.length} earlier job(s)` : ""} → ${out}`);
}

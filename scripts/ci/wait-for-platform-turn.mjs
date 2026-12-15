#!/usr/bin/env node
/**
 * A lane group's turn (mobile-e2e.yml, jobs `ios-turn` and `device-turn`).
 *
 * Lanes that sign in as the SAME fixture family must not overlap: they would
 * mutate the same learner, billing state and account language. So on one
 * shared family the iOS shards start only after every Android shard, and the
 * device lanes only after every shard of both platforms. Lanes that have a
 * family of their own (scripts/ci/fixture-family.mjs) share nothing with the
 * others and have nothing to wait for. A family that every lane group of the
 * run is on (`wholeRun`, the `pr` family of a pull-request run) is the one
 * shared family of that run: its lanes take turns exactly as on `shared`.
 *
 * `needs:` is static in GitHub Actions, so a job cannot depend on the shard
 * jobs in one mode and not in the other. The lane jobs depend on a gate
 * instead, and the gate does the waiting: it returns at once when every lane
 * behind it is on a separate family, and otherwise polls this run attempt's
 * jobs until the phases it waits for are over. It runs on a Linux runner; no
 * macOS job is started, or billed, while it waits.
 *
 * It fails closed. An API it cannot read, a shard that never appears, or the
 * time limit all end in a non-zero exit: the lanes behind the gate are then
 * skipped and the verdict is red, never an overlap.
 *
 * A platform's shard phase is over when one of these holds:
 *   - the platform is not part of this run;
 *   - its build finished without success, so its shards are skipped
 *     (the shard job needs the build);
 *   - for iOS, the `ios-turn` gate finished without success, so the iOS
 *     shards are skipped (they require its success);
 *   - every shard the plan scheduled exists in THIS attempt and has
 *     completed, with any conclusion (a lane runs and reports when an
 *     earlier phase fails; only the ordering protects the fixtures).
 *
 * Env:
 *   LANE_FAMILIES  the family of each lane group behind the gate, space
 *                  separated: `shared`, `none` (that group is not in the
 *                  run) or a family name. The gate waits when any is shared
 *                  or a whole-run family (FAMILIES[name].wholeRun).
 *   WAIT_FOR       the phases to wait for: `android` or `android ios`.
 *   RUN_ANDROID, RUN_IOS            true | false
 *   ANDROID_SHARDS, IOS_SHARDS      the plan's JSON matrices
 *   GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_API_URL
 */
import { fileURLToPath } from "node:url";
import path from "node:path";

import { FAMILIES } from "./fixture-family.mjs";

export const PHASES = {
  android: { build: "android-build", shard: (id) => `android-e2e (shard ${id})`, gate: null },
  ios: { build: "ios-build", shard: (id) => `ios-e2e (shard ${id})`, gate: "ios-turn" },
};

/** Shard ids of a plan matrix; throws on anything that is not a non-empty list of ids. */
export function expectedShardIds(json, name = "the shard matrix") {
  let parsed;
  try {
    parsed = JSON.parse(json ?? "");
  } catch {
    throw new Error(`${name} is not JSON`);
  }
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error(`${name} is not a non-empty list`);
  const ids = parsed.map((shard) => shard?.id);
  if (!ids.every((id) => Number.isInteger(id) && id > 0)) throw new Error(`${name} holds a shard without a positive integer id`);
  if (new Set(ids).size !== ids.length) throw new Error(`${name} repeats a shard id`);
  return ids;
}

/**
 * Decide one platform's phase from one listing of the attempt's jobs.
 * @param {"android" | "ios"} platform
 * @param {{name: string, status: string, conclusion: string | null}[]} jobs
 * @returns {{over: boolean, reason: string}}
 */
export function shardPhase(platform, jobs, shardIds) {
  const phase = PHASES[platform];
  const byName = new Map();
  for (const job of jobs) {
    if (byName.has(job.name)) return { over: false, reason: `two jobs are named "${job.name}" in this attempt` };
    byName.set(job.name, job);
  }
  for (const upstream of [phase.build, phase.gate].filter(Boolean)) {
    const job = byName.get(upstream);
    if (job && job.status === "completed" && job.conclusion !== "success") {
      return { over: true, reason: `${upstream} ended ${job.conclusion}: the ${platform} shards are skipped` };
    }
  }
  const pending = [];
  for (const id of shardIds) {
    const job = byName.get(phase.shard(id));
    if (!job) pending.push(`${phase.shard(id)} (not started)`);
    else if (job.status !== "completed") pending.push(`${job.name} (${job.status})`);
  }
  if (pending.length > 0) return { over: false, reason: `waiting for ${pending.join(", ")}` };
  return { over: true, reason: `all ${shardIds.length} ${platform} shard(s) have completed` };
}

/** Every job of one run attempt (paginated). */
export async function listAttemptJobs({ fetchImpl = fetch, apiUrl, repository, runId, attempt, token }) {
  const jobs = [];
  for (let page = 1; page <= 20; page += 1) {
    const url = `${apiUrl}/repos/${repository}/actions/runs/${runId}/attempts/${attempt}/jobs?per_page=100&page=${page}`;
    const response = await fetchImpl(url, {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" },
    });
    if (!response.ok) throw new Error(`listing the run's jobs answered ${response.status}`);
    const body = await response.json();
    if (!Array.isArray(body?.jobs)) throw new Error("listing the run's jobs answered without a jobs list");
    jobs.push(...body.jobs.map((job) => ({ name: String(job.name), status: String(job.status), conclusion: job.conclusion ?? null })));
    if (jobs.length >= Number(body.total_count ?? 0) || body.jobs.length === 0) return jobs;
  }
  throw new Error("the run lists more than 2000 jobs");
}


/**
 * Wait for the turn of the lanes behind a gate.
 * @returns {Promise<{waitedMs: number, reason: string}>}; rejects when the turn cannot be established.
 */
export async function waitForTurn({
  laneFamilies,
  waitFor,
  runAndroid,
  runIos,
  androidShardsJson,
  iosShardsJson,
  list,
  sleep = (ms) => new Promise((done) => setTimeout(done, ms)),
  now = () => Date.now(),
  log = () => {},
  pollMs = 30_000,
  maxWaitMs = 300 * 60_000,
  maxConsecutiveErrors = 10,
}) {
  const families = String(laneFamilies ?? "").split(/\s+/).filter(Boolean);
  if (families.length === 0) throw new Error("LANE_FAMILIES is empty");
  for (const family of families) {
    // Only a family that exists frees a lane from waiting: an unknown word
    // (a mode name, a typo) must never read as "has its own family".
    if (family !== "shared" && family !== "none" && !Object.hasOwn(FAMILIES, family)) {
      throw new Error(`LANE_FAMILIES holds "${family}", which is not shared, none or one of ${Object.keys(FAMILIES).join(", ")}`);
    }
  }
  const platforms = String(waitFor ?? "").split(/\s+/).filter(Boolean);
  if (platforms.length === 0 || !platforms.every((p) => p in PHASES) || new Set(platforms).size !== platforms.length) {
    throw new Error(`WAIT_FOR must name android and/or ios once each, got "${waitFor ?? ""}"`);
  }
  const selected = { android: runAndroid, ios: runIos };
  for (const platform of platforms) {
    if (selected[platform] !== "true" && selected[platform] !== "false") {
      throw new Error(`RUN_${platform.toUpperCase()} must be true or false, got "${selected[platform] ?? ""}"`);
    }
  }
  // A whole-run family is every lane group's family, so the lanes behind the
  // gate share it with the phases before them, exactly as on `shared`.
  if (!families.some((family) => family === "shared" || FAMILIES[family]?.wholeRun === true)) {
    return { waitedMs: 0, reason: "every lane behind this gate has a fixture family of its own: nothing to wait for" };
  }
  const matrices = { android: androidShardsJson, ios: iosShardsJson };
  const waiting = platforms
    .filter((platform) => selected[platform] === "true")
    .map((platform) => ({ platform, ids: expectedShardIds(matrices[platform], `${platform.toUpperCase()}_SHARDS`) }));
  if (waiting.length === 0) return { waitedMs: 0, reason: `${platforms.join(" and ")} ${platforms.length > 1 ? "are" : "is"} not part of this run` };

  const started = now();
  let errors = 0;
  let lastReason = "";
  for (;;) {
    let verdicts = null;
    try {
      const jobs = await list();
      verdicts = waiting.map(({ platform, ids }) => shardPhase(platform, jobs, ids));
      errors = 0;
    } catch (error) {
      errors += 1;
      log(`could not read the run's jobs (${errors}/${maxConsecutiveErrors}): ${error.message}`);
      if (errors >= maxConsecutiveErrors) throw new Error(`the run's jobs could not be read ${errors} times in a row: ${error.message}`);
    }
    if (verdicts) {
      const reason = verdicts.map((verdict) => verdict.reason).join("; ");
      if (verdicts.every((verdict) => verdict.over)) return { waitedMs: now() - started, reason };
      const open = verdicts.filter((verdict) => !verdict.over).map((verdict) => verdict.reason).join("; ");
      if (open !== lastReason) {
        lastReason = open;
        log(open);
      }
    }
    if (now() - started >= maxWaitMs) {
      throw new Error(`the earlier phase did not finish within ${Math.round(maxWaitMs / 60_000)} minutes (${lastReason || "no listing was readable"})`);
    }
    await sleep(pollMs);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = process.env;
  try {
    for (const name of ["GITHUB_TOKEN", "GITHUB_REPOSITORY", "GITHUB_RUN_ID", "GITHUB_RUN_ATTEMPT"]) {
      if (!env[name]) throw new Error(`${name} is not set`);
    }
    const maxWaitMinutes = Number(env.MAX_WAIT_MINUTES || 300);
    if (!Number.isFinite(maxWaitMinutes) || maxWaitMinutes <= 0) throw new Error("MAX_WAIT_MINUTES must be a positive number");
    const result = await waitForTurn({
      laneFamilies: env.LANE_FAMILIES,
      waitFor: env.WAIT_FOR,
      runAndroid: env.RUN_ANDROID,
      runIos: env.RUN_IOS,
      androidShardsJson: env.ANDROID_SHARDS,
      iosShardsJson: env.IOS_SHARDS,
      maxWaitMs: maxWaitMinutes * 60_000,
      log: (line) => console.log(`[turn] ${line}`),
      list: () =>
        listAttemptJobs({
          apiUrl: env.GITHUB_API_URL || "https://api.github.com",
          repository: env.GITHUB_REPOSITORY,
          runId: env.GITHUB_RUN_ID,
          attempt: env.GITHUB_RUN_ATTEMPT,
          token: env.GITHUB_TOKEN,
        }),
    });
    console.log(`[turn] ${result.reason} (waited ${Math.round(result.waitedMs / 1000)} s).`);
  } catch (error) {
    console.log(`::error title=Turn not established::${error.message}. The lanes behind this gate are skipped rather than started beside the lanes they share accounts with.`);
    process.exit(1);
  }
}

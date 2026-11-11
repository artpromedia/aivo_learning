#!/usr/bin/env node
/**
 * The iOS phase's turn (mobile-e2e.yml, job `ios-turn`).
 *
 * When both platforms sign in as the SAME fixture family, the iOS shards must
 * not start until every Android shard of the run has finished: they would
 * mutate the same learner, billing state and account language. When the iOS
 * lanes have a family of their own (scripts/ci/fixture-family.mjs) there is
 * nothing to wait for.
 *
 * `needs:` is static in GitHub Actions, so a job cannot depend on the Android
 * shards in one mode and not in the other. The iOS shards depend on this
 * gate instead, and the gate does the waiting: it returns at once for a
 * separate family, and otherwise polls this run attempt's jobs until the
 * Android phase is over. It runs on a Linux runner; the macOS shards are not
 * started, and not billed, while it waits.
 *
 * It fails closed. An API it cannot read, a shard that never appears, or the
 * time limit all end in a non-zero exit: the iOS shards are then skipped and
 * the verdict is red, never an overlap.
 *
 * "The Android phase is over" means one of:
 *   - Android is not part of this run;
 *   - the Android build finished without success, so its shards will be
 *     skipped (android-e2e needs android-build and has no always());
 *   - every shard the plan scheduled exists in THIS attempt and has
 *     completed, with any conclusion (iOS runs and reports when Android
 *     fails; only the ordering protects the fixtures).
 *
 * Env: IOS_FAMILY (ios | shared), RUN_ANDROID (true | false),
 * ANDROID_SHARDS (the plan's JSON matrix), GITHUB_TOKEN, GITHUB_REPOSITORY,
 * GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_API_URL.
 */
import { fileURLToPath } from "node:url";
import path from "node:path";

export const ANDROID_BUILD_JOB = "android-build";
export const androidShardJob = (id) => `android-e2e (shard ${id})`;

/** Shard ids of the plan's Android matrix; throws on anything that is not a non-empty list of ids. */
export function expectedShardIds(json) {
  let parsed;
  try {
    parsed = JSON.parse(json ?? "");
  } catch {
    throw new Error("ANDROID_SHARDS is not JSON");
  }
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("ANDROID_SHARDS is not a non-empty list");
  const ids = parsed.map((shard) => shard?.id);
  if (!ids.every((id) => Number.isInteger(id) && id > 0)) throw new Error("ANDROID_SHARDS holds a shard without a positive integer id");
  if (new Set(ids).size !== ids.length) throw new Error("ANDROID_SHARDS repeats a shard id");
  return ids;
}

/**
 * Decide from one listing of the attempt's jobs.
 * @param {{name: string, status: string, conclusion: string | null}[]} jobs
 * @returns {{over: boolean, reason: string}}
 */
export function androidPhase(jobs, shardIds) {
  const byName = new Map();
  for (const job of jobs) {
    if (byName.has(job.name)) return { over: false, reason: `two jobs are named "${job.name}" in this attempt` };
    byName.set(job.name, job);
  }
  const build = byName.get(ANDROID_BUILD_JOB);
  if (build && build.status === "completed" && build.conclusion !== "success") {
    return { over: true, reason: `${ANDROID_BUILD_JOB} ended ${build.conclusion}: the Android shards are skipped` };
  }
  const pending = [];
  for (const id of shardIds) {
    const job = byName.get(androidShardJob(id));
    if (!job) pending.push(`${androidShardJob(id)} (not started)`);
    else if (job.status !== "completed") pending.push(`${job.name} (${job.status})`);
  }
  if (pending.length > 0) return { over: false, reason: `waiting for ${pending.join(", ")}` };
  return { over: true, reason: `all ${shardIds.length} Android shard(s) have completed` };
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
 * Wait for the iOS phase's turn.
 * @returns {Promise<{waitedMs: number, reason: string}>}; rejects when the turn cannot be established.
 */
export async function waitForTurn({
  family,
  runAndroid,
  shardsJson,
  list,
  sleep = (ms) => new Promise((done) => setTimeout(done, ms)),
  now = () => Date.now(),
  log = () => {},
  pollMs = 30_000,
  maxWaitMs = 300 * 60_000,
  maxConsecutiveErrors = 10,
}) {
  if (family !== "ios" && family !== "shared") throw new Error(`IOS_FAMILY must be ios or shared, got "${family ?? ""}"`);
  if (runAndroid !== "true" && runAndroid !== "false") throw new Error(`RUN_ANDROID must be true or false, got "${runAndroid ?? ""}"`);
  if (family === "ios") return { waitedMs: 0, reason: "the iOS lanes have a fixture family of their own: nothing to wait for" };
  if (runAndroid === "false") return { waitedMs: 0, reason: "Android is not part of this run" };
  const shardIds = expectedShardIds(shardsJson);

  const started = now();
  let errors = 0;
  let lastReason = "";
  for (;;) {
    let verdict = null;
    try {
      verdict = androidPhase(await list(), shardIds);
      errors = 0;
    } catch (error) {
      errors += 1;
      log(`could not read the run's jobs (${errors}/${maxConsecutiveErrors}): ${error.message}`);
      if (errors >= maxConsecutiveErrors) throw new Error(`the run's jobs could not be read ${errors} times in a row: ${error.message}`);
    }
    if (verdict?.over) return { waitedMs: now() - started, reason: verdict.reason };
    if (verdict && verdict.reason !== lastReason) {
      lastReason = verdict.reason;
      log(verdict.reason);
    }
    if (now() - started >= maxWaitMs) {
      throw new Error(`the Android phase did not finish within ${Math.round(maxWaitMs / 60_000)} minutes (${lastReason || "no listing was readable"})`);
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
    const result = await waitForTurn({
      family: env.IOS_FAMILY,
      runAndroid: env.RUN_ANDROID,
      shardsJson: env.ANDROID_SHARDS,
      log: (line) => console.log(`[ios-turn] ${line}`),
      list: () =>
        listAttemptJobs({
          apiUrl: env.GITHUB_API_URL || "https://api.github.com",
          repository: env.GITHUB_REPOSITORY,
          runId: env.GITHUB_RUN_ID,
          attempt: env.GITHUB_RUN_ATTEMPT,
          token: env.GITHUB_TOKEN,
        }),
    });
    console.log(`[ios-turn] ${result.reason} (waited ${Math.round(result.waitedMs / 1000)} s).`);
  } catch (error) {
    console.log(`::error title=iOS turn not established::${error.message}. The iOS shards are skipped rather than started beside the Android shards.`);
    process.exit(1);
  }
}

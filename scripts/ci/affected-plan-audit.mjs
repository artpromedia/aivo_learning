#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { githubRest } from "./affected-plan.mjs";

const USAGE = [
  "Usage: node scripts/ci/affected-plan-audit.mjs --workflow ci|e2e",
  "  --since YYYY-MM-DD --until YYYY-MM-DD [--repo owner/name] [--artifact affected-plan]",
  "Audits the latest attempt of each completed run created in the inclusive UTC date range.",
  "Uses GH_TOKEN or GITHUB_TOKEN and requires unzip to read the plan artifact.",
  "Exit status 1 indicates a miss. Exit status 2 indicates an incomplete audit or an error.",
].join("\n");

const WORKFLOW_RUN_LIMIT = 1000;
const SECONDS_PER_DAY = 86_400;

function startOfDay(value, option) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) {
    throw new Error(`${option} requires a date in YYYY-MM-DD format`);
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`${option} requires a valid calendar date`);
  }
  return date.getTime() / 1000;
}

async function getResponse(request, path) {
  const response = await request(path);
  if (!response.ok) throw new Error(`GitHub REST GET ${path} returned HTTP ${response.status}`);
  return response;
}

async function listPages(request, path, field, filters = {}, limit = Infinity) {
  const entries = [];
  let expected;
  for (let page = 1; ; page += 1) {
    const query = new URLSearchParams({ ...filters, per_page: "100", page: String(page) });
    const response = await getResponse(request, `${path}?${query}`);
    const body = await response.json();
    if (!Array.isArray(body[field])) throw new Error(`Missing ${field} in GitHub REST response`);
    if (body.total_count > limit) return null;
    expected ??= body.total_count;
    entries.push(...body[field]);
    if (!/;\s*rel="next"/.test(response.headers.get("link") ?? "")) {
      if (entries.length < expected) throw new Error(`Incomplete ${field} list from GitHub REST`);
      return entries;
    }
  }
}

async function listRuns(request, path, firstSecond, lastSecond) {
  const stamp = (seconds) => new Date(seconds * 1000).toISOString().replace(".000Z", "Z");
  const filters = { status: "completed", created: `${stamp(firstSecond)}..${stamp(lastSecond)}` };
  const runs = await listPages(request, path, "workflow_runs", filters, WORKFLOW_RUN_LIMIT);
  if (runs !== null) return runs;
  if (firstSecond === lastSecond) throw new Error(`GitHub run limit exceeded at ${stamp(firstSecond)}`);

  // GitHub caps a filtered workflow-runs query at 1,000 results.
  const middle = Math.floor((firstSecond + lastSecond) / 2);
  const earlier = await listRuns(request, path, firstSecond, middle);
  const later = await listRuns(request, path, middle + 1, lastSecond);
  return [...earlier, ...later];
}

async function readPlanArchive(response, workflow) {
  const directory = await mkdtemp(join(tmpdir(), "affected-plan-audit-"));
  try {
    const archive = join(directory, "artifact.zip");
    await writeFile(archive, Buffer.from(await response.arrayBuffer()));
    const options = { encoding: "utf8", maxBuffer: 1024 * 1024 };
    const names = execFileSync("unzip", ["-Z1", archive], options).split(/\r?\n/);
    const plans = names.filter((name) => name === "plan.json" || name.endsWith("/plan.json"));
    if (plans.length !== 1) throw new Error("Expected exactly one plan.json in the artifact");

    // Stream the entry to stdout so archive paths cannot write outside the temporary directory.
    const pattern = plans[0] === "plan.json" ? "plan.json" : "*/plan.json";
    const plan = JSON.parse(execFileSync("unzip", ["-p", archive, pattern], options));
    const lanes = Object.values(plan?.lanes ?? {});
    if (
      plan?.schema !== 1 || plan.workflow !== workflow || lanes.length === 0 ||
      Array.isArray(plan.lanes) || lanes.some((lane) => typeof lane?.selected !== "boolean")
    ) {
      throw new Error(`Invalid ${workflow} plan.json`);
    }
    return plan;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function downloadPlan(request, api, run, attempt, artifactName, workflow) {
  const artifacts = await listPages(request, `${api}/runs/${run.id}/artifacts`, "artifacts");
  const attemptName = `${artifactName}-${attempt}`;
  const candidates = artifacts
    .filter((artifact) => !artifact.expired)
    .sort((a, b) => b.id - a.id);
  const artifact = candidates.find(({ name }) => name === attemptName) ??
    candidates.find(({ name, created_at }) => name === artifactName && (
      attempt === 1 || Date.parse(created_at) >= Date.parse(run.run_started_at)
    ));
  if (!artifact) throw new Error(`No downloadable ${artifactName} artifact for attempt ${attempt}`);

  const response = await getResponse(request, `${api}/artifacts/${artifact.id}/zip`);
  return readPlanArchive(response, workflow);
}

function findMisses(plan, jobs) {
  const misses = [];
  for (const job of jobs) {
    if (job.conclusion !== "failure" && job.conclusion !== "timed_out") continue;
    // GitHub appends matrix values and reusable-workflow child job names.
    const [lane] = job.name.split(/ \(| \/ /, 1);
    if (Object.hasOwn(plan.lanes, lane) && !plan.lanes[lane].selected) {
      misses.push({ job, lane });
    }
  }
  return misses;
}

export async function runAudit(args, {
  env = process.env,
  request = (path) => githubRest(path, env),
  stdout = console.log,
  stderr = console.error,
} = {}) {
  try {
    const { values } = parseArgs({
      args,
      options: {
        workflow: { type: "string" },
        since: { type: "string" },
        until: { type: "string" },
        repo: { type: "string", default: env.GITHUB_REPOSITORY ?? "artpromedia/aivo_learning" },
        artifact: { type: "string", default: "affected-plan" },
        help: { type: "boolean", short: "h" },
      },
    });
    if (values.help) {
      stdout(USAGE);
      return 0;
    }

    const { workflow, since, until, repo, artifact } = values;
    if (workflow !== "ci" && workflow !== "e2e") throw new Error("--workflow must be ci or e2e");
    if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(repo) || /\/\.{1,2}$/.test(repo)) {
      throw new Error("--repo must be in owner/name form");
    }
    if (!artifact) throw new Error("--artifact requires a name");
    const firstSecond = startOfDay(since, "--since");
    const lastDay = startOfDay(until, "--until");
    if (lastDay < firstSecond) throw new Error("--until must be on or after --since");

    const api = `/repos/${repo}/actions`;
    const runs = await listRuns(
      request, `${api}/workflows/${workflow}.yml/runs`, firstSecond, lastDay + SECONDS_PER_DAY - 1,
    );
    let misses = 0;
    let incomplete = 0;
    for (const run of runs) {
      const attempt = run.run_attempt ?? 1;
      try {
        const [plan, jobs] = await Promise.all([
          downloadPlan(request, api, run, attempt, artifact, workflow),
          listPages(request, `${api}/runs/${run.id}/attempts/${attempt}/jobs`, "jobs"),
        ]);
        for (const { job, lane } of findMisses(plan, jobs)) {
          stdout(`MISS run ${run.id} attempt ${attempt} job "${job.name}" [${lane}] ${job.conclusion}`);
          misses += 1;
        }
      } catch (error) {
        stderr(`Incomplete audit for run ${run.id} attempt ${attempt} (${error.message})`);
        incomplete += 1;
      }
    }
    stdout(`${runs.length - incomplete}/${runs.length} runs audited, ${misses} misses`);
    if (misses > 0) return 1;
    return incomplete > 0 ? 2 : 0;
  } catch (error) {
    stderr(error.message);
    return 2;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = await runAudit(process.argv.slice(2));
}

#!/usr/bin/env node
/**
 * Exact-release verification for the Mobile E2E lane (mobile E2E delta,
 * gap A): BEFORE any fixture convergence, prove that the deployed staging
 * web app AND the four fixture services (identity, family, tutor, learning)
 * are running the intended release, by comparing each surface's health
 * `sha` (baked at image build: apps/web Dockerfile GIT_COMMIT → GIT_SHA;
 * docker/Dockerfile.service GIT_COMMIT → GIT_SHA) against the expected
 * commit.
 *
 * Modes (MODE env):
 *   strict     — every surface must report EXACTLY EXPECTED_SHA. Used by the
 *                exact-release lane, whose release_sha Deploy — Staging
 *                resolved and just deployed. A mismatch means
 *                "expected release not deployed" — the exact failure class
 *                the old push-triggered lane hit by racing the deploy.
 *   consistent — every surface must agree on ONE sha (the web app is the
 *                reference); EXPECTED_SHA (when set) is reported but only
 *                warns. Used by schedule/dispatch, which test CURRENT
 *                staging rather than a specific fresh deploy.
 *
 * Env: BASE (staging base URL), EXPECTED_SHA, MODE=strict|consistent,
 *      RETRIES (default 5), RETRY_DELAY_S (default 15 — CDN caches and
 *      rollout stragglers get a bounded window, never an unbounded wait),
 *      DEPLOY WAIT: when the retry loop ends unverified, one bounded wait
 *      asks the Actions API whether a Deploy — Staging rollout is still
 *      in progress (the mismatch may just be a half-rolled deployment,
 *      #240 run 39177652009 attempt 1) and then re-runs the SAME retry loop
 *      once. A deploy run whose rollout jobs all completed is never waited
 *      on — the exact-release lane is dispatched by its own still-running
 *      deploy run, so waiting on "run in_progress" alone would deadlock
 *      on itself. Env: DEPLOY_WORKFLOW (default deploy-staging.yml),
 *      DEPLOY_WAIT_MAX_S (default 1800 — the observed straggler was ~17
 *      min), DEPLOY_POLL_S (default 30),
 *      GITHUB_TOKEN (or GH_TOKEN), GITHUB_REPOSITORY, GITHUB_API_URL.
 *      Missing credentials or any API error skip the wait and fail closed
 *      exactly as before — the wait is an availability improvement, never
 *      a gate change.
 *
 *      RELEASE_VERIFY_OUT (optional path): the observation as a
 *      machine-readable record (schema aivo.staging-release-verify/v1 —
 *      mode, expected sha, verified, and each surface's HTTP status + served
 *      sha), written on success AND failure. The device certification
 *      manifests embed it as their served-service SHAs (P06; g4:
 *      scripts/ci/generate-e2e-certification.mjs --served-release).
 *      Health endpoints are public; the record carries no credential.
 *
 * Exit 0 = verified. Exit 1 = at least one surface failed — the job output
 * names each surface's deployed sha and the diagnosis.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { ReleaseSurfaceRefused, resolveReleaseSurfaces } from "./release-surfaces.mjs";

const BASE = (process.env.BASE || "https://staging.aivolearning.com").replace(/\/$/, "");
const EXPECTED = (process.env.EXPECTED_SHA || "").trim();
const MODE = process.env.MODE === "consistent" ? "consistent" : "strict";
const RETRIES = Number(process.env.RETRIES || 5);
const RETRY_DELAY_S = Number(process.env.RETRY_DELAY_S || 15);
const DEPLOY_WORKFLOW = process.env.DEPLOY_WORKFLOW || "deploy-staging.yml";
const DEPLOY_WAIT_MAX_S = Number(process.env.DEPLOY_WAIT_MAX_S ?? 1800);
const DEPLOY_POLL_S = Number(process.env.DEPLOY_POLL_S ?? 30);
const API = (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/$/, "");
const REPO = process.env.GITHUB_REPOSITORY || "";
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";

if (MODE === "strict" && !/^[0-9a-f]{40}$/i.test(EXPECTED)) {
  console.error("::error title=Release verify misconfigured::MODE=strict requires EXPECTED_SHA to be a full 40-hex commit.");
  process.exit(1);
}

/** Surface → health URL.
 *  Default (fixture scope, the Mobile E2E lane): web plus the four fixture
 *  services through the public BFF passthrough the fixture controller uses.
 *  RELEASE_MANIFEST (candidate scope, DV-4): every app and service in that
 *  release manifest (release-surfaces.mjs; COMPONENTS_JSON, ENVIRONMENT,
 *  SURFACE_URLS, APP_HOSTS, SERVICE_URL_TEMPLATE). Production is refused. */
const SURFACES = [
  { name: "web", url: `${BASE}/api/health` },
  { name: "identity-svc", url: `${BASE}/api/bff/identity/health` },
  { name: "family-svc", url: `${BASE}/api/bff/family/health` },
  { name: "tutor-svc", url: `${BASE}/api/bff/tutor/health` },
  { name: "learning-svc", url: `${BASE}/api/bff/learning/health` },
];
let SCOPE = "fixture";
let NOT_HTTP = [];
if (process.env.RELEASE_MANIFEST) {
  try {
    const manifest = JSON.parse(readFileSync(process.env.RELEASE_MANIFEST, "utf8"));
    const components = JSON.parse(readFileSync(process.env.COMPONENTS_JSON || new URL("../../ci/components.json", import.meta.url), "utf8"));
    const resolved = resolveReleaseSurfaces({ manifest, components, env: process.env, base: BASE });
    SURFACES.splice(0, SURFACES.length, ...resolved.surfaces);
    NOT_HTTP = resolved.notHttp;
    SCOPE = `manifest (${resolved.environment}, ${resolved.surfaces.length} surfaces)`;
  } catch (err) {
    const refused = err instanceof ReleaseSurfaceRefused;
    console.error(`::error title=Release verify ${refused ? "refused" : "misconfigured"}::${err.message}`);
    process.exit(refused ? 2 : 1);
  }
}

async function readSha(url) {
  try {
    const res = await fetch(url, { headers: { accept: "application/json" }, redirect: "manual" });
    const body = await res.json().catch(() => null);
    // Services report `sha` flat; the web app wraps its payload in the ok()
    // envelope ({ status, data: { sha } }) — accept both shapes.
    const raw = [body?.sha, body?.data?.sha].find((v) => typeof v === "string" && v) ?? null;
    return { status: res.status, sha: raw };
  } catch {
    return { status: 0, sha: null };
  }
}

const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

/** Jobs that roll the release out — a deploy run's OTHER jobs (gates, the
 *  `dispatch-mobile-e2e` tail that spawned this lane) may still run after
 *  the rollout finished and must not count as "still deploying". */
const ROLLOUT_JOB = /^(deploy|deploy-backend|smoke-backend)( \/ .+)?$/;

/** Deploy — Staging runs whose ROLLOUT is still unfinished. */
async function pendingRollouts() {
  if (!TOKEN || !REPO) return { ok: false, reason: "GITHUB_TOKEN/GH_TOKEN or GITHUB_REPOSITORY unset" };
  const headers = { accept: "application/vnd.github+json", authorization: `Bearer ${TOKEN}` };
  let runsRes;
  try {
    runsRes = await fetch(`${API}/repos/${REPO}/actions/workflows/${DEPLOY_WORKFLOW}/runs?per_page=10`, { headers });
  } catch (err) {
    return { ok: false, reason: `runs list request threw: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (runsRes.status !== 200) return { ok: false, reason: `runs list answered HTTP ${runsRes.status}` };
  const runs = ((await runsRes.json().catch(() => null))?.workflow_runs ?? []).filter((r) => r.status !== "completed");
  const pending = [];
  for (const run of runs) {
    let jobsRes;
    try {
      jobsRes = await fetch(`${API}/repos/${REPO}/actions/runs/${run.id}/jobs?per_page=100`, { headers });
    } catch (err) {
      return { ok: false, reason: `jobs list for run ${run.id} threw: ${err instanceof Error ? err.message : String(err)}` };
    }
    if (jobsRes.status !== 200) return { ok: false, reason: `jobs list for run ${run.id} answered HTTP ${jobsRes.status}` };
    const jobs = (await jobsRes.json().catch(() => null))?.jobs ?? [];
    const rollout = jobs.filter((j) => ROLLOUT_JOB.test(String(j.name)));
    // No rollout job listed yet → the run is still in its gates (pending).
    // Rollout jobs all completed → the rollout is DONE; a still-running
    // non-rollout tail (this lane's dispatcher) is not a deploy in progress.
    if (rollout.length === 0 || rollout.some((j) => j.status !== "completed")) {
      pending.push({
        id: run.id,
        headSha: run.head_sha,
        jobs: rollout.length === 0 ? ["(rollout not listed yet)"] : rollout.filter((j) => j.status !== "completed").map((j) => String(j.name)),
      });
    }
  }
  return { ok: true, pending };
}

/** One full health-read pass, identical to the main retry loop's body. */
async function readAll() {
  return Promise.all(SURFACES.map(async (s) => ({ ...s, ...(await readSha(s.url)) })));
}

function allMatch(rs) {
  const ref = MODE === "strict" ? EXPECTED : rs[0]?.sha;
  return Boolean(ref) && rs.every((r) => r.status === 200 && r.sha && r.sha.toLowerCase() === ref.toLowerCase());
}

async function retryLoop() {
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    const rs = await readAll();
    if (allMatch(rs)) return { ok: true, results: rs };
    if (attempt < RETRIES) {
      console.error(`attempt ${attempt}/${RETRIES}: not all surfaces report the expected release yet — retrying in ${RETRY_DELAY_S}s`);
      await sleep(RETRY_DELAY_S);
    }
  }
  return { ok: false };
}

let results = [];
{
  const first = await retryLoop();
  if (first.ok) results = first.results;
  else {
    // Unverified — before failing closed, give an in-progress Deploy —
    // Staging rollout a bounded window to finish and re-verify once.
    const check = await pendingRollouts();
    if (!check.ok) {
      console.error(`::warning title=Deploy wait unavailable::cannot check for an in-progress staging deploy (${check.reason}) — failing closed on the mismatch`);
      results = await readAll();
    } else if (check.pending.length === 0) {
      // No rollout in flight: the mismatch is real — behave exactly as
      // before (one final read to report, no extra delay, no retry).
      results = await readAll();
    } else {
      let pending = check.pending;
      const deadline = Date.now() + DEPLOY_WAIT_MAX_S * 1000;
      while (pending.length > 0 && Date.now() < deadline) {
        const run = pending[0];
        const elapsed = Math.round((DEPLOY_WAIT_MAX_S * 1000 - (deadline - Date.now())) / 1000);
        console.log(`waiting for Deploy — Staging run ${run.id} (${String(run.headSha).slice(0, 12)}) to finish rolling out (${run.jobs.join(", ")}) — ${elapsed}s/${DEPLOY_WAIT_MAX_S}s`);
        await sleep(DEPLOY_POLL_S);
        const again = await pendingRollouts();
        if (!again.ok) {
          console.error(`::warning title=Deploy wait unavailable::cannot check for an in-progress staging deploy (${again.reason}) — failing closed on the mismatch`);
          pending = [];
          break;
        }
        pending = again.pending;
      }
      if (pending.length > 0) {
        console.error(`✗ Deploy — Staging run ${pending[0].id} was still rolling out after ${DEPLOY_WAIT_MAX_S}s`);
        results = await readAll();
      } else {
        if (check.pending.length > 0) console.log("deploy rollout finished — re-verifying all surfaces");
        const second = await retryLoop();
        if (second.ok) results = second.results;
        else results = await readAll();
      }
    }
  }
}

const reference = MODE === "strict" ? EXPECTED : results[0]?.sha ?? "";
let failed = 0;
console.log(`Release verification (${MODE}, ${SCOPE}) against ${BASE}`);
console.log(`expected: ${MODE === "strict" ? EXPECTED : `${reference || "(web sha unreadable)"} (web reference)`}${EXPECTED && MODE === "consistent" ? ` · intended checkout ${EXPECTED}` : ""}`);
for (const r of results) {
  const short = (v) => (v ? v.slice(0, 12) : "—");
  let verdict;
  if (r.status !== 200) {
    verdict = `✗ health unreachable (HTTP ${r.status})`;
    failed++;
  } else if (!r.sha) {
    verdict = "✗ health carries no `sha` — expected release not deployed (or the surface predates sha reporting)";
    failed++;
  } else if (reference && r.sha.toLowerCase() === reference.toLowerCase()) {
    verdict = "✓ matches";
  } else {
    verdict = `✗ expected release not deployed (deployed ${short(r.sha)}, expected ${short(reference)})`;
    failed++;
  }
  console.log(`  ${r.name.padEnd(22)} ${short(r.sha).padEnd(13)} ${verdict}`);
}
for (const n of NOT_HTTP) console.log(`  ${n.component.padEnd(22)} ${"—".padEnd(13)} – ${n.kind}: no HTTP surface (bound by manifest digest)`);
if (MODE === "consistent" && EXPECTED && reference && reference.toLowerCase() !== EXPECTED.toLowerCase()) {
  console.log(`::warning title=Staging differs from this checkout::staging serves ${reference.slice(0, 12)} while this run checked out ${EXPECTED.slice(0, 12)} — the binary tests CURRENT staging (consistent mode), not this exact commit.`);
}
if (process.env.RELEASE_VERIFY_OUT) {
  // The observation as recorded — never re-fetched later: the served SHAs a
  // certification manifest carries are the ones verified HERE, before any
  // fixture convergence.
  writeFileSync(
    process.env.RELEASE_VERIFY_OUT,
    `${JSON.stringify(
      {
        schema: "aivo.staging-release-verify/v1",
        mode: MODE,
        expectedSha: EXPECTED ? EXPECTED.toLowerCase() : null,
        reference: reference ? reference.toLowerCase() : null,
        verified: failed === 0,
        observedAt: new Date().toISOString(),
        scope: SCOPE,
        surfaces: results.map((r) => ({ name: r.name, status: r.status, sha: r.sha ? r.sha.toLowerCase() : null })),
        notHttp: NOT_HTTP,
      },
      null,
      2,
    )}\n`,
  );
}
if (failed > 0) {
  console.error(`\n✗ ${failed} surface(s) failed release verification — fixture convergence would converge the WRONG release, so this run stops before touching staging state.`);
  process.exit(1);
}
console.log(`\n✓ every ${SCOPE === "fixture" ? "fixture" : "release-manifest"} surface serves the expected release.`);

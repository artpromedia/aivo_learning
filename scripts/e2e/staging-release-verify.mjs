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
 *                workflow_run lane, where the triggering Deploy — Staging
 *                run's head SHA IS the release under test. A mismatch means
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
import { writeFileSync } from "node:fs";

const BASE = (process.env.BASE || "https://staging.aivolearning.com").replace(/\/$/, "");
const EXPECTED = (process.env.EXPECTED_SHA || "").trim();
const MODE = process.env.MODE === "consistent" ? "consistent" : "strict";
const RETRIES = Number(process.env.RETRIES || 5);
const RETRY_DELAY_S = Number(process.env.RETRY_DELAY_S || 15);

if (MODE === "strict" && !/^[0-9a-f]{40}$/i.test(EXPECTED)) {
  console.error("::error title=Release verify misconfigured::MODE=strict requires EXPECTED_SHA to be a full 40-hex commit.");
  process.exit(1);
}

/** Surface → health URL. Services are reached through the same public BFF
 *  passthrough the fixture controller already uses. */
const SURFACES = [
  { name: "web", url: `${BASE}/api/health` },
  { name: "identity-svc", url: `${BASE}/api/bff/identity/health` },
  { name: "family-svc", url: `${BASE}/api/bff/family/health` },
  { name: "tutor-svc", url: `${BASE}/api/bff/tutor/health` },
  { name: "learning-svc", url: `${BASE}/api/bff/learning/health` },
];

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

let results = [];
for (let attempt = 1; attempt <= RETRIES; attempt++) {
  results = await Promise.all(SURFACES.map(async (s) => ({ ...s, ...(await readSha(s.url)) })));
  const reference = MODE === "strict" ? EXPECTED : results[0].sha; // web is the consistent-mode reference
  const allOk =
    reference &&
    results.every((r) => r.status === 200 && r.sha && r.sha.toLowerCase() === reference.toLowerCase());
  if (allOk) break;
  if (attempt < RETRIES) {
    console.error(`attempt ${attempt}/${RETRIES}: not all surfaces report the expected release yet — retrying in ${RETRY_DELAY_S}s`);
    await sleep(RETRY_DELAY_S);
  }
}

const reference = MODE === "strict" ? EXPECTED : results[0]?.sha ?? "";
let failed = 0;
console.log(`Release verification (${MODE}) against ${BASE}`);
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
  console.log(`  ${r.name.padEnd(13)} ${short(r.sha).padEnd(13)} ${verdict}`);
}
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
        surfaces: results.map((r) => ({ name: r.name, status: r.status, sha: r.sha ? r.sha.toLowerCase() : null })),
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
console.log("\n✓ every fixture surface serves the expected release.");

#!/usr/bin/env node
/**
 * Pre-convergence fixture-route diagnostics (mobile E2E delta, gap G).
 *
 * Probes each fixture surface's staging-only GET /api/__test__/status route
 * (identity, family, tutor, learning via the public BFF passthrough, plus the
 * web app's own direct route — final delta gaps A/C) with
 * the run's FIXTURE_AUTH_TOKEN and DIFFERENTIATES the four states the old
 * one-opaque-404 collapsed together:
 *
 *   available                 — 200 {ok, testMode, fixtureAuth:"ok", sha}
 *   fixture-auth mismatch     — 401 (CI token ≠ service token, or the
 *                               service has no FIXTURE_AUTH_TOKEN configured)
 *   *_TEST_MODE disabled      — 404 while the service's health sha ALREADY
 *                               matches the expected release (the route
 *                               would exist if the flag were on)
 *   expected release missing  — 404 while the service's health sha differs
 *                               from (or predates) the expected release —
 *                               the deployed build cannot carry the routes
 *
 * The production triple gate is untouched: the status route exists only
 * under <SVC>_TEST_MODE=1 + NODE_ENV !== production, and this script REFUSES
 * to probe production hosts outright — fixture routes must never be exposed
 * (or probed for) in production.
 *
 * Env: BASE, FIXTURE_AUTH_TOKEN (required), EXPECTED_SHA (optional — enables
 * the release-vs-test-mode differentiation on 404s).
 * Exit 0 = all five surfaces available. Exit 1 = anything else, with a
 * per-service diagnosis and the operator fix.
 */
const BASE = (process.env.BASE || "https://staging.aivolearning.com").replace(/\/$/, "");
const TOKEN = process.env.FIXTURE_AUTH_TOKEN || "";
const EXPECTED = (process.env.EXPECTED_SHA || "").trim().toLowerCase();

// PRODUCTION REJECTION (mirrors required-state.yaml rejectedEnvironments):
// no flag overrides this — fixture surfaces are never probed on production.
const host = new URL(BASE).hostname;
const PROD_HOSTS = new Set(["aivolearning.com", "app.aivolearning.com", "api.aivolearning.com", "www.aivolearning.com"]);
if (PROD_HOSTS.has(host)) {
  console.error(`::error title=Production host rejected::${host} is a production host — fixture routes are never exposed or probed there.`);
  process.exit(3);
}

if (!TOKEN) {
  console.error(
    "::error title=FIXTURE_AUTH_TOKEN missing::full fixture convergence needs the staging fixture routes, which are gated by FIXTURE_AUTH_TOKEN — provide the repository secret to this run (docs/ops/staging-fixture-routes.md). There is no bootstrap fallback on the convergence lane.",
  );
  process.exit(1);
}

const SERVICES = [
  { name: "identity-svc", flag: "IDENTITY_TEST_MODE", seg: "identity" },
  { name: "family-svc", flag: "FAMILY_TEST_MODE", seg: "family" },
  { name: "tutor-svc", flag: "TUTOR_TEST_MODE", seg: "tutor" },
  { name: "learning-svc", flag: "LEARNING_TEST_MODE", seg: "learning" },
  // The web app itself (learner-readiness + web-local pro-entitlement,
  // final delta gaps A/C). Direct routes — the web app IS the BFF — and the
  // flag ships from the kustomize overlay, not the Helm chart.
  { name: "web", flag: "WEB_TEST_MODE", seg: null, fix: "infra/k8s/web/overlays/staging (aivo-web-flags)" },
];

async function get(url, headers = {}) {
  try {
    const res = await fetch(url, { headers: { accept: "application/json", ...headers }, redirect: "manual" });
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  } catch {
    return { status: 0, body: null };
  }
}

let failed = 0;
for (const svc of SERVICES) {
  const statusUrl = svc.seg === null ? `${BASE}/api/__test__/status` : `${BASE}/api/bff/${svc.seg}/api/__test__/status`;
  const healthUrl = svc.seg === null ? `${BASE}/api/health` : `${BASE}/api/bff/${svc.seg}/health`;
  const status = await get(statusUrl, { "x-fixture-auth": TOKEN });
  const health = await get(healthUrl);
  // Services report `sha` flat; the web app's health wraps it in the ok()
  // envelope ({ status, data: { sha } }) — accept both shapes.
  const healthSha = [health.body?.sha, health.body?.data?.sha].find((v) => typeof v === "string" && v);
  const deployedSha = healthSha ? healthSha.toLowerCase() : null;
  let verdict;
  if (status.status === 200 && status.body?.ok === true) {
    const routeSha = typeof status.body.sha === "string" ? status.body.sha.toLowerCase() : null;
    if (EXPECTED && routeSha && routeSha !== EXPECTED) {
      verdict = `✗ fixture route AVAILABLE but on the WRONG release (route sha ${routeSha.slice(0, 12)}, expected ${EXPECTED.slice(0, 12)}) — expected release not deployed`;
      failed++;
    } else {
      verdict = "✓ fixture route available";
    }
  } else if (status.status === 401) {
    verdict = `✗ FIXTURE_AUTH_TOKEN mismatch — ${svc.name} runs in test mode but refuses this run's token (rotate/align the repo secret with the service's Vault-delivered FIXTURE_AUTH_TOKEN)`;
    failed++;
  } else if (status.status === 404) {
    if (EXPECTED && deployedSha && deployedSha !== EXPECTED) {
      verdict = `✗ expected release not deployed — ${svc.name} serves ${deployedSha.slice(0, 12)}, expected ${EXPECTED.slice(0, 12)} (the deployed build predates or differs from the release carrying the fixture routes)`;
    } else if (deployedSha === null) {
      verdict = `✗ ${svc.flag} disabled OR the deployed build predates fixture-route/sha reporting (health carries no sha) — enable ${svc.flag}=1 + FIXTURE_AUTH_TOKEN in ${svc.fix ?? "infra/helm/aivo-service/values-staging.yaml"}, or deploy the expected release`;
    } else {
      verdict = `✗ ${svc.flag} disabled — the deployed release matches but the fixture surface is dark; enable ${svc.flag}=1 (+ FIXTURE_AUTH_TOKEN) in ${svc.fix ?? "infra/helm/aivo-service/values-staging.yaml"}`;
    }
    failed++;
  } else {
    verdict = `✗ status probe answered HTTP ${status.status} — service or BFF unhealthy`;
    failed++;
  }
  console.log(`  ${svc.name.padEnd(13)} ${verdict}`);
}

if (failed > 0) {
  console.error(`\n✗ ${failed} fixture surface(s) are not converge-ready — convergence would fail with misleading per-alias symptoms, so this run stops here with the real causes above.`);
  process.exit(1);
}
console.log("\n✓ all five fixture surfaces (four services + web) expose their staging fixture routes to this run's token.");

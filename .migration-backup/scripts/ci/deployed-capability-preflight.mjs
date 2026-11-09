#!/usr/bin/env node
/**
 * Deployed auth-capability preflight (spec/03). The pre-deploy gate
 * (clerk-capability-gate.mjs) proves the Clerk INSTANCE serves the committed
 * methods; it cannot prove the RUNNING web pods consumed a verified
 * CLERK_METHOD_CAPABILITIES manifest. Deploy — Staging run 38675319380 was
 * exactly that gap: provider gate green, every optional method resolved
 * stale_certification on the pod, and J3/J12 burned their timeouts on
 * controls /signin never rendered.
 *
 * This samples GET <base>/api/auth/capabilities (same serverAuthCapabilities()
 * input as /signin) several times to reach every replica behind the Service,
 * then fails on the NAMED gate: endpoint unreachable, wrong build, manifest
 * absent/malformed/invalid_timestamp/future_dated/expired/wrong_instance,
 * replicas holding different manifests, provider outage, or a promised
 * method (e2e/fixtures/auth-method-inventory.expected.json) not available.
 * Output is nonsecret metadata only.
 *
 * Usage: node scripts/ci/deployed-capability-preflight.mjs --base-url https://app.staging.aivolearning.com \
 *          --environment staging [--expected-sha <sha>] [--expect-digest sha256:<hex>] [--samples 8] [--out preflight.json]
 * --expect-digest is the convergence proof after a manifest refresh: every
 * sampled replica must hold exactly the value that was published to Vault.
 * Exit: 0 pass, 1 named gate failure, 2 usage/crash.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_INVENTORY = join(HERE, "../../e2e/fixtures/auth-method-inventory.expected.json");

export function loadExpectation(inventory, environment) {
  const env = inventory?.environments?.[environment];
  if (!env || !Array.isArray(env.requiredAvailable) || env.requiredAvailable.length === 0) {
    throw new Error(`no auth-method inventory for environment "${environment}"`);
  }
  return { requireVerifiedManifest: env.requireVerifiedManifest !== false, requiredAvailable: [...env.requiredAvailable] };
}

/**
 * @param {Array<{pod?:string|null, sha?:string|null, capabilities?:object, manifest?:object}>} observations
 * @param {{requireVerifiedManifest:boolean, requiredAvailable:string[]}} expectation
 * @param {{expectedSha?:string|null, expectedDigest?:string|null}} [opts]
 * @returns {string[]} named failures (empty = pass)
 */
export function evaluatePreflight(observations, expectation, opts = {}) {
  if (!observations.length) return ["endpoint_unreachable: no /api/auth/capabilities response"];
  const failures = new Set();
  const digests = new Map();
  for (const obs of observations) {
    const pod = obs.pod || "unknown-pod";
    if (opts.expectedSha && obs.sha !== opts.expectedSha) {
      failures.add(`sha_mismatch: pod ${pod} serves ${obs.sha ?? "unknown"} (expected ${opts.expectedSha})`);
    }
    const m = obs.manifest ?? {};
    digests.set(m.digest ?? "none", [...(digests.get(m.digest ?? "none") ?? []), pod]);
    if (expectation.requireVerifiedManifest && m.status !== "valid") {
      const detail =
        m.status === "expired"
          ? ` (generatedAt ${m.generatedAt}, age ${m.ageHours}h > limit ${m.maxAgeHours}h)`
          : m.status === "future_dated"
            ? ` (generatedAt ${m.generatedAt} is ahead of the pod clock — clock skew or bad producer)`
            : m.status === "wrong_instance"
              ? ` (certified ${m.frontendApi}, pod's key targets ${m.expectedFrontendApi})`
              : m.status === "invalid_timestamp"
                ? ` (generatedAt ${JSON.stringify(m.generatedAt)} is not a timestamp)`
                : "";
      failures.add(`manifest_${m.status ?? "unknown"}: pod ${pod}${detail}`);
    }
    if (opts.expectedDigest && m.digest !== opts.expectedDigest) {
      failures.add(`manifest_not_converged: pod ${pod} holds ${m.digest ?? "no manifest"} (published ${opts.expectedDigest})`);
    }
    const caps = obs.capabilities ?? {};
    if (caps.providerOutage) failures.add(`provider_outage: pod ${pod} manifest reports every optional provider down`);
    for (const method of expectation.requiredAvailable) {
      const state = caps.methods?.[method] ?? "missing";
      if (state !== "available") failures.add(`method_not_available: ${method}=${state} on pod ${pod}`);
    }
  }
  if (digests.size > 1) {
    const detail = [...digests].map(([d, pods]) => `${d.slice(0, 19)}…←${[...new Set(pods)].join("+")}`).join(", ");
    failures.add(`replica_divergence: replicas hold different manifests (${detail})`);
  }
  return [...failures];
}

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
}

async function main() {
  const baseUrl = arg("base-url");
  const environment = arg("environment");
  if (!baseUrl || !environment) {
    console.error("usage: deployed-capability-preflight.mjs --base-url <url> --environment <env> [--expected-sha <sha>] [--samples N] [--out file]");
    process.exit(2);
  }
  const expectation = loadExpectation(JSON.parse(readFileSync(arg("inventory", DEFAULT_INVENTORY), "utf8")), environment);
  const samples = Math.max(1, Number.parseInt(arg("samples", "8"), 10) || 8);
  const expectedSha = arg("expected-sha");
  const expectedDigest = arg("expect-digest");
  const observations = [];
  const transportErrors = [];
  for (let i = 0; i < samples; i++) {
    try {
      const res = await fetch(new URL("/api/auth/capabilities", baseUrl), {
        headers: { "cache-control": "no-cache", connection: "close" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        transportErrors.push(`HTTP ${res.status}`);
        continue;
      }
      const body = await res.json();
      observations.push(body?.data ?? {});
    } catch (e) {
      transportErrors.push(e instanceof Error ? e.message : String(e));
    }
  }
  const failures = evaluatePreflight(observations, expectation, { expectedSha, expectedDigest });
  if (transportErrors.length && observations.length) {
    failures.push(`endpoint_unreliable: ${transportErrors.length}/${samples} samples failed (${[...new Set(transportErrors)].join("; ")})`);
  } else if (transportErrors.length) {
    failures.splice(0, failures.length, `endpoint_unreachable: ${[...new Set(transportErrors)].join("; ")}`);
  }
  const pods = {};
  for (const o of observations) {
    pods[o.pod || "unknown-pod"] = {
      sha: o.sha ?? null,
      manifest: o.manifest ?? null,
      methods: o.capabilities?.methods ?? null,
      certifiedAt: o.capabilities?.certifiedAt ?? null,
    };
  }
  const report = {
    environment,
    baseUrl,
    expectedSha,
    samples,
    observedPods: Object.keys(pods),
    requiredAvailable: expectation.requiredAvailable,
    verdict: failures.length ? "FAIL" : "PASS",
    failures,
    pods,
    generatedAt: new Date().toISOString(),
  };
  const out = arg("out");
  if (out) writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
  for (const [pod, p] of Object.entries(pods)) {
    const m = p.manifest ?? {};
    console.log(`${pod} sha=${p.sha} manifest=${m.status} generatedAt=${m.generatedAt} age=${m.ageHours}h/${m.maxAgeHours}h host=${m.frontendApi} digest=${m.digest}`);
    console.log(`  methods: ${Object.entries(p.methods ?? {}).map(([k, v]) => `${k}=${v}`).join(" ")}`);
  }
  for (const f of failures) console.error(`::error title=Deployed capability preflight::${f}`);
  if (failures.length) process.exit(1);
  console.log(`OK — ${Object.keys(pods).length} replica(s) resolve every promised method from one verified manifest.`);
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((e) => {
    console.error(`::error title=Deployed capability preflight crashed::${e instanceof Error ? e.message : String(e)}`);
    process.exit(2);
  });
}

#!/usr/bin/env node
/**
 * Authenticated district overview probe — staging release certification
 * (district dashboard outage class, WS-C).
 *
 * The unauthenticated in-cluster probe (smoke-all.sh) proves the route
 * EXISTS (401/403, never 404). This probe proves the capability actually
 * SERVES: with a staging district-admin fixture token it expects 200 and a
 * CONTRACT-VALID DistrictOverview payload (the same zod contract the web
 * console enforces before rendering — @aivo/admin-contracts).
 *
 * Reach: the overview API is cluster-internal, so the probe port-forwards
 * the admin-svc deployment via kubectl (the runner already holds the
 * staging kubeconfig for smoke).
 *
 * Env:
 *   STAGING_DISTRICT_ADMIN_TOKEN  Bearer for a staging district-admin
 *                                 fixture (identity-svc-minted; see
 *                                 docs/runbooks/district-fault-injection.md
 *                                 for provisioning).
 *   STAGING_DISTRICT_TENANT_ID    The fixture's tenant UUID.
 *   PROBE_NAMESPACE               k8s namespace (default aivo-staging).
 *   PROBE_DEPLOYMENT              deployment name (default admin-svc).
 *   PROBE_PORT                    service port (default 3000).
 *   PROBE_BASE_URL                Skip port-forward and hit this base URL
 *                                 directly (local/dev certification runs).
 *
 * Exit: 0 only when the payload is contract-valid with every expected
 * source envelope present. Anything else — including a missing token — is
 * a loud failure; waivers live in the CALLING workflow where they are
 * visible, never in here.
 */
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { validateDistrictOverview } from "@aivo/admin-contracts";

const token = process.env.STAGING_DISTRICT_ADMIN_TOKEN ?? "";
const tenantId = process.env.STAGING_DISTRICT_TENANT_ID ?? "";
const namespace = process.env.PROBE_NAMESPACE ?? "aivo-staging";
const deployment = process.env.PROBE_DEPLOYMENT ?? "admin-svc";
const port = Number(process.env.PROBE_PORT ?? 3000);
const directBase = process.env.PROBE_BASE_URL ?? "";
const LOCAL_PORT = 18080;

function fail(msg) {
  console.error(`FAIL district-staging-probe: ${msg}`);
  process.exit(1);
}

if (!token) fail("STAGING_DISTRICT_ADMIN_TOKEN is not set — provision the staging district-admin fixture (no silent waiver here; the workflow decides visibility)");
if (!tenantId) fail("STAGING_DISTRICT_TENANT_ID is not set");

let portForward = null;
let base = directBase;

async function startPortForward() {
  portForward = spawn(
    "kubectl",
    ["-n", namespace, "port-forward", `deploy/${deployment}`, `${LOCAL_PORT}:${port}`],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let ready = false;
  portForward.stdout.on("data", (chunk) => {
    if (String(chunk).includes("Forwarding from")) ready = true;
  });
  const stderrChunks = [];
  portForward.stderr.on("data", (chunk) => stderrChunks.push(String(chunk)));
  for (let i = 0; i < 50 && !ready; i++) {
    if (portForward.exitCode !== null) {
      fail(`kubectl port-forward exited (${portForward.exitCode}): ${stderrChunks.join("").slice(0, 400)}`);
    }
    await sleep(200);
  }
  if (!ready) fail("kubectl port-forward did not become ready within 10s");
  return `http://127.0.0.1:${LOCAL_PORT}`;
}

try {
  if (!base) base = await startPortForward();

  const url = `${base}/admin/districts/${encodeURIComponent(tenantId)}/overview?period=7d`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let res;
  try {
    res = await fetch(url, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      signal: controller.signal,
    });
  } catch (err) {
    fail(`overview request failed: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    clearTimeout(timer);
  }

  if (res.status !== 200) {
    const body = await res.text().catch(() => "");
    fail(`overview returned ${res.status} (want 200): ${body.slice(0, 300)}`);
  }

  const body = await res.json();
  const verdict = validateDistrictOverview(body);
  if (!verdict.ok) {
    fail(`payload violates the DistrictOverview contract: ${JSON.stringify(verdict.mismatches.slice(0, 10))}`);
  }

  const sources = body?.sources ?? {};
  const missingEnvelopes = [
    "organizationSummary",
    "schools",
    "learners",
    "seats",
    "participationTrend",
    "districtSped",
    "auditActivity",
    "compliance",
    "learnersBySchool",
    "setupSignals",
    "rosterHealth",
  ].filter((key) => !sources[key] || typeof sources[key].state !== "string");
  if (missingEnvelopes.length > 0) {
    fail(`per-source envelopes missing: ${missingEnvelopes.join(", ")}`);
  }

  const requestId = res.headers.get("x-request-id");
  console.log(
    `PASS district-staging-probe: 200 contract-valid overview for staging fixture tenant ` +
      `(sources=${Object.keys(sources).length}, windowDays=${body.windowDays}, x-request-id=${requestId ?? "absent"})`,
  );
  process.exit(0);
} finally {
  if (portForward && portForward.exitCode === null) portForward.kill("SIGTERM");
}

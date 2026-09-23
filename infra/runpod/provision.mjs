#!/usr/bin/env node
/**
 * Runpod fleet provisioner — LEGACY LANE (retired from production execution, C01).
 *
 *   node infra/runpod/provision.mjs gpus     list GPU types (read-only)
 *   node infra/runpod/provision.mjs plan     diff fleet.json against the account (read-only)
 *   node infra/runpod/provision.mjs status   ids, proxy hostnames, worker counts (read-only)
 *   node infra/runpod/provision.mjs apply    REFUSED — always (P09). It used to run when
 *                                            AIVO_RUNPOD_LEGACY_PROVISION carried the retirement
 *                                            acknowledgement; an environment marker can never
 *                                            admit a paid create. Funded creation goes only
 *                                            through the supervisor-acknowledged executor.
 *
 * Why it is retired: this lane reconciles by NAME (an existing pod/endpoint/
 * volume with a spec's name is "kept" whatever image, GPU, DC or volume it
 * actually runs), uses REST v1 (retires 2026-11-15) with flat request
 * bodies, and would create the unqualified specialist/overflow endpoints.
 * The canonical path reconciles by COMPLETE identity (idempotency key +
 * image digest + GPU + DC + volume id) through the typed templates:
 *
 *   python3 infra/runpod/scripts/release_target.py check --all --allow-unpinned
 *   python3 infra/runpod/scripts/release_target.py compile --template infra/runpod/deployments/dual-model/<name>.json …
 *   python3 infra/runpod/scripts/deploy.py sync --config infra/runpod/deployments/dual-model/<name>.json [--execute]
 *
 * (infra/runpod/aivo_runpod/sync.py + restv2.py; see infra/runpod/README.md).
 * fleet.json entries marked `"provisioningLane": "retired-do-not-apply"` are
 * listed by `plan` as skipped and are never created by `apply`.
 *
 * Posture that still holds for the read-only commands:
 *   • no secret value is resolved or printed (the create path that resolved
 *     {"fromEnv": "NAME"} entries was removed with `apply`, P09);
 *   • API errors are surfaced verbatim — the true server message is the fix.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REST = "https://rest.runpod.io/v1";
const GRAPHQL = "https://api.runpod.io/graphql";

export const LEGACY_ENV = "AIVO_RUNPOD_LEGACY_PROVISION";
export const LEGACY_ACK = "I-UNDERSTAND-THIS-LANE-IS-RETIRED";
export const RETIRED_LANE = "retired-do-not-apply";
export const LEGACY_BANNER = "legacy lane (name-based reconciliation; not authoritative)";
export const CANONICAL_COMMANDS = [
  "python3 infra/runpod/scripts/release_target.py check --all --allow-unpinned",
  "python3 infra/runpod/scripts/release_target.py compile --template infra/runpod/deployments/dual-model/<name>.json --environment <staging|production> --registry-readback <readback.json> --storage-observations <volumes.json> --gpu-observation <gpu.json> --deployable --write",
  "python3 infra/runpod/scripts/deploy.py sync --config infra/runpod/deployments/dual-model/<name>.json [--execute]",
];

const apiKey = process.env.RUNPOD_API_KEY;
const command = process.argv[2];

function die(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

if (!["gpus", "plan", "apply", "status"].includes(command ?? "")) {
  die("usage: provision.mjs <gpus|plan|status|apply>  (RUNPOD_API_KEY required; apply is retired)");
}

// The retirement gate comes BEFORE the credential check: nothing about this
// lane's write path is reachable. P09 (release review 2026-09-23, F7): a paid
// create needs a durable intent + budget reservation acknowledged by the
// resident supervisor BEFORE the POST, and reconciliation of every ambiguous
// outcome — none of which this name-reconciling REST v1 lane has. The former
// acknowledgement variable is an environment marker; it no longer admits it.
if (command === "apply") {
  console.error(
    [
      `error: \`provision.mjs apply\` is a ${LEGACY_BANNER} and is retired from production execution.`,
      `P09: funded creation is admitted ONLY by the resident supervisor's acknowledgment of a durable`,
      `intent (python3 infra/runpod/scripts/deploy.py supervisor run --state-dir <dir> --budget-ledger <ledger>);`,
      `${LEGACY_ENV}=${LEGACY_ACK} is no longer accepted — an environment marker cannot admit a paid create.`,
      `The canonical replacement (complete-identity reconciliation, REST v2, typed templates):`,
      ...CANONICAL_COMMANDS.map((c) => `  ${c}`),
    ].join("\n"),
  );
  process.exit(1);
}
if (!apiKey) die("RUNPOD_API_KEY is not set (seed it from Vault; never a file)");
console.error(`note: ${LEGACY_BANNER} — canonical: ${CANONICAL_COMMANDS[0]}`);

const fleet = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fleet.json"), "utf8"),
);

const isRetired = (spec) => spec?.provisioningLane === RETIRED_LANE;

async function api(method, path, body) {
  const res = await fetch(`${REST}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${method} ${path} → HTTP ${res.status}: ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

// Some list routes return a bare array, others {items|pods|endpoints: […]}.
function asList(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    for (const value of Object.values(payload)) {
      if (Array.isArray(value)) return value;
    }
  }
  return [];
}

const byName = (list) => new Map(list.map((item) => [item.name, item]));

/** Collect every remaining <set-me:…> placeholder in a spec (deep). */
function placeholders(node, path = "") {
  if (typeof node === "string") {
    return node.startsWith("<set-me:") ? [`${path} = ${node}`] : [];
  }
  if (node && typeof node === "object") {
    return Object.entries(node).flatMap(([key, value]) =>
      placeholders(value, path ? `${path}.${key}` : key),
    );
  }
  return [];
}

// P09: the retired lane's funded-creation code (`applyMissing`, its env
// resolver) is REMOVED, not merely gated: `apply` exits above, and no
// unreachable paid-create path is left behind to be re-enabled by a flag.

async function listGpus() {
  const res = await fetch(GRAPHQL, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      query:
        "query { gpuTypes { id displayName memoryInGb secureCloud communityCloud } }",
    }),
  });
  const payload = await res.json();
  if (payload.errors) throw new Error(JSON.stringify(payload.errors));
  return payload.data.gpuTypes;
}

async function currentState() {
  const [volumes, pods, endpoints, templates] = await Promise.all([
    api("GET", "/networkvolumes").then(asList),
    api("GET", "/pods").then(asList),
    api("GET", "/endpoints").then(asList),
    api("GET", "/templates").then(asList),
  ]);
  return {
    volumes: byName(volumes),
    pods: byName(pods),
    endpoints: byName(endpoints),
    templates: byName(templates),
  };
}

/** Name-based diff (legacy). Retired entries are never "missing": they are skipped. */
function diff(state) {
  const missing = { volumes: [], pods: [], serverless: [] };
  const skipped = [];
  for (const spec of fleet.networkVolumes ?? []) {
    if (isRetired(spec)) skipped.push(["volume", spec.name]);
    else if (!state.volumes.has(spec.name)) missing.volumes.push(spec);
  }
  for (const spec of fleet.pods ?? []) {
    if (isRetired(spec)) skipped.push(["pod", spec.name]);
    else if (!state.pods.has(spec.name)) missing.pods.push(spec);
  }
  for (const spec of fleet.serverless ?? []) {
    if (isRetired(spec)) skipped.push(["endpoint", spec.name]);
    else if (!state.endpoints.has(spec.name)) missing.serverless.push(spec);
  }
  return { missing, skipped };
}

function printPlan(state, missing, skipped) {
  console.log(`${LEGACY_BANNER}; retired entries are skipped, never applied.`);
  const line = (kind, spec, exists) =>
    console.log(
      isRetired(spec)
        ? `  - skip    ${kind}  ${spec.name}  (${RETIRED_LANE}: use the canonical deployments templates)`
        : `  ${exists ? "= keep  " : "+ create"}  ${kind}  ${spec.name}`,
    );
  for (const spec of fleet.networkVolumes ?? [])
    line("volume   ", spec, state.volumes.has(spec.name));
  for (const spec of fleet.pods ?? []) line("pod      ", spec, state.pods.has(spec.name));
  for (const spec of fleet.serverless ?? [])
    line("endpoint ", spec, state.endpoints.has(spec.name));

  const toCreate = [...missing.volumes, ...missing.pods, ...missing.serverless];
  const blanks = toCreate.flatMap((spec) =>
    placeholders(spec).map((entry) => `${spec.name}: ${entry}`),
  );
  if (blanks.length) {
    console.log("\nplaceholders that block `apply` (legacy examples — resolve through release_target.py, not here):");
    for (const blank of blanks) console.log(`  ! ${blank}`);
  }
  const declared =
    (fleet.pods?.length ?? 0) + (fleet.serverless?.length ?? 0) + (fleet.networkVolumes?.length ?? 0);
  console.log(
    `\n${toCreate.length} to create, ${skipped.length} skipped (${RETIRED_LANE}), ${declared - toCreate.length - skipped.length} already present. ` +
      "apply is retired (P09): nothing here creates anything.",
  );
  return blanks.length === 0;
}

if (command === "gpus") {
  const gpus = await listGpus();
  for (const gpu of gpus.sort((a, b) => (a.memoryInGb ?? 0) - (b.memoryInGb ?? 0))) {
    console.log(
      `${String(gpu.memoryInGb ?? "?").padStart(3)}GB  secure=${gpu.secureCloud ? "y" : "n"}  ${gpu.id}`,
    );
  }
} else if (command === "status") {
  console.log(`${LEGACY_BANNER}`);
  const state = await currentState();
  for (const [name, pod] of state.pods) {
    console.log(
      `pod       ${name}  id=${pod.id}  status=${pod.desiredStatus ?? pod.status ?? "?"}  proxy=${pod.id}-8000.proxy.runpod.net`,
    );
  }
  for (const [name, endpoint] of state.endpoints) {
    console.log(
      `endpoint  ${name}  id=${endpoint.id}  workers=${endpoint.workersMin ?? "?"}–${endpoint.workersMax ?? "?"}`,
    );
  }
  for (const [name, volume] of state.volumes) {
    console.log(`volume    ${name}  id=${volume.id}  size=${volume.size ?? "?"}GB`);
  }
} else {
  // `plan` (read-only); `apply` exited at the retirement gate above
  const state = await currentState();
  const { missing, skipped } = diff(state);
  printPlan(state, missing, skipped);
}

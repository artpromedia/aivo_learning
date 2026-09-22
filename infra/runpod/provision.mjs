#!/usr/bin/env node
/**
 * Runpod fleet provisioner — LEGACY LANE (retired from production execution, C01).
 *
 *   node infra/runpod/provision.mjs gpus     list GPU types (read-only)
 *   node infra/runpod/provision.mjs plan     diff fleet.json against the account (read-only)
 *   node infra/runpod/provision.mjs status   ids, proxy hostnames, worker counts (read-only)
 *   node infra/runpod/provision.mjs apply    REFUSED unless AIVO_RUNPOD_LEGACY_PROVISION is set
 *                                            to the retirement acknowledgement (below)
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
 *   • secrets ({"fromEnv": "NAME"}) resolve from the process environment at
 *     apply time and are never printed;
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
// lane's write path should be reachable without the explicit acknowledgement.
if (command === "apply" && process.env[LEGACY_ENV] !== LEGACY_ACK) {
  console.error(
    [
      `error: \`provision.mjs apply\` is a ${LEGACY_BANNER} and is retired from production execution.`,
      `The canonical replacement (complete-identity reconciliation, REST v2, typed templates):`,
      ...CANONICAL_COMMANDS.map((c) => `  ${c}`),
      `To run this retired lane anyway (never for the ADR 0024 pools or the specialist/overflow endpoints), set`,
      `  ${LEGACY_ENV}=${LEGACY_ACK}`,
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

/** Resolve {"fromEnv": "NAME"} entries; returns plain {K: V} env. */
function resolveEnv(env = {}) {
  const resolved = {};
  for (const [key, value] of Object.entries(env)) {
    if (value && typeof value === "object" && value.fromEnv) {
      const secret = process.env[value.fromEnv];
      // optional: omit the env var entirely when unset (e.g. HF_TOKEN for a
      // public model — an empty/dummy token would break anonymous pulls).
      if (!secret && value.optional) continue;
      if (!secret) die(`env ${key} needs $${value.fromEnv}, which is not set`);
      resolved[key] = secret;
    } else if (typeof value === "string") {
      resolved[key] = value;
    }
  }
  return resolved;
}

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
      "apply creates only; it never deletes or resizes.",
  );
  return blanks.length === 0;
}

async function applyMissing(state, missing) {
  const created = [];
  // Private registry (e.g. GHCR): the credential is created once in the
  // RunPod console (Settings → Container Registry Auth); only its id rides
  // here. Optional — omit for public images.
  const registryAuthId = process.env.RUNPOD_REGISTRY_AUTH_ID;

  for (const spec of missing.volumes) {
    const volume = await api("POST", "/networkvolumes", {
      name: spec.name,
      size: spec.sizeInGb,
      dataCenterId: fleet.defaults.dataCenterIds?.[0],
    });
    state.volumes.set(spec.name, volume);
    created.push(`volume ${spec.name} → ${volume.id}`);
  }

  for (const spec of missing.pods) {
    if (isRetired(spec)) continue; // belt and braces: never create a retired entry
    const volume = spec.networkVolume ? state.volumes.get(spec.networkVolume) : null;
    if (spec.networkVolume && !volume) {
      die(`pod ${spec.name} references network volume ${spec.networkVolume}, which does not exist`);
    }
    const pod = await api("POST", "/pods", {
      name: spec.name,
      cloudType: fleet.defaults.cloudType,
      gpuTypeIds: [spec.gpuTypeId],
      gpuCount: spec.gpuCount,
      imageName: spec.imageName,
      containerDiskInGb: spec.containerDiskInGb,
      volumeMountPath: spec.volumeMountPath,
      networkVolumeId: volume?.id,
      ports: spec.ports,
      env: resolveEnv(spec.env),
      ...(registryAuthId ? { containerRegistryAuthId: registryAuthId } : {}),
      ...(fleet.defaults.dataCenterIds?.length
        ? { dataCenterIds: fleet.defaults.dataCenterIds }
        : {}),
    });
    created.push(`pod ${spec.name} → ${pod.id} (proxy: ${pod.id}-8000.proxy.runpod.net)`);
  }

  for (const spec of missing.serverless) {
    if (isRetired(spec)) continue;
    const templateName = `${spec.name}-template`;
    let template = state.templates.get(templateName);
    if (!template) {
      template = await api("POST", "/templates", {
        name: templateName,
        imageName: spec.template.imageName,
        containerDiskInGb: spec.template.containerDiskInGb,
        env: resolveEnv(spec.template.env),
        isServerless: true,
        ...(registryAuthId ? { containerRegistryAuthId: registryAuthId } : {}),
      });
      state.templates.set(templateName, template);
      created.push(`template ${templateName} → ${template.id}`);
    }
    const endpoint = await api("POST", "/endpoints", {
      name: spec.name,
      templateId: template.id,
      gpuTypeIds: spec.gpuTypeIds,
      workersMin: spec.workersMin,
      workersMax: spec.workersMax,
      idleTimeout: spec.idleTimeoutSeconds,
      scalerType: spec.scalerType,
      scalerValue: spec.scalerValue,
      ...(fleet.defaults.dataCenterIds?.length
        ? { dataCenterIds: fleet.defaults.dataCenterIds }
        : {}),
    });
    created.push(`endpoint ${spec.name} → ${endpoint.id}`);
  }

  return created;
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
  const state = await currentState();
  const { missing, skipped } = diff(state);
  const clean = printPlan(state, missing, skipped);
  if (command === "apply") {
    console.error(`warning: retired lane acknowledged via ${LEGACY_ENV}; retired entries stay skipped.`);
    if (!clean) die("apply blocked: fill the placeholders listed above first");
    const created = await applyMissing(state, missing);
    console.log(created.length ? `\ncreated:\n  ${created.join("\n  ")}` : "\nnothing to create");
    console.log(
      "\nnext: verify /t/<token>/healthz on each pod, wire the gateway env, apply the NetworkPolicy amendment (infra/runpod/README.md).",
    );
  }
}

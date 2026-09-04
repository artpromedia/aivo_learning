#!/usr/bin/env node
/**
 * Runpod fleet provisioner — reads fleet.json (the single source of truth,
 * ADR 0023) and converges the Runpod account toward it. Node ≥ 18, no deps.
 *
 *   node infra/runpod/provision.mjs gpus     list GPU types (verify ids/availability)
 *   node infra/runpod/provision.mjs plan     diff fleet.json against the account (read-only)
 *   node infra/runpod/provision.mjs apply    create ONLY what plan reports missing
 *   node infra/runpod/provision.mjs status   ids, proxy hostnames, worker counts
 *
 * Posture, deliberately:
 *   • idempotent by NAME — an existing pod/endpoint/volume with a spec's name
 *     is left untouched (drift is reported, not "fixed");
 *   • apply creates, never deletes or resizes — decommissioning GPUs is a
 *     human decision made in the Runpod console;
 *   • refuses to apply while any <set-me:…> placeholder remains in a spec
 *     that would be created (model choice and artifact digests are governance
 *     decisions, not defaults);
 *   • secrets ({"fromEnv": "NAME"}) resolve from the process environment at
 *     apply time and are never printed;
 *   • API errors are surfaced verbatim — if Runpod's REST schema drifts from
 *     these payloads, the true server message is the fix, not a guess.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REST = "https://rest.runpod.io/v1";
const GRAPHQL = "https://api.runpod.io/graphql";

const apiKey = process.env.RUNPOD_API_KEY;
const command = process.argv[2];

function die(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

if (!["gpus", "plan", "apply", "status"].includes(command ?? "")) {
  die("usage: provision.mjs <gpus|plan|apply|status>  (RUNPOD_API_KEY required)");
}
if (!apiKey) die("RUNPOD_API_KEY is not set (seed it from Vault; never a file)");

const fleet = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fleet.json"), "utf8"),
);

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

function diff(state) {
  const missing = { volumes: [], pods: [], serverless: [] };
  for (const spec of fleet.networkVolumes ?? []) {
    if (!state.volumes.has(spec.name)) missing.volumes.push(spec);
  }
  for (const spec of fleet.pods ?? []) {
    if (!state.pods.has(spec.name)) missing.pods.push(spec);
  }
  for (const spec of fleet.serverless ?? []) {
    if (!state.endpoints.has(spec.name)) missing.serverless.push(spec);
  }
  return missing;
}

function printPlan(state, missing) {
  const line = (kind, spec, exists) =>
    console.log(`  ${exists ? "= keep  " : "+ create"}  ${kind}  ${spec.name}`);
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
    console.log("\nplaceholders that block `apply` (deliberate blanks — fill in fleet.json):");
    for (const blank of blanks) console.log(`  ! ${blank}`);
  }
  console.log(
    `\n${toCreate.length} to create, ${(fleet.pods?.length ?? 0) + (fleet.serverless?.length ?? 0) + (fleet.networkVolumes?.length ?? 0) - toCreate.length} already present. ` +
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
  const missing = diff(state);
  const clean = printPlan(state, missing);
  if (command === "apply") {
    if (!clean) die("apply blocked: fill the placeholders listed above first");
    const created = await applyMissing(state, missing);
    console.log(created.length ? `\ncreated:\n  ${created.join("\n  ")}` : "\nnothing to create");
    console.log(
      "\nnext: verify /t/<token>/healthz on each pod, wire the gateway env, apply the NetworkPolicy amendment (infra/runpod/README.md).",
    );
  }
}

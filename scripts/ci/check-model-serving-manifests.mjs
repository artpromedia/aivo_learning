#!/usr/bin/env node
/**
 * check-model-serving-manifests.mjs  (pnpm audit:model-serving-manifests)
 *
 * STRUCTURAL serving-plane gate (Prompt 03). The manifests under
 * infra/k8s/model-serving/ and the inference Dockerfile must keep the
 * posture the runbooks claim — proven by parsing, not by review:
 *
 *   MANIFEST-IMAGE-UNPINNED     an image without an @sha256: digest, or a
 *                               `latest` tag anywhere.
 *   MANIFEST-RAW-RUNTIME-PORT   a Service exposing/targeting the raw vLLM
 *                               port 8000 (the proxy on 9090 is the only
 *                               ingress; the runtime is loopback-bound).
 *   MANIFEST-RUNTIME-NOT-LOOPBACK  a vLLM container not bound to 127.0.0.1,
 *                               or with request logging enabled, or
 *                               carrying --trust-remote-code/--enable-lora.
 *   MANIFEST-CACHE-WRITABLE     an inference container mounting /models
 *                               without readOnly (only the synchronizer
 *                               writes the serving cache).
 *   MANIFEST-NO-DEFAULT-DENY    the namespace lacks a default-deny-all
 *                               NetworkPolicy.
 *   DOCKERFILE-POSTURE          unpinned base image, `latest`, an ssh
 *                               daemon, or a root runtime user.
 *   SEC-*                       (CC-10) structural security fields on every
 *                               pod template under infra/k8s/model-serving/**
 *                               (anchors/aliases resolved by the shared YAML
 *                               subset parser): runAsNonRoot, read-only root
 *                               fs, no privilege escalation, drop ALL caps,
 *                               seccomp RuntimeDefault, no host namespaces /
 *                               hostPort, resources, digest-pinned images, no
 *                               SA token, no NodePort/LoadBalancer/Ingress.
 *   MANIFEST-UNPARSEABLE        a manifest outside the YAML subset the gate
 *                               can prove (fail closed — never skip).
 *   STARTUP-GATE-UNWIRED        (CC-10) every `startup_validation` init
 *                               container must feed the startup gate its
 *                               approval inputs: --manifest-digest=$(ENV)
 *                               (env defined) or sha256:…, --snapshot-document=
 *                               an absolute path OUTSIDE /models covered by a
 *                               readOnly volumeMount backed by a configMap/
 *                               secret volume, and --required-approval-state=
 *                               approved_for_adaptation. Mirrors the closed
 *                               issue codes of gate_wiring_issues in
 *                               ml/tests/test_startup_gate_deploy_wiring.py;
 *                               without them step 6 fails on every Pod.
 *   RUNPOD-POSTURE              (CC-10) infra/runpod/deployments/**.json: no
 *                               exposed ports, SECURE_CLOUD only, inference
 *                               replicas read-only cache + runtime egress
 *                               disabled + dynamic LoRA off, digests null or
 *                               sha256 (never a tag), secrets by NAME only.
 *   SERVING-TOPOLOGY            (CC-36) the rendered plane keeps TWO
 *                               independent inference failure domains: two
 *                               aivo-ali-inference Deployments with distinct
 *                               replica labels, per-replica binding/approval
 *                               ConfigMaps (never shared), required pod
 *                               anti-affinity, a PDB with minAvailable>=1,
 *                               per-replica Services, and drain (preStop +
 *                               terminationGracePeriodSeconds) on every vllm
 *                               container.
 *   CANARY-ALLOWLIST            (CC-36) the aivo-ali-canary-allowlist
 *                               ConfigMap's cohort.json shape: explicit named
 *                               opaque tenant hashes only (no wildcard, no
 *                               email/UUID), cohort <= maxCohortTenants <= 10,
 *                               autoWiden false, widening only via a NEW
 *                               signed approval, and a non-empty cohort must
 *                               name its approval digest, rollback target and
 *                               hosted fallback route.
 *   RUNPOD-TOPOLOGY             (CC-36) the RunPod deployment set: >=2
 *                               independent inference replicas in distinct
 *                               data centers with distinct identity; the
 *                               single training A100 stays workload=training,
 *                               maxReplicas 1 (NEVER repurposed as the HA
 *                               topology); benchmark records (benchmarks/)
 *                               cover the three qualification profiles with
 *                               hard spend/idle caps and single replicas.
 *   BINDING-PLACEHOLDER-HELD    (F02) `--deployable` ONLY: the deploy set
 *                               still carries a HOLD marker — an all-zero
 *                               image digest (no signed build exists for it),
 *                               an all-zero binding ConfigMap digest, or a
 *                               PLACEHOLDER deploymentId (a real id is minted
 *                               only by an ADR 0018 traffic-stage binding).
 *                               The committed HOLD state is deliberate
 *                               (dual-model-pools.yaml header,
 *                               MODEL_PROGRAM_TRUTH.json), so the default
 *                               audit lane stays green; the operator APPLY
 *                               path runs `--deployable` (kustomization.yaml
 *                               Apply comments, INFERENCE_SECURITY_RUNBOOK §9)
 *                               and is refused until every pin is real —
 *                               fail-closed as POLICY, not as an unpullable
 *                               image. Mirrors the RunPod plan-vs-execute
 *                               split (aivo_runpod/config.py
 *                               validate_for_execute: execute-refused:
 *                               image-digest-placeholder).
 *                               P10 (2026-09-23) widens the same lane to
 *                               EVERY HOLD marker a ConfigMap value carries
 *                               (PLACEHOLDER / <set-me:…> / REPLACE_ME /
 *                               REPLACE_WITH_… in any key, all-zero digests
 *                               inside embedded JSON documents such as the
 *                               aivo.release-target/1 stubs), container env
 *                               values carrying a marker, and image pins whose
 *                               @sha256: is not 64 hex (a textual marker like
 *                               @sha256:REPLACE_WITH_…): resolving the flat
 *                               keys while the embedded document still says
 *                               <set-me:modelVersion> no longer passes.
 *   IMAGE-PIN-UNRECORDED        (P10) a non-placeholder image digest of an
 *                               image the supply-chain record governs
 *                               (aivo-ali-inference / aivo-ali-training /
 *                               aivo-runtime-proxy) that is NOT the record's
 *                               signed digest — a hand-copied or stale pin.
 *                               Checked in the default lane over the base AND
 *                               conformance/ (both apply the same images).
 *
 * SELF-TEST (mutation-proof, house pattern): planted violations must be
 * detected and a clean control must stay clean, or the gate fails closed.
 *
 * Output: .sweep/findings-model-serving-manifests.json (house shape).
 * Exit: 1 on any finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseYamlDocuments, scanWorkloadSecurity } from "./check-network-policy-render.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT_NAME = "check-model-serving-manifests";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-model-serving-manifests.json");
const MANIFEST_DIR = path.join(ROOT, "infra", "k8s", "model-serving");
const DOCKERFILE = path.join(ROOT, "docker", "Dockerfile.ali-inference");
const RUNPOD_DIR = path.join(ROOT, "infra", "runpod", "deployments");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const SELF_TEST_ONLY = args.has("--self-test");
// F02: apply-time lane. The committed HOLD placeholders are deliberate, so
// they fail the gate ONLY when the operator is about to deploy.
const DEPLOYABLE = args.has("--deployable");

const RAW_RUNTIME_PORT = 8000;
const PROXY_PORT = 9090;

// F02: the repo's "no signed build exists yet" pin — mirrors
// PLACEHOLDER_DIGEST in infra/runpod/aivo_runpod/config.py and
// ml/runtime/startup_validation.py.
export const PLACEHOLDER_DIGEST = "sha256:" + "0".repeat(64);
// P10: the repo's textual HOLD markers (docs/aivo-model-program/
// deployable-hold-register.json names every committed occurrence).
export const HOLD_MARKER_RE = /PLACEHOLDER|<set-me:|REPLACE_ME|REPLACE_WITH_[A-Z0-9_]*|CHANGEME/;
const ZERO_DIGEST_RE = /sha256:0{64}/;
const IMAGE_DIGEST_RE = /@sha256:([^\s"']*)$/;
export const SUPPLY_CHAIN_RECORD = path.join(ROOT, "infra", "k8s", "model-serving", "supply-chain-record.json");

/** Minimal multi-document YAML reader for the shapes we emit. We avoid a
 * new dependency: the manifests are machine-generated and regular, so a
 * targeted structural scan over the text is both sufficient and honest
 * about what it checks (documented above). */
export function splitDocuments(text) {
  return text
    .split(/^---\s*$/m)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
}

function valueAfter(doc, key) {
  const match = doc.match(new RegExp(`^\\s*${key}:\\s*(.+)$`, "m"));
  return match ? match[1].trim() : null;
}

export function scanManifest(name, doc) {
  const findings = [];
  const add = (rule, message) =>
    findings.push({ severity: "P0", file: `infra/k8s/model-serving/${name}`, rule, message });

  // Images must be digest-pinned; `latest` is never acceptable.
  for (const m of doc.matchAll(/^\s*image:\s*(\S+)\s*$/gm)) {
    const image = m[1];
    if (!image.includes("@sha256:")) {
      add("MANIFEST-IMAGE-UNPINNED", `image not pinned by digest: ${image}`);
    }
    if (/:latest\b/.test(image)) {
      add("MANIFEST-IMAGE-UNPINNED", `'latest' tag: ${image}`);
    }
  }

  const kind = valueAfter(doc, "kind");

  // A Service must never expose or target the raw runtime port.
  if (kind === "Service") {
    for (const m of doc.matchAll(/\bport:\s*(\d+)/g)) {
      if (Number(m[1]) === RAW_RUNTIME_PORT) {
        add("MANIFEST-RAW-RUNTIME-PORT", `Service exposes raw runtime port ${RAW_RUNTIME_PORT}`);
      }
    }
    if (new RegExp(`targetPort:\\s*${RAW_RUNTIME_PORT}\\b`).test(doc)) {
      add("MANIFEST-RAW-RUNTIME-PORT", `Service targets raw runtime port ${RAW_RUNTIME_PORT}`);
    }
  }

  // vLLM container posture.
  if (/name:\s*vllm\b/.test(doc)) {
    if (!/--host=127\.0\.0\.1/.test(doc)) {
      add("MANIFEST-RUNTIME-NOT-LOOPBACK", "vLLM is not bound to 127.0.0.1");
    }
    // vLLM removed --disable-log-requests; the explicit negative of the
    // BooleanOptionalAction is the only accepted spelling of "logging off".
    if (!/--no-enable-log-requests\b/.test(doc) || /--enable-log-requests\b/.test(doc)) {
      add("MANIFEST-RUNTIME-NOT-LOOPBACK", "vLLM request logging is not disabled");
    }
    if (/--trust-remote-code/.test(doc)) {
      add("MANIFEST-RUNTIME-NOT-LOOPBACK", "--trust-remote-code present");
    }
    if (/--enable-lora/.test(doc)) {
      add("MANIFEST-RUNTIME-NOT-LOOPBACK", "--enable-lora present (dynamic LoRA)");
    }
  }

  // Inference deployments mount the serving cache read-only.
  // Every inference replica: the educore pair (-a/-b) AND the ADR 0024 pool
  // replicas (-tutor-a/-b, -reasoner-a/-b).
  if (kind === "Deployment" && /name:\s*aivo-ali-inference-[a-z0-9-]+\b/.test(doc)) {
    for (const m of doc.matchAll(/mountPath:\s*\/models\b[^\n]*/g)) {
      if (!/readOnly:\s*true/.test(m[0])) {
        add("MANIFEST-CACHE-WRITABLE", "/models mounted without readOnly: true");
      }
    }
  }
  return findings;
}

export function scanDockerfile(text) {
  const findings = [];
  const add = (message) =>
    findings.push({
      severity: "P0",
      file: "docker/Dockerfile.ali-inference",
      rule: "DOCKERFILE-POSTURE",
      message,
    });
  if (!text.includes("@sha256:")) add("base image is not pinned by digest");
  if (/^FROM\s+\S+:latest/m.test(text)) add("'latest' base image tag");
  // An ssh mention is a violation only when it INSTALLS or RUNS one; a
  // negated assertion (`! command -v sshd`) is the proof it is absent.
  for (const line of text.split("\n")) {
    if (!/\b(openssh|sshd)\b/i.test(line)) continue;
    if (/(^|\s)!\s*command\s+-v/.test(line)) continue; // absence assertion
    add(`ssh daemon in the runtime layer: ${line.trim().slice(0, 80)}`);
  }
  if (!/^USER\s+10001/m.test(text)) add("runtime user is not the non-root 10001");
  return findings;
}

/** Every *.yaml under the manifest dir, recursively (base + conformance/). */
export function listManifests(dir = MANIFEST_DIR) {
  const out = [];
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".yaml")) out.push(full);
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return out;
}

/** Structural security scan of one manifest file (anchors resolved). */
export function scanManifestSecurity(rel, text) {
  let docs;
  try {
    docs = parseYamlDocuments(text);
  } catch (err) {
    return [
      {
        severity: "P0",
        file: rel,
        rule: "MANIFEST-UNPARSEABLE",
        message: `outside the provable YAML subset: ${String(err.message).slice(0, 120)}`,
      },
    ];
  }
  return scanWorkloadSecurity(
    docs.filter((d) => d?.kind !== "Kustomization"),
    rel,
    { requireNoServiceAccountToken: true },
  );
}

// ---------------------------------------------------------------------------
// CC-10: startup-gate wiring (mirrors ml/tests/test_startup_gate_deploy_wiring.py).
// ---------------------------------------------------------------------------
const STARTUP_GATE_FLAGS = Object.freeze(["--manifest-digest", "--snapshot-document", "--required-approval-state"]);
const STARTUP_GATE_REQUIRED_STATE = "approved_for_adaptation";
const STARTUP_GATE_READ_ONLY_MIRROR = "/models";
// C08: the init container may only run the static phase of the two-phase gate.
const STARTUP_GATE_REQUIRED_PHASE = "static";

function flagValue(args, flag) {
  for (let i = 0; i < args.length; i += 1) {
    const arg = String(args[i]);
    if (arg === flag) return i + 1 < args.length ? String(args[i + 1]) : "";
    if (arg.startsWith(`${flag}=`)) return arg.slice(flag.length + 1);
  }
  return null;
}

function asList(v) {
  return Array.isArray(v) ? v : [];
}

/** Closed issue codes for every Deployment's startup-validation init container
 * in parsed documents; `[]` means the gate is wired. Pure: no I/O. */
export function startupGateWiringIssues(docs) {
  const issues = [];
  for (const doc of docs) {
    if (!doc || doc.kind !== "Deployment") continue;
    const name = String(doc.metadata?.name ?? "?");
    const podSpec = doc.spec?.template?.spec ?? {};
    const inits = asList(podSpec.initContainers).filter((c) =>
      [...asList(c?.command), ...asList(c?.args)].some((w) => String(w).includes("startup_validation")),
    );
    for (const container of inits) {
      const args = asList(container.args).map(String);
      const envNames = new Set(asList(container.env).map((e) => String(e?.name)));
      for (const flag of STARTUP_GATE_FLAGS) {
        if (flagValue(args, flag) === null) issues.push(`${name}:missing-flag:${flag}`);
      }
      // C08: the init container runs the STATIC phase only — the live smoke /
      // egress / public-access probes need the engine, which does not exist
      // before the pod's containers start (mirrors gate_wiring_issues in
      // ml/tests/test_startup_gate_deploy_wiring.py: `phase-not-static`).
      const phase = flagValue(args, "--phase");
      if (phase !== STARTUP_GATE_REQUIRED_PHASE) {
        issues.push(`${name}:phase-not-static:${phase ?? "<missing>"}`);
      }
      const digest = flagValue(args, "--manifest-digest");
      if (digest !== null) {
        if (digest.startsWith("$(") && digest.endsWith(")")) {
          if (!envNames.has(digest.slice(2, -1))) issues.push(`${name}:manifest-digest-env-undefined`);
        } else if (!digest.startsWith("sha256:")) {
          issues.push(`${name}:manifest-digest-not-pinned`);
        }
      }
      const state = flagValue(args, "--required-approval-state");
      if (state !== null && state !== STARTUP_GATE_REQUIRED_STATE) {
        issues.push(`${name}:required-approval-state:${state || "<empty>"}`);
      }
      const docPath = flagValue(args, "--snapshot-document");
      if (docPath === null) continue;
      if (!docPath.startsWith("/")) {
        issues.push(`${name}:snapshot-document-not-absolute`);
        continue;
      }
      if (docPath === STARTUP_GATE_READ_ONLY_MIRROR || docPath.startsWith(`${STARTUP_GATE_READ_ONLY_MIRROR}/`)) {
        issues.push(`${name}:snapshot-document-inside-read-only-mirror`);
      }
      const volumes = new Map(asList(podSpec.volumes).map((v) => [String(v?.name), v]));
      const covering = asList(container.volumeMounts).filter((m) => {
        const mp = String(m?.mountPath ?? "");
        return docPath === mp || docPath.startsWith(`${mp.replace(/\/+$/, "")}/`);
      });
      if (!covering.length) {
        issues.push(`${name}:snapshot-document-not-mounted`);
        continue;
      }
      for (const mount of covering) {
        const volume = volumes.get(String(mount.name));
        if (!volume) {
          issues.push(`${name}:snapshot-document-volume-undefined`);
          continue;
        }
        if (!("configMap" in volume || "secret" in volume)) {
          issues.push(`${name}:snapshot-document-volume-not-configmap-or-secret`);
        }
        if (mount.readOnly !== true) issues.push(`${name}:snapshot-document-mount-not-read-only`);
      }
    }
  }
  return issues;
}

/** STARTUP-GATE-UNWIRED findings for one manifest file (anchors resolved).
 * An unparseable file is already reported by scanManifestSecurity. */
export function scanStartupGateWiring(rel, text) {
  let docs;
  try {
    docs = parseYamlDocuments(text);
  } catch {
    return [];
  }
  return startupGateWiringIssues(docs).map((issue) => ({
    severity: "P0",
    file: rel,
    rule: "STARTUP-GATE-UNWIRED",
    message: `startup gate input missing/unsafe (${issue}) — step 6 fails on every Pod without it`,
  }));
}

// Value shapes that are credentials, never config (mirrors infra/runpod/aivo_runpod/config.py).
const RUNPOD_SECRET_VALUE_RE =
  /(?:^|[^A-Za-z0-9])(?:rpa_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}|-----BEGIN[A-Z ]*PRIVATE KEY-----)/i;
const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;

/** RunPod deployment posture (the RunPod "render": the typed config deploy.py plans from). */
export function scanRunPodDeployment(name, config) {
  const findings = [];
  const add = (message) =>
    findings.push({ severity: "P0", file: `infra/runpod/deployments/${name}`, rule: "RUNPOD-POSTURE", message });
  if (!config || typeof config !== "object") {
    add("not a JSON object");
    return findings;
  }
  const workload = config.workload;
  if (Array.isArray(config.ports) ? config.ports.length > 0 : config.ports !== undefined) {
    add(`ports ${JSON.stringify(config.ports)} exposed — a Pod must publish NO public port (mTLS proxy only)`);
  }
  if (config.cloudType !== "SECURE_CLOUD") add(`cloudType ${config.cloudType} is not SECURE_CLOUD`);
  for (const key of ["imageDigest", "modelSnapshotDigest"]) {
    const v = config[key];
    if (v !== null && !(typeof v === "string" && DIGEST_RE.test(v))) add(`${key} must be null (unpinned template) or sha256:<64 hex>, got ${JSON.stringify(v)}`);
    if (typeof v === "string" && /latest/i.test(v)) add(`${key} carries 'latest'`);
  }
  for (const d of config.adapterDigests ?? []) if (!DIGEST_RE.test(String(d))) add(`adapterDigests entry not a sha256 digest`);
  const env = config.env ?? {};
  if (workload === "inference") {
    if (config.volumeReadOnly !== true) add("inference replica mounts the model cache writable (volumeReadOnly must be true)");
    if (env.AIVO_RUNTIME_EGRESS_DISABLED !== "1") add("inference replica lacks AIVO_RUNTIME_EGRESS_DISABLED=1");
    if (env.VLLM_ALLOW_RUNTIME_LORA_UPDATING !== "0") add("inference replica lacks VLLM_ALLOW_RUNTIME_LORA_UPDATING=0 (dynamic LoRA)");
    if (Number(config.gpuCount) > 1) add("multi-GPU inference Pod (independent replicas are separate Pods)");
  }
  for (const ref of config.secretRefs ?? []) {
    const keys = Object.keys(ref ?? {}).filter((k) => !["envVar", "secretName"].includes(k));
    if (keys.length) add(`secretRefs entry carries ${keys.join(",")} — secrets are referenced by NAME only`);
  }
  for (const [k, v] of Object.entries(env)) {
    if (RUNPOD_SECRET_VALUE_RE.test(String(v))) add(`env ${k} looks like a credential value`);
    if (/(_KEY|_SECRET|_TOKEN|PASSWORD)$/.test(k) && String(v).trim()) add(`env ${k} inlines a secret-named value; use a secretRef`);
  }
  if (/^(0\.0\.0\.0|::)$/.test(String(env.AIVO_RUNTIME_HOST ?? ""))) add("runtime bound to a public interface");
  return findings;
}

// ---------------------------------------------------------------------------
// CC-36: serving-topology, canary-allowlist and RunPod-topology assertions
// (additive; nothing above this block changed behaviour).
// ---------------------------------------------------------------------------

const TENANT_HASH_RE = /^[0-9a-f]{16,64}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const INFERENCE_NAME_RE = /^aivo-ali-inference-/;

function podTemplate(doc) {
  return doc?.spec?.template ?? {};
}

/** Closed issue codes for the two-replica/failure-domain invariants over the
 * PARSED documents of the whole manifest set. Pure: no I/O. */
export function servingTopologyIssues(docs) {
  const issues = [];
  const deployments = docs.filter(
    (d) => d?.kind === "Deployment" && INFERENCE_NAME_RE.test(String(d.metadata?.name ?? "")),
  );
  if (deployments.length < 2) {
    issues.push(`inference-deployments:${deployments.length}-lt-2: two independent failure domains are required`);
    return issues;
  }
  const replicaLabels = deployments.map((d) => String(d.metadata?.labels?.["aivo.dev/replica"] ?? ""));
  if (new Set(replicaLabels).size !== deployments.length || replicaLabels.some((l) => !l)) {
    issues.push(`replica-labels-not-distinct:${JSON.stringify(replicaLabels)}`);
  }
  const bindingSets = [];
  const approvalSets = [];
  for (const deployment of deployments) {
    const name = String(deployment.metadata?.name);
    const spec = podTemplate(deployment).spec ?? {};
    const containers = [...asList(spec.initContainers), ...asList(spec.containers)];
    const bindings = new Set();
    for (const container of containers) {
      for (const env of asList(container?.env)) {
        const ref = env?.valueFrom?.configMapKeyRef?.name;
        if (ref && String(ref).includes("binding")) bindings.add(String(ref));
      }
    }
    if (!bindings.size) issues.push(`${name}:no-binding-configmap`);
    bindingSets.push({ name, bindings });
    const approvals = new Set(
      asList(spec.volumes)
        .map((v) => v?.configMap?.name)
        .filter((n) => n && String(n).includes("snapshot-approval"))
        .map(String),
    );
    if (!approvals.size) issues.push(`${name}:no-approval-configmap`);
    approvalSets.push({ name, approvals });
    const vllms = asList(spec.containers).filter((c) => String(c?.name) === "vllm");
    for (const vllm of vllms) {
      if (!vllm?.lifecycle?.preStop) issues.push(`${name}:vllm-no-prestop-drain`);
    }
    const grace = Number(spec.terminationGracePeriodSeconds ?? 0);
    if (!(grace >= 90)) issues.push(`${name}:termination-grace-below-drain:${grace}`);
  }
  for (let i = 0; i < bindingSets.length; i += 1) {
    for (let j = i + 1; j < bindingSets.length; j += 1) {
      for (const shared of bindingSets[i].bindings) {
        if (bindingSets[j].bindings.has(shared)) issues.push(`shared-binding-configmap:${shared}`);
      }
      for (const shared of approvalSets[i].approvals) {
        if (approvalSets[j].approvals.has(shared)) issues.push(`shared-approval-configmap:${shared}`);
      }
    }
  }
  // EVERY replica must declare it, not merely one. Anti-affinity is enforced
  // at the scheduling time of the pod that DECLARES it, so a rule on one
  // Deployment is one-directional: the replica without it can still be placed
  // onto the other's node on a rollout or reschedule. `.some()` also meant all
  // four ADR 0024 pool Deployments could lose their rule and the gate would
  // still pass on the strength of one unrelated Deployment.
  for (const d of deployments) {
    const rules = asList(
      podTemplate(d).spec?.affinity?.podAntiAffinity?.requiredDuringSchedulingIgnoredDuringExecution,
    );
    if (!rules.some((r) => String(r?.topologyKey ?? "").length > 0)) {
      issues.push(
        `no-required-pod-anti-affinity:${d.metadata?.name}: this replica may co-schedule onto another's failure domain`,
      );
    }
  }
  const pdbs = docs.filter((d) => d?.kind === "PodDisruptionBudget");
  const covering = pdbs.filter((p) => {
    const min = Number(p.spec?.minAvailable ?? 0);
    const match = p.spec?.selector?.matchLabels ?? {};
    return min >= 1 && Object.values(match).some((v) => String(v).includes("aivo-ali-inference"));
  });
  if (!covering.length) issues.push("no-pdb-minavailable-1-over-inference");
  const services = docs.filter((d) => d?.kind === "Service");
  for (const deployment of deployments) {
    const instance = String(
      deployment.metadata?.labels?.["app.kubernetes.io/instance"] ?? deployment.metadata?.name,
    );
    const served = services.some(
      (s) => String(s.spec?.selector?.["app.kubernetes.io/instance"] ?? "") === instance,
    );
    if (!served) issues.push(`${instance}:no-per-replica-service`);
  }
  return issues;
}

/** Closed issue codes for the canary allowlist ConfigMap shape. Pure. */
export function canaryAllowlistIssues(docs) {
  const configMap = docs.find(
    (d) => d?.kind === "ConfigMap" && String(d.metadata?.name) === "aivo-ali-canary-allowlist",
  );
  if (!configMap) return ["canary-allowlist-configmap-missing"];
  const raw = configMap.data?.["cohort.json"];
  if (typeof raw !== "string" || !raw.trim()) return ["canary-allowlist-cohort-json-missing"];
  let cohortDoc;
  try {
    cohortDoc = JSON.parse(raw);
  } catch (err) {
    return [`canary-allowlist-cohort-json-invalid:${String(err.message).slice(0, 80)}`];
  }
  const issues = [];
  if (cohortDoc.schema !== "aivo.canary-cohort/1") issues.push(`canary-schema-unknown:${cohortDoc.schema}`);
  if (cohortDoc.autoWiden !== false) {
    issues.push("canary-auto-widen-not-false: widening must NEVER be automatic");
  }
  if (cohortDoc.widening !== "new-signed-approval-required") {
    issues.push(`canary-widening-path-unknown:${cohortDoc.widening}`);
  }
  const max = cohortDoc.maxCohortTenants;
  if (!Number.isInteger(max) || max < 1 || max > 10) {
    issues.push(`canary-max-cohort-out-of-range:${max}: 1..10`);
  }
  const cohort = cohortDoc.cohortTenants;
  if (!Array.isArray(cohort)) {
    issues.push("canary-cohort-not-a-list");
    return issues;
  }
  if (Number.isInteger(max) && cohort.length > max) {
    issues.push(`canary-cohort-too-large:${cohort.length}>${max}`);
  }
  if (new Set(cohort.map(String)).size !== cohort.length) issues.push("canary-cohort-duplicates");
  for (const entry of cohort) {
    if (typeof entry !== "string" || !TENANT_HASH_RE.test(entry)) {
      issues.push(
        `canary-cohort-entry-not-opaque:${String(entry).slice(0, 24)}: only opaque tenant-boundary hashes — never a wildcard, email, UUID or name`,
      );
    }
  }
  if (typeof cohortDoc.hostedFallbackRoute !== "string" || !cohortDoc.hostedFallbackRoute.trim()) {
    issues.push("canary-hosted-fallback-route-missing");
  }
  if (cohort.length > 0) {
    for (const field of ["candidateDeploymentId", "rollbackDeploymentId"]) {
      if (typeof cohortDoc[field] !== "string" || !cohortDoc[field].trim()) {
        issues.push(`canary-active-cohort-missing:${field}`);
      }
    }
    if (
      typeof cohortDoc.candidateDeploymentId === "string" &&
      cohortDoc.candidateDeploymentId === cohortDoc.rollbackDeploymentId
    ) {
      issues.push("canary-rollback-target-is-the-candidate");
    }
    if (typeof cohortDoc.approvalPayloadSha256 !== "string" || !SHA256_HEX_RE.test(cohortDoc.approvalPayloadSha256)) {
      issues.push("canary-active-cohort-missing:approvalPayloadSha256");
    }
  }
  return issues;
}

/** Closed issue codes for the RunPod deployment SET (entries: {name, config}
 * where name is the path relative to infra/runpod/deployments/). Pure. */
export function runpodTopologyIssues(entries) {
  const issues = [];
  const topLevel = entries.filter((e) => !e.name.includes("/"));
  const benchmarks = entries.filter((e) => e.name.startsWith("benchmarks/"));
  const inference = topLevel.filter((e) => e.config?.workload === "inference");
  const training = topLevel.filter((e) => e.config?.workload === "training");
  if (inference.length < 2) {
    issues.push(`inference-replicas:${inference.length}-lt-2: the topology must survive the loss of one replica`);
  }
  const seen = { name: new Set(), idempotencyKey: new Set(), replicaIndex: new Set() };
  for (const { config } of inference) {
    for (const key of Object.keys(seen)) {
      const value = String(config?.[key]);
      if (seen[key].has(value)) issues.push(`inference-shared-identity:${key}:${value}`);
      seen[key].add(value);
    }
  }
  const dataCenters = inference.map((e) => JSON.stringify(asList(e.config?.dataCenterIds).slice().sort()));
  if (inference.length >= 2 && new Set(dataCenters).size === 1) {
    issues.push(`inference-single-failure-domain:${dataCenters[0]}: replicas share every data center`);
  }
  for (const { name, config } of training) {
    if (Number(config?.maxReplicas) !== 1) {
      issues.push(`training-not-single-replica:${name}: the temporary training Pod is never an HA topology`);
    }
  }
  for (const { name, config } of inference) {
    if (/training/.test(String(config?.name))) {
      issues.push(`inference-repurposes-training-identity:${name}`);
    }
  }
  // ADR 0024 pools live in deployments/dual-model/ and were excluded by the
  // top-level filter above, so the failure-domain and shared-identity rules
  // never reached the four replicas this program actually deploys. Each POOL
  // is its own topology: two replicas, two data centers, distinct identities.
  const pools = new Map();
  for (const entry of entries.filter((e) => e.name.startsWith("dual-model/"))) {
    if (entry.config?.workload !== "inference") continue;
    const pool = String(entry.config?.env?.AIVO_POOL ?? "");
    if (!pool) {
      issues.push(`dual-model-pool-unlabelled:${entry.name}: env.AIVO_POOL identifies the pool`);
      continue;
    }
    if (!pools.has(pool)) pools.set(pool, []);
    pools.get(pool).push(entry);
  }
  for (const [pool, replicas] of [...pools].sort(([a], [b]) => a.localeCompare(b))) {
    if (replicas.length < 2) {
      issues.push(`pool-replicas:${pool}:${replicas.length}-lt-2: the pool must survive the loss of one replica`);
    }
    const poolSeen = { name: new Set(), idempotencyKey: new Set(), replicaIndex: new Set() };
    for (const { config } of replicas) {
      for (const key of Object.keys(poolSeen)) {
        const value = String(config?.[key]);
        if (poolSeen[key].has(value)) issues.push(`pool-shared-identity:${pool}:${key}:${value}`);
        poolSeen[key].add(value);
      }
    }
    const poolDcs = replicas.map((e) => JSON.stringify(asList(e.config?.dataCenterIds).slice().sort()));
    if (replicas.length >= 2 && new Set(poolDcs).size === 1) {
      issues.push(`pool-single-failure-domain:${pool}:${poolDcs[0]}: replicas share every data center`);
    }
    const gpus = new Set(replicas.map((e) => String(e.config?.gpuProfile)));
    for (const gpu of gpus) {
      if (!/80gb/.test(gpu)) issues.push(`pool-gpu-not-80gb-class:${pool}:${gpu}`);
    }
    for (const { name, config } of replicas) {
      if (Number(config?.gpuCount) !== 1) {
        issues.push(`pool-not-one-card-per-pod:${name}:${config?.gpuCount}`);
      }
    }
  }

  const benchProfiles = new Set(benchmarks.map((e) => String(e.config?.gpuProfile)));
  for (const profile of ["rtx-6000-ada-48gb", "l40s-48gb", "a100-pcie-80gb"]) {
    if (!benchProfiles.has(profile)) {
      issues.push(`benchmark-profile-missing:${profile}: the qualification set must cover it`);
    }
  }
  for (const { name, config } of benchmarks) {
    const spend = config?.spendControls ?? {};
    if (spend.hardStopAtCeiling !== true) issues.push(`benchmark-no-hard-stop:${name}`);
    if (!(Number(spend.idleShutdownMinutes) > 0)) issues.push(`benchmark-no-idle-shutdown:${name}`);
    if (!(Number(spend.maxTotalSpendUsd) > 0)) issues.push(`benchmark-no-spend-cap:${name}`);
    if (Number(config?.maxReplicas) !== 1) issues.push(`benchmark-not-single-replica:${name}`);
  }
  return issues;
}

// ---------------------------------------------------------------------------
// F02: placeholder-pin scan for the DEPLOYABLE lane (`--deployable`).
// ---------------------------------------------------------------------------

/** Every {containers, initContainers} spec anywhere in a document (covers
 * Deployment pod templates and CronJob jobTemplates alike). Pure. */
function collectContainerSpecs(node, out) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) collectContainerSpecs(item, out);
    return out;
  }
  for (const key of ["containers", "initContainers"]) {
    for (const container of asList(node[key])) out.push(container);
  }
  for (const value of Object.values(node)) collectContainerSpecs(value, out);
  return out;
}

/** Every string leaf of a JSON value with its dotted path. Pure. */
function jsonLeaves(value, prefix, out) {
  if (typeof value === "string") out.push([prefix, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => jsonLeaves(v, `${prefix}[${i}]`, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) jsonLeaves(v, prefix ? `${prefix}.${k}` : k, out);
  }
  return out;
}

/** HOLD markers inside one ConfigMap value. A value that parses as a JSON
 * document (the embedded aivo.release-target/1 stubs, approval documents) is
 * walked leaf by leaf so the code names the exact field. Pure. */
function configMapValueIssues(name, key, value) {
  const text = String(value ?? "");
  const issues = [];
  let leaves = null;
  if (/^\s*[{[]/.test(text)) {
    try {
      leaves = jsonLeaves(JSON.parse(text), "", []);
    } catch {
      leaves = null;
    }
  }
  for (const [leafPath, leaf] of leaves ?? [["", text]]) {
    const where = leafPath ? `${key}#${leafPath}` : key;
    if (ZERO_DIGEST_RE.test(leaf)) issues.push(`placeholder-binding-digest:${name}:${where}`);
    if (HOLD_MARKER_RE.test(leaf)) issues.push(`placeholder-binding-value:${name}:${where}`);
  }
  return issues;
}

/** Closed issue codes for the repo's HOLD markers over PARSED documents.
 * Pure: no I/O. Empty means every pin in the set is real — the ONLY state
 * in which the apply path may proceed. The codes:
 *   placeholder-image-digest:<workload>:<container>    image @sha256:0{64}
 *   malformed-image-digest:<workload>:<container>      image @sha256:<not 64 hex>
 *   placeholder-binding-digest:<configmap>:<key>       sha256:0{64} in a data value
 *                                                      (<key>#<json.path> when embedded)
 *   placeholder-deployment-id:<configmap>              deploymentId ~ PLACEHOLDER
 *   placeholder-binding-value:<configmap>:<key>        any other HOLD marker in a data value
 *   placeholder-env-value:<workload>:<container>:<ENV> a container env value carrying a marker
 */
export function placeholderPinIssues(docs) {
  const issues = [];
  for (const doc of docs) {
    if (!doc || typeof doc !== "object") continue;
    const name = String(doc.metadata?.name ?? "?");
    if (doc.kind === "ConfigMap") {
      const data = doc.data && typeof doc.data === "object" ? doc.data : {};
      for (const [key, value] of Object.entries(data)) {
        if (key === "deploymentId") {
          if (typeof value === "string" && /placeholder/i.test(value)) {
            issues.push(`placeholder-deployment-id:${name}`);
          }
          continue;
        }
        issues.push(...configMapValueIssues(name, key, value));
      }
      continue;
    }
    for (const container of collectContainerSpecs(doc, [])) {
      const cname = String(container?.name ?? "?");
      const image = String(container?.image ?? "");
      const digest = IMAGE_DIGEST_RE.exec(image);
      if (image.endsWith(`@${PLACEHOLDER_DIGEST}`)) {
        issues.push(`placeholder-image-digest:${name}:${cname}`);
      } else if (digest && !/^[0-9a-f]{64}$/.test(digest[1])) {
        issues.push(`malformed-image-digest:${name}:${cname}`);
      }
      for (const env of asList(container?.env)) {
        const value = env && typeof env === "object" ? env.value : undefined;
        if (typeof value === "string" && (HOLD_MARKER_RE.test(value) || ZERO_DIGEST_RE.test(value))) {
          issues.push(`placeholder-env-value:${name}:${cname}:${String(env.name ?? "?")}`);
        }
      }
    }
  }
  return issues;
}

/** image repository -> signed digest, from the supply-chain record. Pure. */
export function recordedImageDigests(record) {
  const out = new Map();
  for (const key of ["image", "trainingImage", "runtimeProxyImage", "runtimeBalancerImage"]) {
    const entry = record?.[key];
    if (entry && typeof entry.name === "string" && /^sha256:[0-9a-f]{64}$/.test(String(entry.imageDigest ?? ""))) {
      out.set(entry.name, entry.imageDigest);
    }
  }
  return out;
}

/** P10: every non-placeholder digest pin of a record-governed image must be
 * the record's signed digest. Code:
 *   unrecorded-image-digest:<workload>:<container>  (a digest no signed lane recorded)
 * Images the record does not govern are out of scope here (the deployable
 * hold register names them). Pure. */
export function imagePinIssues(docs, recorded) {
  const issues = [];
  for (const doc of docs) {
    if (!doc || typeof doc !== "object" || doc.kind === "ConfigMap") continue;
    const name = String(doc.metadata?.name ?? "?");
    for (const container of collectContainerSpecs(doc, [])) {
      const image = String(container?.image ?? "");
      const at = image.indexOf("@");
      if (at < 0) continue;
      const repository = image.slice(0, at).replace(/:[^/:]+$/, "");
      const digest = image.slice(at + 1);
      if (!recorded.has(repository) || !/^sha256:[0-9a-f]{64}$/.test(digest) || digest === PLACEHOLDER_DIGEST) continue;
      if (digest !== recorded.get(repository)) {
        issues.push(`unrecorded-image-digest:${name}:${String(container?.name ?? "?")}`);
      }
    }
  }
  return issues;
}

function toFindings(issues, file, rule, prefix) {
  return issues.map((issue) => ({
    severity: "P0",
    file,
    rule,
    message: `${prefix} (${issue})`,
  }));
}

// ---------------------------------------------------------------------------
// Self-test.
// ---------------------------------------------------------------------------
function runSelfTest() {
  const problems = [];
  const detail = [];
  const expect = (name, findings, rule) => {
    const rules = new Set(findings.map((f) => f.rule));
    if (rule === null) {
      if (findings.length) problems.push(`${name}: control flagged (${[...rules].join(",")})`);
      else detail.push(`ok  ${name}: control clean`);
    } else if (!rules.has(rule)) {
      problems.push(`${name}: expected ${rule}, got ${[...rules].join(",") || "none"}`);
    } else {
      detail.push(`ok  ${name}: ${rule} detected`);
    }
  };

  expect(
    "unpinned-image",
    scanManifest("x.yaml", "kind: Deployment\n    image: ghcr.io/a/b:latest\n"),
    "MANIFEST-IMAGE-UNPINNED",
  );
  expect(
    "raw-port-service",
    scanManifest("x.yaml", "kind: Service\nspec:\n  ports:\n    - port: 8000\n"),
    "MANIFEST-RAW-RUNTIME-PORT",
  );
  expect(
    "runtime-not-loopback",
    scanManifest(
      "x.yaml",
      "kind: Deployment\n  - name: vllm\n    args:\n      - --host=0.0.0.0\n      - --no-enable-log-requests\n",
    ),
    "MANIFEST-RUNTIME-NOT-LOOPBACK",
  );
  expect(
    "request-logging-removed-flag",
    scanManifest(
      "x.yaml",
      "kind: Deployment\n  - name: vllm\n    args: [--host=127.0.0.1, --disable-log-requests]\n",
    ),
    "MANIFEST-RUNTIME-NOT-LOOPBACK",
  );
  expect(
    "request-logging-enabled",
    scanManifest(
      "x.yaml",
      "kind: Deployment\n  - name: vllm\n    args: [--host=127.0.0.1, --no-enable-log-requests, --enable-log-requests]\n",
    ),
    "MANIFEST-RUNTIME-NOT-LOOPBACK",
  );
  expect(
    "trust-remote-code",
    scanManifest(
      "x.yaml",
      "kind: Deployment\n  - name: vllm\n    args: [--host=127.0.0.1, --no-enable-log-requests, --trust-remote-code]\n",
    ),
    "MANIFEST-RUNTIME-NOT-LOOPBACK",
  );
  expect(
    "writable-cache",
    scanManifest(
      "x.yaml",
      "kind: Deployment\nmetadata:\n  name: aivo-ali-inference-a\n    volumeMounts:\n      - { name: model-cache, mountPath: /models }\n",
    ),
    "MANIFEST-CACHE-WRITABLE",
  );
  expect(
    "clean-service",
    scanManifest("x.yaml", "kind: Service\nspec:\n  ports:\n    - port: 9090\n"),
    null,
  );
  expect(
    "dockerfile-root",
    scanDockerfile("FROM a@sha256:aa\nRUN apt-get install openssh-server\n"),
    "DOCKERFILE-POSTURE",
  );
  expect(
    "dockerfile-clean",
    scanDockerfile("FROM a@sha256:aa\nUSER 10001:10001\n"),
    null,
  );

  // Structural security scan (anchors resolved): a planted root container.
  const hardenedPod = (mutate = "") =>
    "apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: x\nspec:\n  template:\n    metadata:\n      labels: { app: x }\n    spec:\n      automountServiceAccountToken: false\n      securityContext: &sc { runAsNonRoot: true, seccompProfile: { type: RuntimeDefault } }\n      containers:\n        - name: c\n          image: ghcr.io/a/b@sha256:" +
    "0".repeat(64) +
    "\n          securityContext: &h { allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: [ALL] } }\n          resources: { requests: { cpu: 1m, memory: 1Mi }, limits: { cpu: 1m, memory: 1Mi } }\n" +
    mutate;
  expect("sec-clean-anchors", scanManifestSecurity("x.yaml", hardenedPod()), null);
  expect(
    "sec-alias-root",
    scanManifestSecurity("x.yaml", hardenedPod("        - name: d\n          image: ghcr.io/a/b@sha256:" + "0".repeat(64) + "\n          securityContext: { allowPrivilegeEscalation: true, readOnlyRootFilesystem: true, capabilities: { drop: [ALL] } }\n          resources: { requests: { cpu: 1m, memory: 1Mi }, limits: { cpu: 1m, memory: 1Mi } }\n")),
    "SEC-PRIVILEGE-ESCALATION",
  );
  expect("sec-unparseable", scanManifestSecurity("x.yaml", "a: &x\n  b: 1\nc:\n  <<: *x\n"), "MANIFEST-UNPARSEABLE");

  // CC-10: startup-gate wiring — planted defects vs the wired control (the
  // runbook §11.1 delta, replica a).
  const wiredGate = (mutate = (s) => s) =>
    mutate(
      "apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: aivo-ali-inference-a\nspec:\n  template:\n    spec:\n      initContainers:\n        - name: startup-validation\n          command: [python3, -m, startup_validation]\n          args:\n            - --snapshot-dir=/models/current\n            - --weights-digest=$(AIVO_MODEL_SNAPSHOT_DIGEST)\n            - --manifest-digest=$(AIVO_MODEL_MANIFEST_DIGEST)\n            - --snapshot-document=/etc/aivo/snapshot.approved.json\n            - --required-approval-state=approved_for_adaptation\n            - --phase=static\n          env:\n            - name: AIVO_MODEL_MANIFEST_DIGEST\n              valueFrom: { configMapKeyRef: { name: aivo-ali-binding-a, key: manifestDigest } }\n          volumeMounts:\n            - { name: model-cache, mountPath: /models, readOnly: true }\n            - { name: snapshot-approval, mountPath: /etc/aivo, readOnly: true }\n      volumes:\n        - name: snapshot-approval\n          configMap:\n            name: aivo-ali-snapshot-approval-a\n            items: [{ key: snapshot.approved.json, path: snapshot.approved.json }]\n",
    );
  expect("startup-gate-wired-control", scanStartupGateWiring("x.yaml", wiredGate()), null);
  // The recommended planted case: an init container that passes only the pre-CC-10 argument set.
  expect(
    "startup-gate-unwired",
    scanStartupGateWiring(
      "x.yaml",
      "kind: Deployment\nmetadata:\n  name: x\nspec:\n  template:\n    spec:\n      initContainers:\n        - name: startup-validation\n          command: [python3, -m, startup_validation]\n          args: [--snapshot-dir=/models/current, --weights-digest=$(X)]\n",
    ),
    "STARTUP-GATE-UNWIRED",
  );
  expect(
    "startup-gate-wrong-state",
    scanStartupGateWiring("x.yaml", wiredGate((s) => s.replace("=approved_for_adaptation", "=acquired"))),
    "STARTUP-GATE-UNWIRED",
  );
  expect(
    "startup-gate-phase-missing",
    scanStartupGateWiring("x.yaml", wiredGate((s) => s.replace("            - --phase=static\n", ""))),
    "STARTUP-GATE-UNWIRED",
  );
  expect(
    "startup-gate-phase-not-static",
    scanStartupGateWiring("x.yaml", wiredGate((s) => s.replace("--phase=static", "--phase=all"))),
    "STARTUP-GATE-UNWIRED",
  );
  expect(
    "startup-gate-doc-inside-mirror",
    scanStartupGateWiring("x.yaml", wiredGate((s) => s.replace("/etc/aivo/snapshot.approved.json", "/models/current/snapshot.approved.json"))),
    "STARTUP-GATE-UNWIRED",
  );
  expect(
    "startup-gate-mount-writable",
    scanStartupGateWiring("x.yaml", wiredGate((s) => s.replace("mountPath: /etc/aivo, readOnly: true", "mountPath: /etc/aivo"))),
    "STARTUP-GATE-UNWIRED",
  );
  expect(
    "startup-gate-volume-emptydir",
    scanStartupGateWiring("x.yaml", wiredGate((s) => s.replace("          configMap:\n            name: aivo-ali-snapshot-approval-a\n            items: [{ key: snapshot.approved.json, path: snapshot.approved.json }]\n", "          emptyDir: {}\n"))),
    "STARTUP-GATE-UNWIRED",
  );
  expect(
    "startup-gate-digest-env-undefined",
    scanStartupGateWiring("x.yaml", wiredGate((s) => s.replace("$(AIVO_MODEL_MANIFEST_DIGEST)", "$(UNDEFINED_ENV)"))),
    "STARTUP-GATE-UNWIRED",
  );

  // RunPod posture.
  const runpod = (over = {}) => ({
    name: "aivo-ali-inference-a",
    workload: "inference",
    cloudType: "SECURE_CLOUD",
    gpuCount: 1,
    imageDigest: null,
    modelSnapshotDigest: null,
    adapterDigests: [],
    volumeReadOnly: true,
    ports: [],
    secretRefs: [{ envVar: "AIVO_RUNTIME_PROXY_TOKEN", secretName: "AIVO_RUNTIME_PROXY_TOKEN" }],
    env: { AIVO_RUNTIME_EGRESS_DISABLED: "1", VLLM_ALLOW_RUNTIME_LORA_UPDATING: "0" },
    ...over,
  });
  expect("runpod-clean", scanRunPodDeployment("x.json", runpod()), null);
  expect("runpod-public-port", scanRunPodDeployment("x.json", runpod({ ports: [8000] })), "RUNPOD-POSTURE");
  expect("runpod-community-cloud", scanRunPodDeployment("x.json", runpod({ cloudType: "COMMUNITY_CLOUD" })), "RUNPOD-POSTURE");
  expect("runpod-writable-cache", scanRunPodDeployment("x.json", runpod({ volumeReadOnly: false })), "RUNPOD-POSTURE");
  expect("runpod-egress-enabled", scanRunPodDeployment("x.json", runpod({ env: { VLLM_ALLOW_RUNTIME_LORA_UPDATING: "0" } })), "RUNPOD-POSTURE");
  expect("runpod-tag-image", scanRunPodDeployment("x.json", runpod({ imageDigest: "ghcr.io/a/b:latest" })), "RUNPOD-POSTURE");
  expect("runpod-inline-secret", scanRunPodDeployment("x.json", runpod({ env: { AIVO_RUNTIME_EGRESS_DISABLED: "1", VLLM_ALLOW_RUNTIME_LORA_UPDATING: "0", RUNPOD_API_KEY: "rpa_" + "A".repeat(20) } })), "RUNPOD-POSTURE");
  expect("runpod-secret-value-in-ref", scanRunPodDeployment("x.json", runpod({ secretRefs: [{ envVar: "X", secretName: "X", value: "s" }] })), "RUNPOD-POSTURE");

  // CC-36: serving topology, canary allowlist, RunPod topology — planted
  // defects vs clean controls, over PARSED document fixtures.
  const expectIssues = (name, issues, marker) => {
    if (marker === null) {
      if (issues.length) problems.push(`${name}: control flagged (${issues.join(",")})`);
      else detail.push(`ok  ${name}: control clean`);
    } else if (!issues.some((i) => String(i).includes(marker))) {
      problems.push(`${name}: expected ${marker}, got ${issues.join(",") || "none"}`);
    } else {
      detail.push(`ok  ${name}: ${marker} detected`);
    }
  };
  const replicaDeployment = (letter, mutate = (d) => d) =>
    mutate({
      kind: "Deployment",
      metadata: {
        name: `aivo-ali-inference-${letter}`,
        labels: {
          "app.kubernetes.io/instance": `aivo-ali-inference-${letter}`,
          "aivo.dev/replica": letter,
        },
      },
      spec: {
        template: {
          spec: {
            terminationGracePeriodSeconds: 120,
            // EVERY replica declares it — the rule is enforced at the
            // scheduling time of the pod that declares it.
            affinity: {
              podAntiAffinity: {
                requiredDuringSchedulingIgnoredDuringExecution: [
                  { topologyKey: "kubernetes.io/hostname" },
                ],
              },
            },
            initContainers: [
              {
                name: "startup-validation",
                env: [
                  { name: "X", valueFrom: { configMapKeyRef: { name: `aivo-ali-binding-${letter}`, key: "k" } } },
                ],
              },
            ],
            containers: [{ name: "vllm", lifecycle: { preStop: { exec: {} } } }],
            volumes: [{ name: "snapshot-approval", configMap: { name: `aivo-ali-snapshot-approval-${letter}` } }],
          },
        },
      },
    });
  const replicaService = (letter) => ({
    kind: "Service",
    metadata: { name: `aivo-ali-inference-${letter}` },
    spec: { selector: { "app.kubernetes.io/instance": `aivo-ali-inference-${letter}` } },
  });
  const pdb = {
    kind: "PodDisruptionBudget",
    spec: { minAvailable: 1, selector: { matchLabels: { "app.kubernetes.io/name": "aivo-ali-inference" } } },
  };
  const topologyControl = [replicaDeployment("a"), replicaDeployment("b"), replicaService("a"), replicaService("b"), pdb];
  expectIssues("topology-control", servingTopologyIssues(topologyControl), null);
  expectIssues("topology-one-replica", servingTopologyIssues([replicaDeployment("a"), replicaService("a"), pdb]), "-lt-2");
  expectIssues(
    "topology-shared-binding",
    servingTopologyIssues([
      replicaDeployment("a"),
      replicaDeployment("b", (d) => {
        d.spec.template.spec.initContainers[0].env[0].valueFrom.configMapKeyRef.name = "aivo-ali-binding-a";
        return d;
      }),
      replicaService("a"),
      replicaService("b"),
      pdb,
    ]),
    "shared-binding-configmap",
  );
  expectIssues(
    "topology-no-anti-affinity",
    servingTopologyIssues([
      replicaDeployment("a"),
      replicaDeployment("b", (d) => {
        delete d.spec.template.spec.affinity;
        return d;
      }),
      replicaService("a"),
      replicaService("b"),
      pdb,
    ]),
    "no-required-pod-anti-affinity",
  );
  expectIssues(
    "topology-no-pdb",
    servingTopologyIssues([replicaDeployment("a"), replicaDeployment("b"), replicaService("a"), replicaService("b")]),
    "no-pdb-minavailable",
  );
  expectIssues(
    "topology-no-drain",
    servingTopologyIssues([
      replicaDeployment("a", (d) => {
        delete d.spec.template.spec.containers[0].lifecycle;
        return d;
      }),
      replicaDeployment("b"),
      replicaService("a"),
      replicaService("b"),
      pdb,
    ]),
    "vllm-no-prestop-drain",
  );
  const cohortConfigMap = (cohort = {}) => [
    {
      kind: "ConfigMap",
      metadata: { name: "aivo-ali-canary-allowlist" },
      data: {
        "cohort.json": JSON.stringify({
          schema: "aivo.canary-cohort/1",
          modelId: "aivo-educore",
          cohortTenants: [],
          maxCohortTenants: 5,
          autoWiden: false,
          widening: "new-signed-approval-required",
          candidateDeploymentId: null,
          rollbackDeploymentId: null,
          hostedFallbackRoute: "ai-svc:hosted-cascade",
          approvalPayloadSha256: null,
          ...cohort,
        }),
      },
    },
  ];
  expectIssues("canary-control-empty", canaryAllowlistIssues(cohortConfigMap()), null);
  expectIssues(
    "canary-control-active",
    canaryAllowlistIssues(
      cohortConfigMap({
        cohortTenants: ["ab".repeat(16)],
        candidateDeploymentId: "dep-c",
        rollbackDeploymentId: "dep-p",
        approvalPayloadSha256: "0".repeat(64),
      }),
    ),
    null,
  );
  expectIssues("canary-missing", canaryAllowlistIssues([]), "canary-allowlist-configmap-missing");
  expectIssues("canary-wildcard", canaryAllowlistIssues(cohortConfigMap({ cohortTenants: ["*"] , candidateDeploymentId: "c", rollbackDeploymentId: "p", approvalPayloadSha256: "0".repeat(64) })), "canary-cohort-entry-not-opaque");
  expectIssues("canary-auto-widen", canaryAllowlistIssues(cohortConfigMap({ autoWiden: true })), "canary-auto-widen-not-false");
  expectIssues("canary-oversized", canaryAllowlistIssues(cohortConfigMap({ maxCohortTenants: 50 })), "canary-max-cohort-out-of-range");
  expectIssues(
    "canary-active-without-rollback",
    canaryAllowlistIssues(cohortConfigMap({ cohortTenants: ["ab".repeat(16)], candidateDeploymentId: "c", approvalPayloadSha256: "0".repeat(64) })),
    "canary-active-cohort-missing:rollbackDeploymentId",
  );
  const runpodEntry = (name, over = {}) => ({
    name,
    config: {
      name: name.replace(/^benchmarks\//, "").replace(/\.json$/, ""),
      workload: "inference",
      maxReplicas: 2,
      replicaIndex: 0,
      idempotencyKey: `${name}-v1`,
      dataCenterIds: ["US-KS-2"],
      gpuProfile: "rtx-6000-ada-48gb",
      ...over,
    },
  });
  const runpodControl = [
    runpodEntry("a.json", { dataCenterIds: ["US-KS-2"] }),
    runpodEntry("b.json", { replicaIndex: 1, idempotencyKey: "b-v1", dataCenterIds: ["US-TX-3"], gpuProfile: "l40s-48gb" }),
    runpodEntry("t.json", { workload: "training", maxReplicas: 1, gpuProfile: "a100-pcie-80gb" }),
    runpodEntry("benchmarks/r.json", { maxReplicas: 1, spendControls: { hardStopAtCeiling: true, idleShutdownMinutes: 20, maxTotalSpendUsd: 10 } }),
    runpodEntry("benchmarks/l.json", { maxReplicas: 1, gpuProfile: "l40s-48gb", spendControls: { hardStopAtCeiling: true, idleShutdownMinutes: 20, maxTotalSpendUsd: 10 } }),
    runpodEntry("benchmarks/a.json", { maxReplicas: 1, gpuProfile: "a100-pcie-80gb", spendControls: { hardStopAtCeiling: true, idleShutdownMinutes: 20, maxTotalSpendUsd: 25 } }),
  ];
  expectIssues("runpod-topology-control", runpodTopologyIssues(runpodControl), null);
  expectIssues("runpod-topology-one-replica", runpodTopologyIssues(runpodControl.slice(1)), "-lt-2");
  expectIssues(
    "runpod-topology-shared-dc",
    runpodTopologyIssues([runpodControl[0], runpodEntry("b.json", { replicaIndex: 1, idempotencyKey: "b-v1", dataCenterIds: ["US-KS-2"] }), ...runpodControl.slice(2)]),
    "inference-single-failure-domain",
  );
  expectIssues(
    "runpod-topology-training-ha",
    runpodTopologyIssues(runpodControl.map((e) => (e.name === "t.json" ? { ...e, config: { ...e.config, maxReplicas: 2 } } : e))),
    "training-not-single-replica",
  );
  expectIssues(
    "runpod-topology-benchmark-missing",
    runpodTopologyIssues(runpodControl.filter((e) => e.name !== "benchmarks/a.json")),
    "benchmark-profile-missing:a100-pcie-80gb",
  );
  expectIssues(
    "runpod-topology-benchmark-no-caps",
    runpodTopologyIssues(runpodControl.map((e) => (e.name === "benchmarks/r.json" ? { ...e, config: { ...e.config, spendControls: {} } } : e))),
    "benchmark-no-hard-stop",
  );
  // ADR 0024 pools: each pool is its own two-domain topology.
  const poolEntry = (name, pool, over = {}) =>
    runpodEntry(`dual-model/${name}.json`, {
      gpuProfile: "a100-pcie-80gb",
      gpuCount: 1,
      env: { AIVO_POOL: pool },
      ...over,
    });
  const poolControl = [
    ...runpodControl,
    poolEntry("tutor-a", "default-tutoring", { dataCenterIds: ["US-KS-2"], idempotencyKey: "ta-v1" }),
    poolEntry("tutor-b", "default-tutoring", { dataCenterIds: ["US-TX-3"], replicaIndex: 1, idempotencyKey: "tb-v1" }),
    poolEntry("reasoner-a", "advanced-reasoning", { dataCenterIds: ["US-KS-2"], idempotencyKey: "ra-v1" }),
    poolEntry("reasoner-b", "advanced-reasoning", { dataCenterIds: ["US-TX-3"], replicaIndex: 1, idempotencyKey: "rb-v1" }),
  ];
  expectIssues("runpod-pool-control", runpodTopologyIssues(poolControl), null);
  expectIssues(
    "runpod-pool-single-domain",
    runpodTopologyIssues(poolControl.map((e) => (e.name === "dual-model/tutor-b.json" ? { ...e, config: { ...e.config, dataCenterIds: ["US-KS-2"] } } : e))),
    "pool-single-failure-domain:default-tutoring",
  );
  expectIssues(
    "runpod-pool-one-replica",
    runpodTopologyIssues(poolControl.filter((e) => e.name !== "dual-model/reasoner-b.json")),
    "pool-replicas:advanced-reasoning:1-lt-2",
  );
  expectIssues(
    "runpod-pool-shared-replica-index",
    runpodTopologyIssues(poolControl.map((e) => (e.name === "dual-model/tutor-b.json" ? { ...e, config: { ...e.config, replicaIndex: 0 } } : e))),
    "pool-shared-identity:default-tutoring:replicaIndex",
  );
  expectIssues(
    "runpod-pool-small-gpu",
    runpodTopologyIssues(poolControl.map((e) => (e.name === "dual-model/tutor-a.json" ? { ...e, config: { ...e.config, gpuProfile: "l40s-48gb" } } : e))),
    "pool-gpu-not-80gb-class:default-tutoring",
  );
  expectIssues(
    "runpod-pool-two-cards",
    runpodTopologyIssues(poolControl.map((e) => (e.name === "dual-model/reasoner-a.json" ? { ...e, config: { ...e.config, gpuCount: 2 } } : e))),
    "pool-not-one-card-per-pod",
  );
  expectIssues(
    "runpod-pool-unlabelled",
    runpodTopologyIssues(poolControl.map((e) => (e.name === "dual-model/tutor-a.json" ? { ...e, config: { ...e.config, env: {} } } : e))),
    "dual-model-pool-unlabelled",
  );

  // F02: placeholder pins in the deployable lane — planted HOLD markers vs a
  // fully-pinned control (real-shaped digests, real-shaped deploymentId).
  const realDigest = "sha256:" + "d524b5ed".padEnd(64, "a");
  const deployableControl = [
    {
      kind: "Deployment",
      metadata: { name: "aivo-ali-inference-tutor-a" },
      spec: {
        template: {
          spec: {
            initContainers: [{ name: "startup-validation", image: `ghcr.io/a/b@${realDigest}` }],
            containers: [
              { name: "vllm", image: `ghcr.io/a/vllm@${realDigest}` },
              { name: "runtime-proxy", image: `ghcr.io/a/proxy@${realDigest}` },
            ],
          },
        },
      },
    },
    {
      kind: "CronJob",
      metadata: { name: "aivo-model-cache-sync" },
      spec: {
        jobTemplate: {
          spec: { template: { spec: { containers: [{ name: "sync", image: `ghcr.io/a/sync@${realDigest}` }] } } },
        },
      },
    },
    {
      kind: "ConfigMap",
      metadata: { name: "aivo-ali-binding-tutor-a" },
      data: {
        deploymentId: "dep-aivo-tutor-2026-09-20-shadow-01",
        imageDigest: realDigest,
        modelSnapshotDigest: realDigest,
        manifestDigest: realDigest,
        snapshotPath: "snapshots/qwen3.5-35b-a3b-fp8/9d1823d2",
        "release-target.json": JSON.stringify({
          kind: "aivo.release-target/1",
          image: { repository: "ghcr.io/a/vllm", digest: realDigest },
          modelVersion: "9d1823d2dee688a6b25e77009dc727688c44936e",
          digests: { weights: realDigest, tokenizer: realDigest, manifest: realDigest, bundle: null },
          gpu: { dataCenterId: "US-KS-2" },
          sourceSha: "125545ab2036017d4d0741a12b815b3be4b47211",
          deploymentId: "dep-aivo-tutor-2026-09-20-shadow-01",
        }),
      },
    },
  ];
  expectIssues("deployable-control-clean", placeholderPinIssues(deployableControl), null);
  // P10: markers the flat-key scan used to miss.
  const mutateConfigMap = (mutate) =>
    deployableControl.map((d) => (d.kind === "ConfigMap" ? { ...d, data: mutate({ ...d.data }) } : d));
  const mutateEmbedded = (mutate) =>
    mutateConfigMap((data) => {
      const doc = JSON.parse(data["release-target.json"]);
      mutate(doc);
      return { ...data, "release-target.json": JSON.stringify(doc) };
    });
  expectIssues(
    "deployable-embedded-set-me",
    placeholderPinIssues(
      mutateEmbedded((doc) => {
        doc.modelVersion = "<set-me:modelVersion — the registered binding's version>";
      }),
    ),
    "placeholder-binding-value:aivo-ali-binding-tutor-a:release-target.json#modelVersion",
  );
  expectIssues(
    "deployable-embedded-zero-digest",
    placeholderPinIssues(
      mutateEmbedded((doc) => {
        doc.digests.weights = PLACEHOLDER_DIGEST;
      }),
    ),
    "placeholder-binding-digest:aivo-ali-binding-tutor-a:release-target.json#digests.weights",
  );
  expectIssues(
    "deployable-snapshot-path-placeholder",
    placeholderPinIssues(mutateConfigMap((data) => ({ ...data, snapshotPath: "snapshots/aivo-educore/PLACEHOLDER" }))),
    "placeholder-binding-value:aivo-ali-binding-tutor-a:snapshotPath",
  );
  const mutateContainer = (mutate) =>
    deployableControl.map((d) =>
      d.kind === "Deployment"
        ? {
            ...d,
            spec: {
              template: {
                spec: {
                  ...d.spec.template.spec,
                  containers: d.spec.template.spec.containers.map((c) => (c.name === "vllm" ? mutate({ ...c }) : c)),
                },
              },
            },
          }
        : d,
    );
  expectIssues(
    "deployable-malformed-image-digest",
    placeholderPinIssues(
      mutateContainer((c) => ({ ...c, image: "ghcr.io/artpromedia/aivo-ml-runner@sha256:REPLACE_WITH_SIGNED_RUNNER_IMAGE_DIGEST" })),
    ),
    "malformed-image-digest:aivo-ali-inference-tutor-a:vllm",
  );
  expectIssues(
    "deployable-env-marker",
    placeholderPinIssues(mutateContainer((c) => ({ ...c, env: [{ name: "AIVO_EXPECTED_STAGE", value: "<set-me:stage>" }] }))),
    "placeholder-env-value:aivo-ali-inference-tutor-a:vllm:AIVO_EXPECTED_STAGE",
  );
  // P10: image pins must be the supply-chain record's signed digests.
  const recordedControl = new Map([
    ["ghcr.io/a/b", realDigest],
    ["ghcr.io/a/vllm", realDigest],
    ["ghcr.io/a/proxy", realDigest],
  ]);
  expectIssues("image-pin-control-clean", imagePinIssues(deployableControl, recordedControl), null);
  expectIssues(
    "image-pin-unrecorded-digest",
    imagePinIssues(
      mutateContainer((c) => ({ ...c, image: `ghcr.io/a/vllm@sha256:${"b".repeat(64)}` })),
      recordedControl,
    ),
    "unrecorded-image-digest:aivo-ali-inference-tutor-a:vllm",
  );
  expectIssues(
    "image-pin-zero-digest-is-a-hold-not-drift",
    imagePinIssues(
      mutateContainer((c) => ({ ...c, image: `ghcr.io/a/vllm@${PLACEHOLDER_DIGEST}` })),
      recordedControl,
    ),
    null,
  );
  expectIssues(
    "image-pin-tagged-and-digested",
    imagePinIssues(
      mutateContainer((c) => ({ ...c, image: `ghcr.io/a/vllm:v0.29.0@sha256:${"c".repeat(64)}` })),
      recordedControl,
    ),
    "unrecorded-image-digest:aivo-ali-inference-tutor-a:vllm",
  );
  expectIssues(
    "deployable-placeholder-proxy-image",
    placeholderPinIssues(
      deployableControl.map((d) =>
        d.kind === "Deployment"
          ? {
              ...d,
              spec: {
                template: {
                  spec: {
                    ...d.spec.template.spec,
                    containers: d.spec.template.spec.containers.map((c) =>
                      c.name === "runtime-proxy" ? { ...c, image: `ghcr.io/artpromedia/aivo-runtime-proxy@${PLACEHOLDER_DIGEST}` } : c,
                    ),
                  },
                },
              },
            }
          : d,
      ),
    ),
    "placeholder-image-digest:aivo-ali-inference-tutor-a:runtime-proxy",
  );
  expectIssues(
    "deployable-placeholder-cronjob-image",
    placeholderPinIssues(
      deployableControl.map((d) =>
        d.kind === "CronJob"
          ? { ...d, spec: { jobTemplate: { spec: { template: { spec: { containers: [{ name: "sync", image: `ghcr.io/a/sync@${PLACEHOLDER_DIGEST}` }] } } } } } }
          : d,
      ),
    ),
    "placeholder-image-digest:aivo-model-cache-sync:sync",
  );
  expectIssues(
    "deployable-placeholder-binding-digest",
    placeholderPinIssues(
      deployableControl.map((d) =>
        d.kind === "ConfigMap" ? { ...d, data: { ...d.data, manifestDigest: PLACEHOLDER_DIGEST } } : d,
      ),
    ),
    "placeholder-binding-digest:aivo-ali-binding-tutor-a:manifestDigest",
  );
  expectIssues(
    "deployable-placeholder-deployment-id",
    placeholderPinIssues(
      deployableControl.map((d) =>
        d.kind === "ConfigMap" ? { ...d, data: { ...d.data, deploymentId: "dep-aivo-tutor-PLACEHOLDER-shadow" } } : d,
      ),
    ),
    "placeholder-deployment-id:aivo-ali-binding-tutor-a",
  );

  return { ok: problems.length === 0, problems, detail };
}

// ---------------------------------------------------------------------------
function writeFindings(findings) {
  const doc = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: findings.sort((a, b) => (a.file + a.rule).localeCompare(b.file + b.rule)),
    summary: { total: findings.length },
  };
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n", "utf8");
  return doc;
}

function main() {
  const self = runSelfTest();
  if (SELF_TEST_ONLY) {
    for (const line of self.detail) console.log(`[self-test] ${line}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    console.log(self.ok ? "self-test PASS" : `self-test FAIL: ${self.problems.length}`);
    process.exit(self.ok ? 0 : 1);
  }

  const findings = [];
  if (!self.ok) {
    for (const p of self.problems) {
      findings.push({
        severity: "P0",
        file: "scripts/ci/check-model-serving-manifests.mjs",
        rule: "SELF-TEST",
        message: `detector broken, gate fails closed: ${p}`,
      });
    }
  }

  let manifestCount = 0;
  let sawDefaultDeny = false;
  let runpodCount = 0;
  const allParsedDocs = [];
  const conformanceDocs = [];
  for (const full of listManifests()) {
    const name = path.relative(MANIFEST_DIR, full);
    const text = fs.readFileSync(full, "utf8");
    for (const doc of splitDocuments(text)) {
      manifestCount += 1;
      if (/kind:\s*NetworkPolicy/.test(doc) && /name:\s*default-deny-all/.test(doc)) {
        sawDefaultDeny = true;
      }
      findings.push(...scanManifest(name, doc));
    }
    // CC-10: structural security fields on the parsed documents (aliases resolved).
    findings.push(...scanManifestSecurity(`infra/k8s/model-serving/${name}`, text));
    // CC-10: the startup gate's approval inputs on every startup-validation init container.
    findings.push(...scanStartupGateWiring(`infra/k8s/model-serving/${name}`, text));
    // CC-36: collect the base's parsed documents for the topology + canary
    // allowlist assertions (an unparseable file is already a finding above;
    // conformance/ is the on-demand test job, not part of the deploy set).
    try {
      (name.startsWith("conformance") ? conformanceDocs : allParsedDocs).push(...parseYamlDocuments(text));
    } catch {
      /* MANIFEST-UNPARSEABLE already reported by scanManifestSecurity */
    }
  }
  // P10: a record-governed image pinned to a digest the signed lanes never
  // produced is a contradiction in EVERY lane (the zero digest stays a HOLD).
  let recordedImages = new Map();
  try {
    recordedImages = recordedImageDigests(JSON.parse(fs.readFileSync(SUPPLY_CHAIN_RECORD, "utf8")));
  } catch (err) {
    findings.push({
      severity: "P0",
      file: "infra/k8s/model-serving/supply-chain-record.json",
      rule: "IMAGE-PIN-UNRECORDED",
      message: `supply-chain record unreadable, image pins cannot be proven: ${String(err.message).slice(0, 120)}`,
    });
  }
  findings.push(
    ...toFindings(
      imagePinIssues([...allParsedDocs, ...conformanceDocs], recordedImages),
      "infra/k8s/model-serving/",
      "IMAGE-PIN-UNRECORDED",
      "image pinned to a digest the supply-chain record does not name",
    ),
  );
  if (manifestCount > 0) {
    // CC-36: two-replica/failure-domain invariants + canary allowlist shape.
    findings.push(
      ...toFindings(
        servingTopologyIssues(allParsedDocs),
        "infra/k8s/model-serving/",
        "SERVING-TOPOLOGY",
        "two-replica/failure-domain invariant broken",
      ),
    );
    // F02: the deployable lane only — the committed HOLD placeholders are
    // deliberate (dual-model-pools.yaml header, MODEL_PROGRAM_TRUTH.json),
    // so the default audit lane stays green; the operator APPLY path runs
    // `--deployable` and is refused while any pin is a HOLD marker.
    if (DEPLOYABLE) {
      findings.push(
        ...toFindings(
          placeholderPinIssues(allParsedDocs),
          "infra/k8s/model-serving/",
          "BINDING-PLACEHOLDER-HELD",
          "deploy set still carries a HOLD placeholder — only a signed build / real ADR 0018 binding resolves it",
        ),
      );
    }
    findings.push(
      ...toFindings(
        canaryAllowlistIssues(allParsedDocs),
        "infra/k8s/model-serving/canary-allowlist.yaml",
        "CANARY-ALLOWLIST",
        "canary allowlist shape violated",
      ),
    );
  }
  const runpodEntries = [];
  if (fs.existsSync(RUNPOD_DIR)) {
    // CC-36: benchmarks/ (and any future subdirectory) is scanned too — a
    // record outside the top level gets the SAME posture rules.
    const walkRunPod = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walkRunPod(full);
        else if (entry.name.endsWith(".json")) {
          const name = path.relative(RUNPOD_DIR, full).split(path.sep).join("/");
          runpodCount += 1;
          let config;
          try {
            config = JSON.parse(fs.readFileSync(full, "utf8"));
          } catch (err) {
            findings.push({ severity: "P0", file: `infra/runpod/deployments/${name}`, rule: "RUNPOD-POSTURE", message: `invalid JSON: ${err.message}` });
            continue;
          }
          runpodEntries.push({ name, config });
          findings.push(...scanRunPodDeployment(name, config));
        }
      }
    };
    walkRunPod(RUNPOD_DIR);
  }
  if (runpodCount === 0) {
    findings.push({ severity: "P0", file: "infra/runpod/deployments/", rule: "RUNPOD-POSTURE", message: "no RunPod deployment configs found to check" });
  } else {
    // CC-36: the deployment SET (topology + benchmark coverage) assertions.
    findings.push(
      ...toFindings(
        runpodTopologyIssues(runpodEntries),
        "infra/runpod/deployments/",
        "RUNPOD-TOPOLOGY",
        "RunPod topology invariant broken",
      ),
    );
  }
  if (manifestCount > 0 && !sawDefaultDeny) {
    findings.push({
      severity: "P0",
      file: "infra/k8s/model-serving/",
      rule: "MANIFEST-NO-DEFAULT-DENY",
      message: "no default-deny-all NetworkPolicy in the serving namespace",
    });
  }
  if (fs.existsSync(DOCKERFILE)) {
    findings.push(...scanDockerfile(fs.readFileSync(DOCKERFILE, "utf8")));
  }

  const doc = writeFindings(findings);
  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(doc, null, 2) + "\n");
  } else {
    console.log(`${SCRIPT_NAME} — self-test ${self.ok ? "passed" : "FAILED"}; ${manifestCount} manifests, ${runpodCount} RunPod configs`);
    for (const f of doc.findings) console.log(`[${f.severity}] ${f.file} (${f.rule}) ${f.message}`);
    console.log(`${doc.findings.length === 0 ? "PASS" : "FAIL"}: total=${doc.summary.total}`);
  }
  process.exit(doc.findings.length > 0 ? 1 : 0);
}

// Import-safe (P10: scripts/ci/check-deployable-hold-markers.mjs reuses the
// pure detectors); executable as the CI / apply-time gate.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main();
}

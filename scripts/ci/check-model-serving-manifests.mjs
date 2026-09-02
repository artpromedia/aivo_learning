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
 *   RUNPOD-POSTURE              (CC-10) infra/runpod/deployments/*.json: no
 *                               exposed ports, SECURE_CLOUD only, inference
 *                               replicas read-only cache + runtime egress
 *                               disabled + dynamic LoRA off, digests null or
 *                               sha256 (never a tag), secrets by NAME only.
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

const RAW_RUNTIME_PORT = 8000;
const PROXY_PORT = 9090;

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
    if (!/--disable-log-requests/.test(doc)) {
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
  if (kind === "Deployment" && /name:\s*aivo-ali-inference-[ab]\b/.test(doc)) {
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
      "kind: Deployment\n  - name: vllm\n    args:\n      - --host=0.0.0.0\n      - --disable-log-requests\n",
    ),
    "MANIFEST-RUNTIME-NOT-LOOPBACK",
  );
  expect(
    "trust-remote-code",
    scanManifest(
      "x.yaml",
      "kind: Deployment\n  - name: vllm\n    args: [--host=127.0.0.1, --disable-log-requests, --trust-remote-code]\n",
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
      "apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: aivo-ali-inference-a\nspec:\n  template:\n    spec:\n      initContainers:\n        - name: startup-validation\n          command: [python3, -m, startup_validation]\n          args:\n            - --snapshot-dir=/models/current\n            - --weights-digest=$(AIVO_MODEL_SNAPSHOT_DIGEST)\n            - --manifest-digest=$(AIVO_MODEL_MANIFEST_DIGEST)\n            - --snapshot-document=/etc/aivo/snapshot.approved.json\n            - --required-approval-state=approved_for_adaptation\n          env:\n            - name: AIVO_MODEL_MANIFEST_DIGEST\n              valueFrom: { configMapKeyRef: { name: aivo-ali-binding-a, key: manifestDigest } }\n          volumeMounts:\n            - { name: model-cache, mountPath: /models, readOnly: true }\n            - { name: snapshot-approval, mountPath: /etc/aivo, readOnly: true }\n      volumes:\n        - name: snapshot-approval\n          configMap:\n            name: aivo-ali-snapshot-approval-a\n            items: [{ key: snapshot.approved.json, path: snapshot.approved.json }]\n",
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
  }
  if (fs.existsSync(RUNPOD_DIR)) {
    for (const name of fs.readdirSync(RUNPOD_DIR).filter((f) => f.endsWith(".json")).sort()) {
      runpodCount += 1;
      let config;
      try {
        config = JSON.parse(fs.readFileSync(path.join(RUNPOD_DIR, name), "utf8"));
      } catch (err) {
        findings.push({ severity: "P0", file: `infra/runpod/deployments/${name}`, rule: "RUNPOD-POSTURE", message: `invalid JSON: ${err.message}` });
        continue;
      }
      findings.push(...scanRunPodDeployment(name, config));
    }
  }
  if (runpodCount === 0) {
    findings.push({ severity: "P0", file: "infra/runpod/deployments/", rule: "RUNPOD-POSTURE", message: "no RunPod deployment configs found to check" });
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

main();

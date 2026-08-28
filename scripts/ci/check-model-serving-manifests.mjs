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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT_NAME = "check-model-serving-manifests";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-model-serving-manifests.json");
const MANIFEST_DIR = path.join(ROOT, "infra", "k8s", "model-serving");
const DOCKERFILE = path.join(ROOT, "docker", "Dockerfile.ali-inference");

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
  if (fs.existsSync(MANIFEST_DIR)) {
    for (const name of fs.readdirSync(MANIFEST_DIR).filter((f) => f.endsWith(".yaml"))) {
      const text = fs.readFileSync(path.join(MANIFEST_DIR, name), "utf8");
      for (const doc of splitDocuments(text)) {
        manifestCount += 1;
        if (/kind:\s*NetworkPolicy/.test(doc) && /name:\s*default-deny-all/.test(doc)) {
          sawDefaultDeny = true;
        }
        findings.push(...scanManifest(name, doc));
      }
    }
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
    console.log(`${SCRIPT_NAME} — self-test ${self.ok ? "passed" : "FAILED"}; ${manifestCount} manifests`);
    for (const f of doc.findings) console.log(`[${f.severity}] ${f.file} (${f.rule}) ${f.message}`);
    console.log(`${doc.findings.length === 0 ? "PASS" : "FAIL"}: total=${doc.summary.total}`);
  }
  process.exit(doc.findings.length > 0 ? 1 : 0);
}

main();

#!/usr/bin/env node
/**
 * Release gate (IX03 item 1 — "Flags reach the pods"): the RENDERED ai-svc and
 * tutor-svc Deployments must carry the enterprise feature-flags ConfigMap,
 * non-optionally, in BOTH production and staging — and the guardrail flag
 * those pods resolve must be valid and ON.
 *
 * Why: ai-svc and tutor-svc deploy through the aivo-service Helm chart. The
 * shared values files mount only aivo-common-env + aivo-svc-urls, and
 * ai-svc's per-service override added only ai-common-secrets. The
 * aivo-enterprise-flags ConfigMap therefore never reached either service, so
 * AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS (and every other AIVO_FEATURE_* flag
 * they read) resolved ABSENT — which their consumers treat as OFF. The
 * responsible-AI guardrail plane was silently disabled for every child-facing
 * reply while each piece (code, tests, ConfigMap) was individually correct.
 * Only a rendered-manifest gate can hold the fix in place; the boot asserts
 * (ai-svc main.assert_guardrail_flags_configured, tutor-svc
 * src/boot-env.ts assertTutorBootEnv) are the runtime half.
 *
 * Asserts, for values-<env>.yaml + values-<env>-<svc>.yaml, svc in
 * {ai-svc, tutor-svc}, env in {production, staging}:
 *   1. helm template succeeds (same invocation shape as
 *      scripts/deploy/deploy-from-manifest.sh)            RENDER-FAILED
 *   2. envFrom carries configMapRef aivo-enterprise-flags,
 *      optional: false                                     FLAGS-MAP-NOT-MOUNTED
 *   3. envFrom still carries the FULL shared base set read from
 *      values-<env>.yaml (Helm lists REPLACE — an override that drops a base
 *      entry removes it from the pod) plus the service's own extras
 *      (ai-svc: ai-common-secrets), all optional: false   ENVFROM-BASE-DROPPED /
 *                                                          ENVFROM-OPTIONAL
 *   4. the rendered NODE_ENV is prod-like, so the boot guard binds
 *                                                          BOOT-GUARD-UNBOUND
 *   5. production and staging do not drift on envFrom    OVERLAY-DRIFT
 *   6. the aivo-enterprise-flags ConfigMap declares a VALID, truthy
 *      AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS              GUARDRAIL-FLAG-OFF /
 *                                                          GUARDRAIL-FLAG-INVALID /
 *                                                          GUARDRAIL-FLAG-MISSING
 *   7. deploy-from-manifest.sh applies that ConfigMap before any helm
 *      upgrade (otherwise the non-optional mount wedges a fresh namespace)
 *                                                          FLAGS-BOOTSTRAP-MISSING
 *   helm unavailable                                      RENDER-TOOL-MISSING
 *
 * Findings: .sweep/findings-check-guardrail-flags-render.json (house shape:
 * {script, ran_at, findings[{severity,file,rule,message}], summary}). Every
 * finding is P0 — the release gate is zero-tolerance. Exit 1 on any finding.
 *
 * The pure analyzers are exported for unit tests
 * (scripts/ci/__tests__/check-guardrail-flags-render.test.mjs).
 *
 * Usage: node scripts/ci/check-guardrail-flags-render.mjs [--quiet]
 * Requires: helm on PATH (GitHub ubuntu runners ship it); HELM_BIN overrides.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  analyzeRender,
  compareOverlays,
} from "./check-admin-svc-helm-render.mjs";
import {
  checkAgenticConfigForEnv,
  ENVIRONMENTS as AGENTIC_ENVIRONMENTS,
} from "./check-agent-enabled-tutors-scorecard.mjs";

export { checkAgenticConfigForEnv as analyzeAgenticTutorParity };

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const SCRIPT_NAME = "check-guardrail-flags-render";
const FINDINGS_FILE = path.join(
  ROOT,
  ".sweep",
  "findings-check-guardrail-flags-render.json",
);
const CHART_REL = "infra/helm/aivo-service";
const FLAGS_MAP_REL = "infra/k8s/base/enterprise/feature-flags-configmap.yaml";
const DEPLOY_SCRIPT_REL = "scripts/deploy/deploy-from-manifest.sh";

export const FLAGS_MAP_NAME = "aivo-enterprise-flags";
export const GUARDRAIL_FLAG = "AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS";
export const ENVIRONMENTS = Object.freeze(["production", "staging"]);
/** Per-service envFrom entries required ON TOP of the shared base list. */
export const SERVICES = Object.freeze({
  "ai-svc": Object.freeze([
    { kind: "secretRef", name: "ai-common-secrets" },
    { kind: "configMapRef", name: FLAGS_MAP_NAME },
  ]),
  "tutor-svc": Object.freeze([{ kind: "configMapRef", name: FLAGS_MAP_NAME }]),
});

const TRUTHY = new Set(["1", "true", "yes", "on"]);
const FALSY = new Set(["0", "false", "no", "off"]);

export const finding = (file, rule, message) => ({
  severity: "P0",
  file,
  rule,
  message,
});

/**
 * The top-level `envFrom:` list of a values file, as [{kind,name,optional}].
 * Only the top-level block is read (envFrom-shaped text elsewhere in the file,
 * e.g. comments or nested maps, is ignored).
 */
export function extractValuesEnvFrom(valuesText) {
  const lines = valuesText.split("\n");
  const start = lines.findIndex((l) => /^envFrom:\s*(#.*)?$/.test(l));
  if (start < 0) return null;
  const block = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^\S/.test(l) && !/^#/.test(l)) break; // next top-level key
    block.push(l);
  }
  return analyzeRender(block.join("\n")).envFrom;
}

/** The rendered container's NODE_ENV value, or null. */
export function renderedNodeEnv(rendered) {
  const m = rendered.match(
    /-\s+name:\s*NODE_ENV\s*\n\s+value:\s*"?([^"\n]*)"?/,
  );
  return m ? m[1].trim() : null;
}

/**
 * Findings for one service × environment render. `baseRefs` is the shared
 * values-<env>.yaml envFrom list; `extras` the service's own required refs.
 */
export function analyzeServiceRender(
  rendered,
  { service, env, baseRefs, extras, source },
) {
  const out = [];
  const { envFrom } = analyzeRender(rendered);
  const required = [
    ...(baseRefs ?? []).map(({ kind, name }) => ({ kind, name, base: true })),
    ...extras,
  ];
  for (const req of required) {
    const found = envFrom.find(
      (e) => e.kind === req.kind && e.name === req.name,
    );
    if (!found) {
      if (req.name === FLAGS_MAP_NAME) {
        out.push(
          finding(
            source,
            "FLAGS-MAP-NOT-MOUNTED",
            `${env}: rendered ${service} Deployment has no configMapRef ${FLAGS_MAP_NAME} in envFrom — ` +
              `${GUARDRAIL_FLAG} resolves absent (OFF) and the responsible-AI guardrail plane is silently disabled`,
          ),
        );
      } else {
        out.push(
          finding(
            source,
            "ENVFROM-BASE-DROPPED",
            `${env}: rendered ${service} Deployment is missing ${req.kind} ${req.name} in envFrom ` +
              `(${req.base ? "shared base entry from values-" + env + ".yaml" : "service-required entry"}; ` +
              `Helm lists REPLACE — the per-service values file must repeat the FULL base list)`,
          ),
        );
      }
      continue;
    }
    if (found.optional !== false) {
      out.push(
        finding(
          source,
          "ENVFROM-OPTIONAL",
          `${env}: ${service} envFrom ${req.kind} ${req.name} must be explicitly non-optional (optional: false, ` +
            `got ${found.optional === null ? "<unset>" : "optional: " + found.optional}) — a missing map must fail ` +
            `the rollout loudly, never boot a half-configured pod`,
        ),
      );
    }
  }
  const nodeEnv = renderedNodeEnv(rendered);
  if (nodeEnv !== "production" && nodeEnv !== "staging") {
    out.push(
      finding(
        source,
        "BOOT-GUARD-UNBOUND",
        `${env}: rendered ${service} NODE_ENV is ${JSON.stringify(nodeEnv)} — the guardrail-flag boot guard ` +
          `only binds when NODE_ENV/ENV is production or staging`,
      ),
    );
  }
  return out;
}

/** Findings for the flag value the mounted ConfigMap supplies. */
export function analyzeFlagsMap(mapText, source = FLAGS_MAP_REL) {
  const nameMatch = mapText.match(
    /^metadata:\s*\n(?:\s+.*\n)*?\s+name:\s*(\S+)/m,
  );
  if (!nameMatch || nameMatch[1] !== FLAGS_MAP_NAME) {
    return [
      finding(
        source,
        "GUARDRAIL-FLAG-MISSING",
        `ConfigMap metadata.name is ${JSON.stringify(nameMatch?.[1] ?? null)}, expected ${FLAGS_MAP_NAME} ` +
          `(the name the ai-svc/tutor-svc envFrom references)`,
      ),
    ];
  }
  const re = new RegExp(
    `^\\s{2}${GUARDRAIL_FLAG}:\\s*"?([^"\\n#]*?)"?\\s*(?:#.*)?$`,
    "m",
  );
  const valueMatch = mapText.match(re);
  if (!valueMatch) {
    return [
      finding(
        source,
        "GUARDRAIL-FLAG-MISSING",
        `${FLAGS_MAP_NAME} does not declare ${GUARDRAIL_FLAG} — ai-svc and tutor-svc refuse to boot in ` +
          `production/staging without it (its presence is the mount proof)`,
      ),
    ];
  }
  const normalized = valueMatch[1].trim().toLowerCase();
  if (TRUTHY.has(normalized)) return [];
  if (FALSY.has(normalized)) {
    return [
      finding(
        source,
        "GUARDRAIL-FLAG-OFF",
        `${GUARDRAIL_FLAG} is "${valueMatch[1]}" (disabled) in ${FLAGS_MAP_NAME} — the responsible-AI guardrail ` +
          `plane evaluates every child-facing reply; turning it off platform-wide is an incident-level kill-switch ` +
          `flip, not a default this gate lets ship`,
      ),
    ];
  }
  return [
    finding(
      source,
      "GUARDRAIL-FLAG-INVALID",
      `${GUARDRAIL_FLAG} has invalid value "${valueMatch[1]}" in ${FLAGS_MAP_NAME} — ai-svc and tutor-svc pods ` +
        `would refuse to boot; use true/false`,
    ),
  ];
}

/** Findings for the deploy bootstrap that makes the non-optional mount satisfiable. */
export function analyzeDeployBootstrap(scriptText, source = DEPLOY_SCRIPT_REL) {
  const applies =
    /ENTERPRISE_FLAGS_CM=.*feature-flags-configmap\.yaml/.test(scriptText) &&
    /kubectl apply[^\n]*\$\{ENTERPRISE_FLAGS_CM\}/.test(scriptText);
  const applyIdx = scriptText.search(
    /kubectl apply[^\n]*\$\{ENTERPRISE_FLAGS_CM\}/,
  );
  const loopIdx = scriptText.search(/^for name in "\$\{IMAGE_NAMES\[@\]\}"/m);
  if (!applies || (loopIdx >= 0 && applyIdx > loopIdx)) {
    return [
      finding(
        source,
        "FLAGS-BOOTSTRAP-MISSING",
        `the deploy no longer applies ${FLAGS_MAP_NAME} before the helm upgrade loop — the non-optional envFrom ` +
          `mount would wedge ai-svc/tutor-svc rollouts on a fresh namespace`,
      ),
    ];
  }
  return [];
}

function resolveHelm() {
  const bin = process.env.HELM_BIN || "helm";
  try {
    execFileSync(bin, ["version", "--short"], { stdio: "pipe" });
    return bin;
  } catch {
    return null;
  }
}

function renderService(helm, service, env) {
  return execFileSync(
    helm,
    [
      "template",
      service,
      path.join(ROOT, CHART_REL),
      "-f",
      path.join(ROOT, CHART_REL, `values-${env}.yaml`),
      "-f",
      path.join(ROOT, CHART_REL, `values-${env}-${service}.yaml`),
      "--set",
      `serviceName=${service}`,
      "--set",
      `image.repository=ghcr.io/artpromedia/aivo-${service}`,
      "--set",
      "image.digest=sha256:0000000000000000000000000000000000000000000000000000000000000000",
      "--show-only",
      "templates/deployment.yaml",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
}

function writeFindings(findings) {
  const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of findings) summary[f.severity.toLowerCase()] += 1;
  const doc = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: findings.sort((a, b) =>
      (a.file + a.rule + a.message).localeCompare(b.file + b.rule + b.message),
    ),
    summary,
  };
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n", "utf8");
  return doc;
}

export function runGate({ log = console.log } = {}) {
  const findings = [];
  const helm = resolveHelm();
  if (!helm) {
    findings.push(
      finding(
        "scripts/ci/check-guardrail-flags-render.mjs",
        "RENDER-TOOL-MISSING",
        "helm is not on PATH (or HELM_BIN) — the ai-svc/tutor-svc renders cannot be proven",
      ),
    );
  } else {
    for (const [service, extras] of Object.entries(SERVICES)) {
      const analyses = {};
      for (const env of ENVIRONMENTS) {
        const source = `${CHART_REL}/values-${env}-${service}.yaml`;
        if (!fs.existsSync(path.join(ROOT, source))) {
          findings.push(
            finding(
              source,
              "RENDER-FAILED",
              `${env}: missing per-service values file for ${service}`,
            ),
          );
          continue;
        }
        const baseRefs = extractValuesEnvFrom(
          fs.readFileSync(
            path.join(ROOT, CHART_REL, `values-${env}.yaml`),
            "utf8",
          ),
        );
        if (!baseRefs || baseRefs.length === 0) {
          findings.push(
            finding(
              `${CHART_REL}/values-${env}.yaml`,
              "RENDER-FAILED",
              `${env}: shared values file declares no envFrom list`,
            ),
          );
          continue;
        }
        let rendered;
        try {
          rendered = renderService(helm, service, env);
        } catch (e) {
          findings.push(
            finding(
              source,
              "RENDER-FAILED",
              `${env}: helm template failed: ${String(e.stderr || e.message).slice(0, 400)}`,
            ),
          );
          continue;
        }
        analyses[env] = analyzeRender(rendered);
        const own = analyzeServiceRender(rendered, {
          service,
          env,
          baseRefs,
          extras,
          source,
        });
        findings.push(...own);
        log(
          `  rendered ${service} (${env}): envFrom ${analyses[env].envFrom
            .map(
              (e) =>
                `${e.kind}:${e.name}${e.optional === false ? "" : "(optional!)"}`,
            )
            .join(", ")} — ${own.length} finding(s)`,
        );
      }
      // Probe paths are not this gate's concern; compare envFrom only.
      const envOnly = Object.fromEntries(
        Object.entries(analyses).map(([k, v]) => [
          k,
          { envFrom: v.envFrom, readinessPath: null, livenessPath: null },
        ]),
      );
      for (const drift of compareOverlays(envOnly)) {
        findings.push(
          finding(
            `${CHART_REL}/values-production-${service}.yaml`,
            "OVERLAY-DRIFT",
            `${service}: ${drift}`,
          ),
        );
      }
    }
  }
  findings.push(
    ...analyzeFlagsMap(fs.readFileSync(path.join(ROOT, FLAGS_MAP_REL), "utf8")),
  );
  findings.push(
    ...analyzeDeployBootstrap(
      fs.readFileSync(path.join(ROOT, DEPLOY_SCRIPT_REL), "utf8"),
    ),
  );
  for (const env of AGENTIC_ENVIRONMENTS) {
    findings.push(...checkAgenticConfigForEnv(env, { rootDir: ROOT }).findings);
  }
  return writeFindings(findings);
}

function main() {
  const quiet = process.argv.includes("--quiet");
  const doc = runGate({ log: quiet ? () => {} : console.log });
  if (doc.findings.length > 0) {
    console.error(`FAIL: ${SCRIPT_NAME} — ${doc.findings.length} finding(s)`);
    for (const f of doc.findings)
      console.error(`  [${f.severity}] ${f.file} (${f.rule}) ${f.message}`);
    console.error(`findings: ${path.relative(ROOT, FINDINGS_FILE)}`);
    process.exit(1);
  }
  console.log(
    `OK: ${SCRIPT_NAME} — ai-svc + tutor-svc (production + staging) mount ${FLAGS_MAP_NAME} non-optionally with ` +
      `the full base envFrom set, no overlay drift, and ${GUARDRAIL_FLAG} is valid + ON. 0 findings → ` +
      path.relative(ROOT, FINDINGS_FILE),
  );
}

// Import-safe for unit tests; executable as the CI gate.
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  main();
}

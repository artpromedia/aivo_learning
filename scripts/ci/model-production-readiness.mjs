import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execute = promisify(execFile);
const SERVICE = "model-serving-svc";
const MODEL_IDS = ["aivo-tutor", "aivo-reasoner"];
const READINESS_KEYS = ["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"];
const OUTCOMES = ["PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV", "NOT_APPLICABLE"];
const STAGES = ["offline", "shadow", "staging", "canary", "production"];
/** The gateway's closed registry-failure vocabulary (model_serving_svc/db.py REGISTRY_REASON_CODES). */
export const REGISTRY_REASONS = Object.freeze([
  "registry-database-unconfigured", "registry-database-unreachable", "registry-database-auth-failed",
  "registry-database-missing", "registry-schema-missing", "registry-permission-denied",
  "registry-query-timeout", "registry-pool-exhausted", "registry-query-failed",
]);
const KNOWN_REASONS = new Set([
  ...REGISTRY_REASONS, "scorecard-ledger-unavailable", "truth-record-unavailable",
  "no-servable-traffic-binding", "no-active-traffic-deployment", "never-deployed",
  "serving-not-qualified", "serving-ceiling-active", "image-security-hold",
  "rollback-target-missing", "no-qualified-rollback-target",
]);
/** Server-minted, sanitized correlation id of ONE gateway log line (db.new_correlation_id). */
const CORRELATION_ID = /^msreg-[0-9a-f]{16}$/;
const correlation = (value) => typeof value === "string" && CORRELATION_ID.test(value) ? value : null;
const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));

export const ENDPOINTS = Object.freeze({
  health: "/api/model-serving/health",
  readiness: "/api/model-serving/model-program/status/readiness",
  bindings: "/api/model-serving/readiness",
  datasets: "/api/model-serving/model-program/dataset-releases",
});

const member = (value, choices) => choices.includes(value) ? value : null;
const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : null;
const boolean = (value) => typeof value === "boolean" ? value : null;

function reasons(values) {
  const entries = Array.isArray(values) ? values : [];
  const recognized = entries.filter((value) => KNOWN_REASONS.has(value));
  return { reasonCodes: [...new Set(recognized)], otherReasonCount: entries.length - recognized.length };
}

/**
 * The gateway's typed unavailable envelope (503): `{detail: {unavailable}}`
 * from the registry-backed routes, `{unavailable}` from invoke. Only the
 * allowlisted reason codes and the correlation id are kept — the id names
 * ONE sanitized server log line (exception class + SQLSTATE), so an operator
 * can find the precise failure without the audit ever carrying it.
 */
function unavailableEnvelope(body) {
  const envelope = body?.detail?.unavailable ?? body?.unavailable;
  if (!envelope || typeof envelope !== "object" || envelope.state !== "unavailable") return null;
  return { ...reasons(envelope.reasonCodes), correlationId: correlation(envelope.correlationId) };
}

export function summarizeResponse(name, httpStatus, body) {
  const base = { httpStatus, observation: "INVALID_RESPONSE" };
  if (httpStatus === 401 || httpStatus === 403) return { ...base, observation: "AUTH_REQUIRED" };
  if (httpStatus === 404) return { ...base, observation: "ENDPOINT_MISSING" };
  if (httpStatus !== 200) {
    const unavailable = httpStatus === 503 ? unavailableEnvelope(body) : null;
    return { ...base, observation: "UNAVAILABLE", ...(unavailable ? { unavailable } : {}) };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return base;

  if (name === "health") {
    if (body.status !== "ok") return base;
    return {
      ...base,
      observation: "OBSERVED",
      registryConfigured: boolean(body.registryConfigured),
      authMode: member(body.authMode, ["static", "dual", "identity"]),
      replicaLocalState: boolean(body.sharedState?.replicaLocal),
      // Whether the registry answered the kill-switch read at health time
      // (kill_switch.py) — registryConfigured alone only proves a URL is set.
      registryStoreStatus: member(body.sharedState?.killSwitchStoreStatus,
        ["ok", "unavailable", "unprovisioned", "unknown", "process-local"]),
    };
  }
  if (name === "readiness") {
    if (body.kind !== "aivo.operator-status.readiness/1") return base;
    const results = {};
    for (const key of READINESS_KEYS) {
      const result = body.results?.[key];
      if (!result || !OUTCOMES.includes(result.status)) return base;
      results[key] = {
        status: result.status,
        derivedStatus: member(result.derivedStatus, OUTCOMES),
        committedStatus: member(result.committedStatus, OUTCOMES),
        ...reasons(result.reasonCodes),
      };
    }
    const registryError = body.registryError && typeof body.registryError === "object"
      ? {
        reasonCode: member(body.registryError.reasonCode, REGISTRY_REASONS),
        correlationId: correlation(body.registryError.correlationId),
      }
      : null;
    return {
      ...base,
      observation: "OBSERVED",
      registry: member(body.registry, ["model-serving-svc.model_deployment_bindings", "unconfigured", "unavailable"]),
      registryError,
      results,
      campaigns: {
        total: count(body.campaigns?.total),
        completedWithReceipt: count(body.campaigns?.completedWithReceipt),
        eligibleCandidates: count(body.campaigns?.eligibleCandidates),
      },
    };
  }
  if (name === "bindings") {
    if (!Array.isArray(body.models) || body.models.some((model) => !model || typeof model !== "object")) return base;
    return {
      ...base,
      observation: "OBSERVED",
      reportedModels: body.models.length,
      pools: MODEL_IDS.map((modelId) => {
        const model = body.models.find((entry) => entry.modelId === modelId);
        return {
          modelId,
          reported: Boolean(model),
          servable: boolean(model?.servable),
          totalBindings: count(model?.observed?.totalBindings),
          trafficStage: member(model?.observed?.activeTraffic?.stage, ["canary", "production"]),
          rollbackRecorded: model?.observed?.activeTraffic
            ? Boolean(model.observed.activeTraffic.rollbackDeploymentId) : null,
          // The signed serving ceiling the gateway enforces for this pool;
          // capped below canary it is explicitly outside any learner-traffic scope.
          ceiling: model?.ceiling && typeof model.ceiling === "object"
            ? {
              name: /^[a-z_]{1,40}$/.test(String(model.ceiling.name ?? "")) ? model.ceiling.name : null,
              maxStage: member(model.ceiling.maxStage, STAGES),
            }
            : null,
          ...reasons(model?.reasonCodes),
        };
      }),
    };
  }
  if (name === "datasets") {
    if (!Array.isArray(body.releases) || body.releases.some((release) => !release || typeof release !== "object")) return base;
    const statusCounts = {};
    for (const release of body.releases) {
      const status = member(release.status, ["released", "active", "superseded", "rolled_back", "revoked", "deleted"]) ?? "unknown";
      statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    }
    return {
      ...base,
      observation: "OBSERVED",
      releaseCount: body.releases.length,
      statusCounts,
      learnerDataTrainingAuthorization: "not-established-by-this-audit",
    };
  }
  return base;
}

export function summarizeDeployment(deployment) {
  return {
    desiredReplicas: count(deployment.spec?.replicas),
    readyReplicas: count(deployment.status?.readyReplicas ?? 0),
    availableReplicas: count(deployment.status?.availableReplicas ?? 0),
    generation: count(deployment.metadata?.generation),
    observedGeneration: count(deployment.status?.observedGeneration),
    images: (deployment.spec?.template?.spec?.containers ?? [])
      .map((container) => container.image)
      .filter((image) => typeof image === "string" && /^ghcr\.io\/artpromedia\/[a-z0-9._/-]+(?::[a-zA-Z0-9._-]+|@sha256:[a-f0-9]{64})$/.test(image)),
  };
}

export function auditExitCode(report) {
  return Object.keys(ENDPOINTS).every((name) => report.endpoints?.[name]?.observation === "OBSERVED")
    && READINESS_KEYS.every((key) => report.endpoints.readiness.results?.[key]?.status === "PASS") ? 0 : 2;
}

/** kubectl failure → allowlisted class; raw output (server URLs, identity hints) never escapes. */
function kubectlFailureClass(error) {
  const stderr = String(error?.stderr ?? "");
  if (/\bNotFound\b|not found/i.test(stderr)) return "not-found";
  if (/\bForbidden\b|Unauthorized/i.test(stderr)) return "forbidden";
  return "unreachable";
}

async function kubectlJson(namespace, kind, name = SERVICE) {
  let stdout;
  try {
    ({ stdout } = await execute("kubectl", ["--request-timeout=20s", "-n", namespace, "get", kind, name, "-o", "json"], {
      timeout: 25000, maxBuffer: 2 * 1024 * 1024,
    }));
  } catch (error) {
    const failure = kubectlFailureClass(error);
    throw new Error(failure === "not-found" ? `cluster-read-not-found:${kind}`
      : failure === "forbidden" ? `cluster-read-forbidden:${kind}` : `cluster-unreachable:${kind}`);
  }
  return JSON.parse(stdout);
}

/** Presence only (`-o name`): an operator-provisioned object's contents are never fetched into the report. */
async function kubectlPresence(namespace, kind, name) {
  try {
    await execute("kubectl", ["--request-timeout=20s", "-n", namespace, "get", kind, name, "-o", "name"], {
      timeout: 25000, maxBuffer: 64 * 1024,
    });
    return "present";
  } catch (error) {
    const failure = kubectlFailureClass(error);
    return failure === "not-found" ? "absent" : failure;
  }
}

/**
 * A one-way fingerprint of the selected kubeconfig's API server, so operators
 * can tell WHICH cluster an audit observed (and that a production audit did
 * not silently read the staging cluster) without the URL entering the report.
 * Compare with: kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}' | sha256sum | cut -c1-16
 */
async function kubectlClusterFingerprint() {
  try {
    const { stdout } = await execute("kubectl", ["config", "view", "--minify", "-o", "jsonpath={.clusters[0].cluster.server}"], {
      timeout: 10000, maxBuffer: 64 * 1024,
    });
    const server = stdout.trim();
    return server ? `sha256:${createHash("sha256").update(server).digest("hex").slice(0, 16)}` : null;
  } catch {
    return null;
  }
}

const K8S_NAME = /^[a-z0-9]([-a-z0-9.]{0,251}[a-z0-9])?$/;

/**
 * The target the CANONICAL release mechanism installs, read from the same
 * registry scripts/deploy/deploy-from-manifest.sh deploys from
 * (ci/components.json): environment namespace, the component's k8sDeployment
 * (the chart names Deployment and Service after the release) and its
 * operator-provisioned deployPrerequisites (absent ⇒ the deploy HOLDS it).
 */
export function canonicalTarget(environment, components = JSON.parse(readFileSync(join(REPO_ROOT, "ci/components.json"), "utf8"))) {
  const namespace = components?.environments?.[environment]?.namespace;
  const component = (components?.components ?? []).find((entry) => entry?.name === SERVICE);
  const deployment = component?.k8sDeployment;
  if (!K8S_NAME.test(String(namespace ?? "")) || !K8S_NAME.test(String(deployment ?? ""))) {
    throw new Error("canonical-target-unresolved");
  }
  const prerequisites = (component.deployPrerequisites ?? []).map((entry) => {
    if (!["configmap", "secret"].includes(entry?.kind) || !K8S_NAME.test(String(entry?.name ?? ""))) {
      throw new Error("canonical-target-unresolved");
    }
    return { kind: entry.kind, name: entry.name };
  });
  return { namespace, deployment, prerequisites };
}

function transportFailure(error) {
  if (error?.name === "TimeoutError" || error?.name === "AbortError") return "timeout";
  if (/redirect/i.test(String(error?.cause?.message ?? error?.message ?? ""))) return "redirect-refused";
  return "transport";
}

function openTunnel(namespace, port) {
  return new Promise((resolveTunnel, rejectTunnel) => {
    const child = spawn("kubectl", ["-n", namespace, "port-forward", "--address=127.0.0.1", `service/${SERVICE}`, `:${port}`], {
      stdio: ["ignore", "pipe", "ignore"],
    });
    let output = "";
    const timer = setTimeout(() => {
      child.kill();
      rejectTunnel(new Error("tunnel-unavailable"));
    }, 25000);
    child.on("error", () => { clearTimeout(timer); rejectTunnel(new Error("tunnel-unavailable")); });
    child.on("exit", () => { clearTimeout(timer); rejectTunnel(new Error("tunnel-unavailable")); });
    child.stdout.on("data", (chunk) => {
      output = (output + chunk.toString()).slice(-4096);
      const match = /Forwarding from 127\.0\.0\.1:(\d+) ->/.exec(output);
      if (!match) return;
      clearTimeout(timer);
      resolveTunnel({ baseUrl: `http://127.0.0.1:${match[1]}`, close: () => child.kill() });
    });
  });
}

/**
 * Read-only inventory of the canonical target (P02): which cluster the
 * selected kubeconfig names (fingerprint only), the namespace/resource names
 * the release mechanism uses, whether each exists, and — when the Deployment
 * is absent — whether deploy-from-manifest.sh would HOLD it on a missing
 * operator prerequisite (production audit 35845313162 read
 * cluster-read-not-found:deployment; Deploy — Production run 35136952736
 * summarised `held: model-serving-svc (missing
 * configmap/model-serving-workload-trust)`). Never mutates anything.
 */
async function inventory(report, target, deploymentState, dependencies) {
  const presence = dependencies.readPresence ?? kubectlPresence;
  const fingerprint = dependencies.clusterFingerprint ?? kubectlClusterFingerprint;
  const resources = { [`deployment/${target.deployment}`]: deploymentState };
  if (deploymentState === "present" || deploymentState === "absent") {
    for (const { kind, name } of target.prerequisites) {
      const state = await presence(target.namespace, kind, name);
      resources[`${kind}/${name}`] = ["present", "absent", "forbidden", "unreachable"].includes(state) ? state : "unreachable";
    }
  }
  const missing = target.prerequisites.filter(({ kind, name }) => resources[`${kind}/${name}`] === "absent");
  const canonicalInstall = deploymentState === "present" ? "installed"
    : deploymentState !== "absent" ? "unknown"
      : missing.length > 0 ? "held-missing-prerequisite"
        : target.prerequisites.every(({ kind, name }) => resources[`${kind}/${name}`] === "present") ? "not-installed" : "unknown";
  const server = await fingerprint();
  report.inventory = {
    source: "ci/components.json",
    namespace: target.namespace,
    clusterFingerprint: typeof server === "string" && /^sha256:[0-9a-f]{16}$/.test(server) ? server : null,
    resources,
    canonicalInstall,
  };
  for (const { kind, name } of missing) report.blockers.push(`deploy-held:${kind}/${name}`);
}

export async function collectAudit(environment, dependencies = {}) {
  if (!["production", "staging"].includes(environment)) throw new Error("invalid-environment");
  const target = canonicalTarget(environment, dependencies.components);
  const { namespace } = target;
  const readResource = dependencies.readResource ?? kubectlJson;
  const tunnel = dependencies.openTunnel ?? openTunnel;
  const request = dependencies.request ?? fetch;
  const report = {
    kind: "aivo.production-model-audit/1", environment, observedAt: new Date().toISOString(),
    access: "existing-kubernetes-identity; anonymous-service-reads; no-identity-minting",
    inventory: null, deployment: null, endpoints: {}, blockers: [],
  };
  let connection;
  let deploymentState = "unreachable";
  try {
    let deployment;
    try {
      deployment = await readResource(namespace, "deployment", target.deployment);
      deploymentState = "present";
    } catch (error) {
      const detail = String(error?.message ?? "");
      deploymentState = detail.startsWith("cluster-read-not-found") ? "absent"
        : detail.startsWith("cluster-read-forbidden") ? "forbidden" : "unreachable";
      throw error;
    }
    report.deployment = summarizeDeployment(deployment);
    const service = await readResource(namespace, "service", target.deployment);
    const ports = service.spec?.ports ?? [];
    const port = (ports.find((entry) => entry.name === "http") ?? ports[0])?.port;
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("service-port-unavailable");
    connection = await tunnel(namespace, port);
    for (const [name, path] of Object.entries(ENDPOINTS)) {
      let response;
      try {
        response = await request(`${connection.baseUrl}${path}`, {
          method: "GET", redirect: "error", signal: AbortSignal.timeout(10000),
        });
      } catch (error) {
        // No response at all: a timeout, a refused redirect, or a lost
        // connection/tunnel — named, never guessed into an HTTP status.
        report.endpoints[name] = { observation: "UNAVAILABLE", httpStatus: null, failure: transportFailure(error) };
        continue;
      }
      let text;
      try {
        // Every body is drained (keep-alive hygiene through the port-forward);
        // only 200 and the typed 503 envelope are parsed, and only projected.
        text = await response.text();
      } catch (error) {
        report.endpoints[name] = {
          observation: "UNAVAILABLE", httpStatus: response.status,
          failure: transportFailure(error) === "timeout" ? "timeout" : "body-unreadable",
        };
        continue;
      }
      let body = null;
      if (response.status === 200 || response.status === 503) {
        try {
          body = JSON.parse(text);
        } catch {
          body = null;
        }
      }
      report.endpoints[name] = summarizeResponse(name, response.status, body);
    }
  } catch (error) {
    // Only failure classes minted above (or the generic fallback) are
    // reportable — anything else stays behind the opaque blocker.
    const detail = String(error?.message ?? "");
    report.blockers.push(
      /^(cluster-read-not-found|cluster-read-forbidden|cluster-unreachable|service-port-unavailable|tunnel-unavailable)\b/.test(detail)
        ? detail
        : "cluster-resource-or-tunnel-unavailable",
    );
  } finally {
    connection?.close();
  }
  try {
    await inventory(report, target, deploymentState, dependencies);
  } catch {
    report.inventory = { source: "ci/components.json", namespace, clusterFingerprint: null, resources: {}, canonicalInstall: "unknown" };
  }
  report.exitCode = auditExitCode(report);
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = await collectAudit(process.env.AUDIT_ENVIRONMENT);
    const directory = process.env.AUDIT_OUTPUT_DIR;
    if (!directory) throw new Error("output-directory-required");
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const json = JSON.stringify(report, null, 2);
    writeFileSync(join(directory, "model-readiness.json"), `${json}\n`, { mode: 0o600 });
    writeFileSync(join(directory, "summary.md"), `## Model Production Readiness (${report.environment})\n\nRead-only observations, not a deployment or authorization. Dataset counts do not authorize learner data for training.\n\n\`\`\`json\n${json}\n\`\`\`\n`, { mode: 0o600 });
    console.log(json);
    process.exitCode = report.exitCode;
  } catch {
    console.error("Model readiness audit failed; raw command and response output withheld.");
    process.exitCode = 2;
  }
}
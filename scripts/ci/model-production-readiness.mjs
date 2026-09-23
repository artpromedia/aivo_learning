import { execFile, spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execute = promisify(execFile);
const SERVICE = "model-serving-svc";
const MODEL_IDS = ["aivo-tutor", "aivo-reasoner"];
const READINESS_KEYS = ["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"];
const OUTCOMES = ["PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV", "NOT_APPLICABLE"];
const KNOWN_REASONS = new Set([
  "registry-database-unconfigured", "scorecard-ledger-unavailable", "truth-record-unavailable",
  "no-servable-traffic-binding", "no-active-traffic-deployment", "never-deployed",
  "serving-not-qualified", "serving-ceiling-active", "image-security-hold",
  "rollback-target-missing", "no-qualified-rollback-target",
]);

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

export function summarizeResponse(name, httpStatus, body) {
  const base = { httpStatus, observation: "INVALID_RESPONSE" };
  if (httpStatus === 401 || httpStatus === 403) return { ...base, observation: "AUTH_REQUIRED" };
  if (httpStatus === 404) return { ...base, observation: "ENDPOINT_MISSING" };
  if (httpStatus !== 200) return { ...base, observation: "UNAVAILABLE" };
  if (!body || typeof body !== "object" || Array.isArray(body)) return base;

  if (name === "health") {
    if (body.status !== "ok") return base;
    return {
      ...base,
      observation: "OBSERVED",
      registryConfigured: boolean(body.registryConfigured),
      authMode: member(body.authMode, ["static", "dual", "identity"]),
      replicaLocalState: boolean(body.sharedState?.replicaLocal),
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
    return {
      ...base,
      observation: "OBSERVED",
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

async function kubectlJson(namespace, kind) {
  let stdout;
  try {
    ({ stdout } = await execute("kubectl", ["--request-timeout=20s", "-n", namespace, "get", kind, SERVICE, "-o", "json"], {
      timeout: 25000, maxBuffer: 2 * 1024 * 1024,
    }));
  } catch (error) {
    // Classify into an allowlisted taxonomy; raw kubectl output (which can
    // carry server URLs and identity hints) never reaches the report.
    const stderr = String(error?.stderr ?? "");
    if (/\bNotFound\b|not found/i.test(stderr)) throw new Error(`cluster-read-not-found:${kind}`);
    if (/\bForbidden\b|Unauthorized/i.test(stderr)) throw new Error(`cluster-read-forbidden:${kind}`);
    throw new Error(`cluster-unreachable:${kind}`);
  }
  return JSON.parse(stdout);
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

export async function collectAudit(environment, dependencies = {}) {
  if (!["production", "staging"].includes(environment)) throw new Error("invalid-environment");
  const namespace = environment === "production" ? "aivo-prod" : "aivo-staging";
  const readResource = dependencies.readResource ?? kubectlJson;
  const tunnel = dependencies.openTunnel ?? openTunnel;
  const request = dependencies.request ?? fetch;
  const report = {
    kind: "aivo.production-model-audit/1", environment, observedAt: new Date().toISOString(),
    access: "existing-kubernetes-identity; anonymous-service-reads; no-identity-minting",
    deployment: null, endpoints: {}, blockers: [],
  };
  let connection;
  try {
    const deployment = await readResource(namespace, "deployment");
    report.deployment = summarizeDeployment(deployment);
    const service = await readResource(namespace, "service");
    const ports = service.spec?.ports ?? [];
    const port = (ports.find((entry) => entry.name === "http") ?? ports[0])?.port;
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("service-port-unavailable");
    connection = await tunnel(namespace, port);
    for (const [name, path] of Object.entries(ENDPOINTS)) {
      try {
        const response = await request(`${connection.baseUrl}${path}`, {
          method: "GET", redirect: "error", signal: AbortSignal.timeout(10000),
        });
        const body = response.status === 200 ? await response.json() : null;
        report.endpoints[name] = summarizeResponse(name, response.status, body);
      } catch {
        report.endpoints[name] = { observation: "UNAVAILABLE", httpStatus: null };
      }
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
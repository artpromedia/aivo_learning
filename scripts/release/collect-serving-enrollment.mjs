import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { canonicalEnrollmentDeployments } from "./protected-observation-core.mjs";

const candidateSha = process.env.CANDIDATE_SHA;
const environment = process.env.TARGET_ENVIRONMENT;
const namespace = process.env.AIVO_NAMESPACE;
if (
  !/^[0-9a-f]{40}$/.test(candidateSha ?? "") ||
  !["staging", "production"].includes(environment) ||
  !/^[a-z0-9][a-z0-9-]*$/.test(namespace ?? "")
)
  throw new Error("protected candidate/environment/namespace required");
const manifestBytes = readFileSync(process.env.RELEASE_MANIFEST_FILE);
const manifest = JSON.parse(manifestBytes);
if (manifest.commit !== candidateSha)
  throw new Error("manifest candidate mismatch");
const registry = JSON.parse(readFileSync("ci/components.json", "utf8"));
if (namespace !== registry.environments?.[environment]?.namespace)
  throw new Error(
    "serving namespace differs from the frozen component registry",
  );
const inventory = canonicalEnrollmentDeployments(registry).map(
  ({ name, ...entry }) => ({ deployment: name, ...entry }),
);
if (
  !Array.isArray(inventory) ||
  !inventory.length ||
  !["web", "billing"].every((service) =>
    inventory.some((entry) => entry.service === service),
  )
)
  throw new Error("protected complete serving deployment inventory required");
const kube = (args) =>
  JSON.parse(
    execFileSync("kubectl", ["--namespace", namespace, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  );
const workers = [];
const observedInventory = [];
for (const entry of inventory) {
  if (
    !/^[a-z0-9][a-z0-9-]*$/.test(entry.deployment ?? "") ||
    !["web", "billing"].includes(entry.service)
  )
    throw new Error("invalid approved deployment inventory");
  const deployment = kube([
    "get",
    "deployment",
    entry.deployment,
    "-o",
    "json",
  ]);
  if (
    !deployment.spec.replicas ||
    deployment.status.observedGeneration !== deployment.metadata.generation ||
    deployment.status.readyReplicas !== deployment.spec.replicas ||
    deployment.status.updatedReplicas !== deployment.spec.replicas ||
    Object.keys(deployment.spec.selector.matchExpressions ?? {}).length
  )
    throw new Error(
      "deployment incomplete, stale, or has unsupported selector expressions",
    );
  const selector = Object.entries(deployment.spec.selector.matchLabels)
    .map(([name, value]) => `${name}=${value}`)
    .join(",");
  if (!selector) throw new Error("deployment selector unavailable");
  const pods = kube(["get", "pods", "-l", selector, "-o", "json"]).items;
  if (pods.length !== deployment.spec.replicas)
    throw new Error("serving pod inventory incomplete or rollout in progress");
  observedInventory.push({
    name: entry.deployment,
    service: entry.service,
    imageKey: entry.imageKey,
    replicas: deployment.spec.replicas,
    podUids: pods.map((pod) => pod.metadata.uid),
  });
  for (const pod of pods) {
    const matching =
      pod.status.containerStatuses?.filter((container) =>
        container.imageID?.endsWith(
          manifest.images?.[entry.imageKey]?.digest ?? "!missing!",
        ),
      ) ?? [];
    const status = matching.length === 1 ? matching[0] : null;
    if (
      pod.metadata.deletionTimestamp ||
      !pod.status.conditions?.some(
        (condition) =>
          condition.type === "Ready" && condition.status === "True",
      ) ||
      !status?.ready ||
      !status.imageID
    )
      throw new Error("serving pod not ready or image identity unavailable");
    const endpoint =
      entry.service === "web"
        ? "/api/internal/enrollment-runtime"
        : "/internal/enrollment-runtime";
    const code = `const r=await fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'${endpoint}',{headers:{Authorization:'Bearer '+process.env.AIVO_ENROLLMENT_OBSERVER_TOKEN}});if(!r.ok)process.exit(1);console.log(JSON.stringify(await r.json()));`;
    const snapshot = kube([
      "exec",
      pod.metadata.name,
      "-c",
      status.name,
      "--",
      "node",
      "--input-type=module",
      "-e",
      code,
    ]);
    workers.push({
      deployment: entry.deployment,
      service: entry.service,
      imageKey: entry.imageKey,
      podUid: pod.metadata.uid,
      ready: true,
      imageId: status.imageID,
      snapshot,
    });
  }
}
const doc = {
  schema: "aivo.protected-launch-observation/v1",
  kind: "enrollment-runtime",
  candidateSha,
  manifestSha256: createHash("sha256").update(manifestBytes).digest("hex"),
  repository: process.env.GITHUB_REPOSITORY,
  environment,
  images: manifest.images,
  schemaJournals: JSON.parse(readFileSync(process.env.SCHEMA_JOURNALS_FILE)),
  observedAt: new Date().toISOString(),
  workflowRun: {
    id: process.env.GITHUB_RUN_ID,
    attempt: Number(process.env.GITHUB_RUN_ATTEMPT),
    path: ".github/workflows/enrollment-runtime-evidence.yml",
  },
  payload: { inventory: observedInventory, workers, routeExecutions: [] },
};
// Runtime installation observations never substitute for actual transactional route executions.
writeFileSync(
  process.env.ENROLLMENT_OBSERVATION_OUT,
  `${JSON.stringify(doc, null, 2)}\n`,
);

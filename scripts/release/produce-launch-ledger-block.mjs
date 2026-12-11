#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createGitHubClient } from "../ci/candidate-evidence-github.mjs";
import {
  FOCUS_SCOPE_APPROVER_ROLES,
  FOCUS_SCOPE_DECISION_PATH,
  focusScopeDecisionProblems,
  launchLedgerBinding,
} from "./production-certificate-core.mjs";
import { candidateTreeSha } from "./production-certificate.mjs";
import { importFocusCertification } from "./import-focus-certification.mjs";

const WORKFLOW_PATH = ".github/workflows/launch-ledger-blocks.yml";
const ENVIRONMENT = "launch-human-evidence";
const BLOCKS = new Set([
  "learnerDefects",
  "accessibilityMatrix",
  "focus",
  "analytics",
]);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const fail = (message) => {
  throw new Error(message);
};

function parseArgs(argv) {
  const args = Object.fromEntries(
    argv.reduce((pairs, value, index) => {
      if (value.startsWith("--")) pairs.push([value.slice(2), argv[index + 1]]);
      return pairs;
    }, []),
  );
  if (
    !BLOCKS.has(args.block) ||
    !/^[a-f0-9]{40}$/.test(args.sha ?? "") ||
    !args.out
  ) {
    fail(
      "usage: produce-launch-ledger-block.mjs --block <learnerDefects|accessibilityMatrix|focus|analytics> --sha <40-hex> --out <file>",
    );
  }
  return args;
}

function parseJson(text, name) {
  if (typeof text !== "string" || !text.trim()) fail(`${name} missing`);
  try {
    return JSON.parse(text);
  } catch {
    fail(`${name} is not valid JSON`);
  }
}

function requiredString(value, name) {
  if (typeof value !== "string" || !value.trim()) fail(`${name} missing`);
  return value.trim();
}

async function readApprovedReviewer(
  client,
  { repository, runId, block, sha, env },
) {
  const [run, approvals] = await Promise.all([
    client.getJson(`/repos/${repository}/actions/runs/${runId}`),
    client.getJson(`/repos/${repository}/actions/runs/${runId}/approvals`),
  ]);
  const attempt = Number(env.GITHUB_RUN_ATTEMPT);
  const title = `Launch ledger ${block} production candidate ${sha}`;
  if (
    run.id !== Number(runId) ||
    run.repository?.full_name !== repository ||
    run.head_repository?.full_name !== repository ||
    run.path !== WORKFLOW_PATH ||
    !Number.isSafeInteger(run.workflow_id) ||
    run.workflow_id <= 0 ||
    run.head_branch !== "main" ||
    run.event !== "workflow_dispatch" ||
    run.run_attempt !== attempt ||
    run.status !== "in_progress" ||
    run.display_title !== title ||
    !/^[a-f0-9]{40}$/.test(run.head_sha ?? "")
  )
    fail("actual protected main workflow run identity/title mismatch");
  if (!Array.isArray(approvals) || approvals.length >= 100)
    fail("complete Environment approval history required");
  const actor = run.triggering_actor?.login ?? run.actor?.login;
  const qualified = approvals.filter(
    (approval) =>
      approval.state === "approved" &&
      approval.user?.type === "User" &&
      /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}$/.test(approval.user.login ?? "") &&
      approval.user.login !== actor &&
      approval.environments?.some(
        (environment) => environment.name === ENVIRONMENT,
      ),
  );
  const reviewer = qualified.at(-1);
  const reviewedAt =
    reviewer?.submitted_at ??
    reviewer?.reviewed_at ??
    reviewer?.created_at ??
    reviewer?.updated_at;
  if (
    !actor ||
    !reviewer ||
    !Number.isFinite(Date.parse(reviewedAt)) ||
    Date.parse(reviewedAt) > Date.now()
  ) {
    fail(
      "an approved human other than the triggering actor, with an actual Environment review time, is required",
    );
  }
  if (
    approvals.some(
      (approval) =>
        approval.state === "rejected" &&
        approval.environments?.some(
          (environment) => environment.name === ENVIRONMENT,
        ),
    )
  )
    fail("Environment approval history contains a rejection");
  return {
    reviewer: reviewer.user.login,
    reviewedAt: new Date(reviewedAt).toISOString(),
    run,
  };
}

async function learnerDefects({
  client,
  repository,
  sha,
  reviewer,
  reviewedAt,
  env,
}) {
  const labels = [
    ...new Set(
      String(env.AIVO_LEARNER_P0_LABELS ?? "")
        .split(",")
        .map((label) => label.trim())
        .filter(Boolean),
    ),
  ];
  if (labels.length === 0) fail("AIVO_LEARNER_P0_LABELS is missing or empty");
  const queries = [];
  const numbers = new Set();
  for (const label of labels) {
    await client.getJson(
      `/repos/${repository}/labels/${encodeURIComponent(label)}`,
    );
    const query = `repo:${repository} is:issue is:open label:"${label.replaceAll('"', '\\"')}"`;
    const apiPath = `/search/issues?q=${encodeURIComponent(query)}`;
    const found = [];
    let total = null;
    for (let page = 1; page <= 10; page++) {
      const data = await client.getJson(`${apiPath}&per_page=100&page=${page}`);
      if (
        data.incomplete_results === true ||
        !Number.isInteger(data.total_count) ||
        !Array.isArray(data.items)
      ) {
        fail(`GitHub issue search is incomplete for learner P0 label ${label}`);
      }
      if (total === null) total = data.total_count;
      if (data.total_count !== total)
        fail(
          `GitHub issue search total changed during pagination for label ${label}`,
        );
      found.push(...data.items);
      if (found.length >= total) break;
      if (page === 10 || data.items.length === 0)
        fail(`GitHub issue search pagination is incomplete for label ${label}`);
    }
    for (const issue of found) {
      if (
        !Number.isSafeInteger(issue.number) ||
        issue.state !== "open" ||
        issue.pull_request
      )
        fail(
          `GitHub issue search returned an invalid open issue for label ${label}`,
        );
      numbers.add(issue.number);
    }
    queries.push({
      label,
      searchUrl: `https://github.com/${repository}/issues?q=${encodeURIComponent(query)}`,
      apiUrl: `https://api.github.com${apiPath}`,
      issueNumbers: found.map((issue) => issue.number).sort((a, b) => a - b),
      totalCount: total,
    });
  }
  return {
    gitSha: sha,
    openP0: numbers.size,
    evidenceRef: JSON.stringify({
      queries,
      queriedIssueNumbers: [...numbers].sort((a, b) => a - b),
    }),
    reviewer,
    reviewedAt,
  };
}

async function accessibilityMatrix({
  release,
  run,
  sha,
  reviewer,
  reviewedAt,
  env,
  root,
  loadAccessibility,
}) {
  const input = parseJson(
    env.AIVO_A11Y_LAUNCH_OBSERVATIONS_JSON,
    "AIVO_A11Y_LAUNCH_OBSERVATIONS_JSON",
  );
  if (!Array.isArray(input.observations) || !Array.isArray(input.legacyRows))
    fail("accessibility observations and legacyRows arrays are required");
  const evidenceRef = requiredString(
    input.evidenceRef,
    "accessibility evidenceRef",
  );
  const { launchMatrixCoverage, produceLaunchLedger } = await (loadAccessibility
    ? loadAccessibility()
    : import("../../packages/accessibility-evidence/dist/launchMatrix.js"));
  const observedAt = new Date().toISOString();
  const coverage = launchMatrixCoverage(
    sha,
    release.manifestSha256,
    observedAt,
    input.observations,
    input.legacyRows,
  );
  if (!coverage.complete)
    fail(
      `accessibility launch matrix incomplete: ${JSON.stringify(coverage.unsatisfied)}`,
    );
  const record = produceLaunchLedger(
    {
      release,
      observations: input.observations,
      legacyRows: input.legacyRows,
      reviewer,
      reviewedAt,
      evidenceRef,
    },
    run,
    observedAt,
  );
  if (!record.accessibilityMatrix.complete)
    fail("accessibility launch matrix producer returned incomplete coverage");
  return record.accessibilityMatrix;
}

/** The decision record as committed in the frozen candidate, or null when the candidate commits none. */
function committedScopeDecision(root, sha) {
  const listed = execFileSync(
    "git",
    ["-C", root, "ls-tree", "--name-only", sha, "--", FOCUS_SCOPE_DECISION_PATH],
    { encoding: "utf8" },
  ).trim();
  if (listed !== FOCUS_SCOPE_DECISION_PATH) return null;
  return execFileSync("git", [
    "-C",
    root,
    "show",
    `${sha}:${FOCUS_SCOPE_DECISION_PATH}`,
  ]);
}

function focusOutOfScope({ sha, reviewer, reviewedAt, env, now, bytes }) {
  if (
    typeof env.AIVO_FOCUS_EVIDENCE_JSON === "string" &&
    env.AIVO_FOCUS_EVIDENCE_JSON.trim()
  )
    fail(
      `${FOCUS_SCOPE_DECISION_PATH} takes Focus out of scope, but Focus evidence was also supplied; remove one`,
    );
  const decision = parseJson(bytes.toString("utf8"), FOCUS_SCOPE_DECISION_PATH);
  const problems = focusScopeDecisionProblems(decision, {
    now: now().getTime(),
  });
  if (problems.length)
    fail(
      `${FOCUS_SCOPE_DECISION_PATH} is incomplete: ${problems.join("; ")}`,
    );
  const scopeDecision = {
    path: FOCUS_SCOPE_DECISION_PATH,
    sha256: digest(bytes),
    schema: decision.schema,
    decision: decision.decision,
    approvers: Object.fromEntries(
      FOCUS_SCOPE_APPROVER_ROLES.map((role) => [
        role,
        decision.approvers[role].trim(),
      ]),
    ),
    approvalRef: decision.approvalRef.trim(),
    approvedAt: decision.approvedAt,
  };
  return {
    block: {
      gitSha: sha,
      inclusive: false,
      evidenceRef: JSON.stringify({
        scopeDecisionPath: scopeDecision.path,
        scopeDecisionSha256: scopeDecision.sha256,
        approvalRef: scopeDecision.approvalRef,
      }),
      scopeDecision,
      reviewer,
      reviewedAt,
    },
    focusRequirements: null,
  };
}

function focus({ release, sha, reviewer, reviewedAt, root, env, now }) {
  const decisionBytes = committedScopeDecision(root, sha);
  if (decisionBytes)
    return focusOutOfScope({
      sha,
      reviewer,
      reviewedAt,
      env,
      now,
      bytes: decisionBytes,
    });
  const evidence = resolve(root, "observations/focus-evidence.json");
  mkdirSync(dirname(evidence), { recursive: true });
  const evidenceBytes = Buffer.from(
    requiredString(env.AIVO_FOCUS_EVIDENCE_JSON, "AIVO_FOCUS_EVIDENCE_JSON"),
  );
  const externalEvidence = parseJson(
    evidenceBytes.toString("utf8"),
    "AIVO_FOCUS_EVIDENCE_JSON",
  );
  writeFileSync(evidence, evidenceBytes);
  const result = importFocusCertification({
    evidence,
    sha,
    manifestSha256: release.manifestSha256,
    root,
  });
  if (result.exitCode !== 0)
    fail(`Focus evidence importer failed with exit code ${result.exitCode}`);
  const requirementsPath = resolve(
    root,
    "docs/release/focus-external-requirements.json",
  );
  const requirementsBytes = readFileSync(requirementsPath);
  const requirements = JSON.parse(requirementsBytes);
  const required = Object.keys(requirements.requirements ?? {});
  if (
    !required.includes("appleFamilyControlsDistributionEntitlement") ||
    !required.includes("physicalDeviceCertification")
  ) {
    fail(
      "frozen Focus requirements do not declare the entitlement and physical certification criteria",
    );
  }
  const entitlement =
    externalEvidence.targets?.iosTestFlightDistribution
      ?.distributionEntitlementApproval;
  const entitlementRef = requiredString(
    entitlement?.evidenceRef,
    "external Focus entitlement evidenceRef",
  );
  const physicalEvidenceRefs = Object.fromEntries(
    Object.entries(externalEvidence.targets ?? {}).map(([name, target]) => [
      name,
      requiredString(
        target.run?.evidenceRef,
        `${name} physical certification evidenceRef`,
      ),
    ]),
  );
  const focusRequirements = {
    requirements: {
      appleFamilyControlsDistributionEntitlement: {
        granted: entitlement?.granted === true,
        evidenceRef: entitlementRef,
        timestamp: entitlement.timestamp,
      },
      physicalDeviceCertification: {
        passed: result.exitCode === 0,
        evidenceRef: JSON.stringify(physicalEvidenceRefs),
      },
    },
  };
  const externalRequirementsMet =
    focusRequirements.requirements.appleFamilyControlsDistributionEntitlement
      .granted &&
    focusRequirements.requirements.physicalDeviceCertification.passed;
  return {
    block: {
      gitSha: sha,
      inclusive: true,
      externalRequirementsMet,
      evidenceRef: JSON.stringify({
        importer: result.validator,
        importedEvidenceSha256: result.evidenceSha256,
        externalRequirementsPath:
          "docs/release/focus-external-requirements.json",
        externalRequirementsSha256: digest(requirementsBytes),
        entitlementEvidenceRef: entitlementRef,
        entitlementCandidateSha: entitlement.candidateSha,
        entitlementManifestSha256: entitlement.manifestSha256,
        entitlementBundleIds: entitlement.bundleIds,
        physicalCertificationEvidenceRefs: physicalEvidenceRefs,
      }),
      reviewer,
      reviewedAt,
    },
    focusRequirements,
  };
}

function analytics({ release, sha, reviewer, reviewedAt, env, now }) {
  const raw =
    typeof env.AIVO_ANALYTICS_OBSERVATION_JSON === "string"
      ? env.AIVO_ANALYTICS_OBSERVATION_JSON.trim()
      : "";
  if (!raw) {
    return {
      gitSha: sha,
      schemaVersion: null,
      ingestionHealthy: false,
      evidenceRef:
        "missing-input: no approved read-only or fixture-backed deployed analytics intake path currently exposes schema version, health, whole-batch rejection, and deduplication behavior",
      reviewer,
      reviewedAt,
    };
  }
  const observation = parseJson(raw, "AIVO_ANALYTICS_OBSERVATION_JSON");
  if (!observation || typeof observation !== "object" || Array.isArray(observation)) {
    fail("AIVO_ANALYTICS_OBSERVATION_JSON must be a JSON object");
  }
  if (
    observation.schema !== "aivo.protected-launch-observation/v1" ||
    observation.kind !== "analytics-health"
  ) {
    fail("analytics observation schema/kind mismatch");
  }
  if (observation.candidateSha !== sha) {
    fail("analytics observation candidateSha does not match frozen candidate SHA");
  }
  if (observation.manifestSha256 !== release.manifestSha256) {
    fail("analytics observation manifestSha256 does not match frozen release manifest");
  }
  const observedMs = Date.parse(observation.observedAt ?? "");
  const nowMs = now().getTime();
  if (!Number.isFinite(observedMs)) {
    fail("analytics observation observedAt is invalid");
  }
  if (observedMs > nowMs + 60_000) {
    fail("analytics observation observedAt is in the future");
  }
  if (nowMs - observedMs > 24 * 3_600_000) {
    fail("analytics observation is stale (> 24h old)");
  }
  const payload = observation.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    fail("analytics observation payload is missing");
  }
  if (payload.healthSha !== sha) {
    fail("analytics observation healthSha does not match frozen candidate SHA");
  }
  if (payload.schemaVersion !== 1) {
    fail(`analytics observation schemaVersion must be 1 (got ${String(payload.schemaVersion)})`);
  }
  if (payload.intakeReachable !== true || payload.validBatchAccepted !== true) {
    fail("analytics observation intake/valid-batch check did not pass");
  }
  if (!Number.isInteger(payload.persistedCount) || payload.persistedCount < 1) {
    fail("analytics observation persistedCount must be >= 1");
  }
  if (
    payload.wholeBatchRejectionVerified !== true ||
    payload.rejectedStatus !== 400 ||
    payload.rejectedPartialPersistedCount !== 0
  ) {
    fail("analytics observation whole-batch atomic rejection check did not pass");
  }
  if (
    payload.dedupVerified !== true ||
    !Number.isInteger(payload.deduplicated) ||
    payload.deduplicated < 1 ||
    payload.persistedAfterReplay !== payload.persistedCount
  ) {
    fail("analytics observation deduplication check did not pass");
  }
  const targetEnvironment = requiredString(
    payload.targetEnvironment,
    "analytics targetEnvironment",
  );
  const observerEvidenceRef = requiredString(
    payload.evidenceRef,
    "analytics evidenceRef",
  );
  return {
    gitSha: sha,
    schemaVersion: 1,
    ingestionHealthy: true,
    evidenceRef: JSON.stringify({
      observationSchema: observation.schema,
      observationKind: observation.kind,
      observedAt: new Date(observedMs).toISOString(),
      targetEnvironment,
      healthSha: payload.healthSha,
      persistedCount: payload.persistedCount,
      rejectedStatus: payload.rejectedStatus,
      rejectedPartialPersistedCount: payload.rejectedPartialPersistedCount,
      deduplicated: payload.deduplicated,
      persistedAfterReplay: payload.persistedAfterReplay,
      observerEvidenceRef,
      observationSha256: digest(Buffer.from(raw)),
    }),
    reviewer,
    reviewedAt,
  };
}

export async function produceLaunchLedgerBlock({
  env = process.env,
  client = null,
  root = process.cwd(),
  now = () => new Date(),
  loadAccessibility = null,
} = {}) {
  const argv = Array.isArray(env.PRODUCER_ARGS)
    ? env.PRODUCER_ARGS
    : JSON.parse(env.PRODUCER_ARGS ?? "[]");
  const { block, sha, out } = parseArgs(argv);
  const repository = requiredString(env.GITHUB_REPOSITORY, "GITHUB_REPOSITORY");
  const runId = requiredString(env.GITHUB_RUN_ID, "GITHUB_RUN_ID");
  if (!/^[1-9]\d*$/.test(runId) || candidateTreeSha(root) !== sha)
    fail("workflow must run against the exact frozen candidate checkout");
  const api = client ?? createGitHubClient({ token: env.GITHUB_TOKEN });
  const {
    reviewer,
    reviewedAt,
    run: runFacts,
  } = await readApprovedReviewer(api, { repository, runId, block, sha, env });
  const manifestBytes = Buffer.from(
    requiredString(env.AIVO_RELEASE_MANIFEST, "AIVO_RELEASE_MANIFEST"),
  );
  const manifest = parseJson(
    manifestBytes.toString("utf8"),
    "AIVO_RELEASE_MANIFEST",
  );
  if (manifest.commit !== sha)
    fail("release manifest does not bind the frozen candidate SHA");
  const schemaJournals = parseJson(
    env.AIVO_SCHEMA_JOURNALS,
    "AIVO_SCHEMA_JOURNALS",
  );
  if (
    !schemaJournals ||
    typeof schemaJournals !== "object" ||
    Array.isArray(schemaJournals)
  )
    fail("AIVO_SCHEMA_JOURNALS must be an object");
  const release = launchLedgerBinding({
    sha,
    manifest: { doc: manifest, sha256: digest(manifestBytes) },
    schemaJournals,
  });
  const workflowRun = {
    id: runId,
    attempt: Number(env.GITHUB_RUN_ATTEMPT),
    path: WORKFLOW_PATH,
  };
  const run = {
    id: Number(runId),
    attempt: workflowRun.attempt,
    path: WORKFLOW_PATH,
  };
  let value;
  let focusRequirements = null;
  if (block === "learnerDefects")
    value = await learnerDefects({
      client: api,
      repository,
      sha,
      reviewer,
      reviewedAt,
      env,
    });
  else if (block === "accessibilityMatrix")
    value = await accessibilityMatrix({
      release,
      run,
      sha,
      reviewer,
      reviewedAt,
      env,
      root,
      loadAccessibility,
    });
  else if (block === "focus") {
    const result = focus({
      release,
      sha,
      reviewer,
      reviewedAt,
      root,
      env,
      now,
    });
    value = result.block;
    focusRequirements = result.focusRequirements;
  } else value = analytics({ release, sha, reviewer, reviewedAt, env, now });
  const observedAt = now().toISOString();
  if (Date.parse(observedAt) < Date.parse(reviewedAt))
    fail("Environment approval is later than the observation time");
  if (
    runFacts.run_attempt !== workflowRun.attempt ||
    runFacts.path !== workflowRun.path
  )
    fail("current workflow run attempt/path changed during production");
  const record = {
    schema: "aivo.launch-ledger/v1",
    release,
    observedAt,
    workflowRun,
    [block]: value,
  };
  if (focusRequirements) record.focusRequirements = focusRequirements;
  const output = resolve(root, out);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, `${JSON.stringify(record, null, 2)}\n`);
  return record;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const env = {
    ...process.env,
    PRODUCER_ARGS: JSON.stringify(process.argv.slice(2)),
  };
  produceLaunchLedgerBlock({ env }).catch((error) => {
    process.stderr.write(`${error?.message ?? error}\n`);
    process.exitCode = 1;
  });
}

import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  canonicalJson,
  sha256Hex,
  verifyVerdictIntegrity,
  checkVerdictExpectations,
} from "../ci/candidate-evidence-core.mjs";
import {
  REQUIRED_ENROLLMENT_ROUTES,
  canonicalEnrollmentDeployments,
  protectedObservationProblems,
} from "./protected-observation-core.mjs";
import {
  enrollmentRouteReceiptProblems,
  routeReportFile,
  ROUTE_RECEIPT_SCHEMA,
} from "./enrollment-route-receipts.mjs";

const DIGEST = /^[0-9a-f]{64}$/;
const CANONICAL = Object.freeze({
  "web-checkout": ["web", /^\/api\/billing\/checkout(?:\/session)?$/, "POST"],
  "billing-checkout": ["billing", /^\/api\/billing\/checkout\/session$/, "POST"],
  "free-enrollment": ["billing", /^\/api\/billing\/free\/activate$/, "POST"],
  "subject-enrollment": [
    "web",
    /^\/api\/billing\/learners\/[a-zA-Z0-9-]+\/subjects$/,
    "PUT",
  ],
  "provider-assignment": [
    "billing",
    /^\/api\/billing\/(?:apple\/verify|google\/verify|webhooks\/stripe)$/,
    "POST",
  ],
  "sponsored-seat": ["billing", /^\/api\/billing\/[a-zA-Z0-9-]+\/allocate$/, "POST"],
});
const fail = (message) => {
  throw new Error(message);
};
const valueAt = (value, path) => {
  if (
    !Array.isArray(path) ||
    path.some(
      (part) =>
        !["string", "number"].includes(typeof part) ||
        ["__proto__", "constructor", "prototype"].includes(part),
    )
  )
    fail("invalid readback path");
  return path.reduce((current, part) => current?.[part], value);
};
const httpsUrl = (url) => {
  const parsed = new URL(url);
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.hash
  )
    fail("protected HTTPS origin required");
  return parsed;
};
const credentialHeaders = (refs, env) =>
  Object.fromEntries(
    Object.entries(refs ?? {}).map(([header, variable]) => {
      if (
        !/^[a-zA-Z0-9-]+$/.test(header) ||
        [
          "host",
          "forwarded",
          "x-forwarded-host",
          "x-forwarded-proto",
          "connection",
          "content-length",
          "transfer-encoding",
          "upgrade",
        ].includes(header.toLowerCase()) ||
        !/^AIVO_ROUTE_[A-Z0-9_]+$/.test(variable) ||
        !env[variable] ||
        /[\r\n]/.test(env[variable])
      )
        fail("protected route credential missing");
      return [header, env[variable]];
    }),
  );

export function validateRoutePlan(plan, context) {
  if (context.approval?.verified !== true)
    fail("independent protected environment approval required");
  if (
    plan?.schema !== "aivo.enrollment-route-plan/v1" ||
    !["staging", "production"].includes(plan.environment) ||
    plan.environment !== context.environment ||
    plan.candidateSha !== context.candidate.sha ||
    plan.manifestSha256 !== context.candidate.manifest.sha256 ||
    !DIGEST.test(plan.fixtureAuthorizationSha256 ?? "") ||
    !DIGEST.test(plan.mutationAuthoritySha256 ?? "") ||
    !Number.isSafeInteger(plan.observationWindowMs) ||
    plan.observationWindowMs < 1000 ||
    plan.observationWindowMs * 12 >= 300_000
  )
    fail(
      "approved candidate-bound route plan and measured observation window required",
    );
  for (const service of ["web", "billing"])
    if (httpsUrl(plan.origins?.[service]).origin !== plan.origins[service])
      fail("exact serving origin required");
  if (
    !Array.isArray(plan.providerOrigins) ||
    !plan.providerOrigins.length ||
    plan.providerOrigins.some((origin) => httpsUrl(origin).origin !== origin)
  )
    fail("approved provider origins required");
  if (
    !Array.isArray(plan.routes) ||
    plan.routes.length !== REQUIRED_ENROLLMENT_ROUTES.length
  )
    fail("all six canonical routes required");
  for (const route of REQUIRED_ENROLLMENT_ROUTES) {
    const entries = plan.routes.filter((entry) => entry?.route === route);
    if (entries.length !== 1) fail("duplicate or missing canonical route");
    const entry = entries[0],
      [service, path, method] = CANONICAL[route];
    if (
      entry.service !== service ||
      typeof entry.database?.sql !== "string" ||
      !/^(SELECT|WITH)\b/i.test(entry.database.sql.trim()) ||
      !Array.isArray(entry.database.params)
    )
      fail(
        "canonical route and parameterized read-only database observation required",
      );
    if (
      !plan.providerOrigins.includes(httpsUrl(entry.provider?.url).origin) ||
      !Array.isArray(entry.provider.statePath) ||
      !Array.isArray(entry.provider.writeIdsPath) ||
      !Array.isArray(entry.provider.sandboxAssertion?.path)
    )
      fail("approved provider readback and sandbox assertion required");
    if (
      plan.environment === "staging" &&
      !(
        (entry.provider.sandboxAssertion.path.at(-1) === "livemode" &&
          entry.provider.sandboxAssertion.equals === false) ||
        (entry.provider.sandboxAssertion.path.at(-1) === "environment" &&
          entry.provider.sandboxAssertion.equals === "Sandbox") ||
        (entry.provider.sandboxAssertion.path.at(-1) === "testPurchase" &&
          entry.provider.sandboxAssertion.presence === true)
      )
    )
      fail("staging requires an actual provider sandbox marker");
    credentialHeaders(entry.provider.headers, context.env);
    for (const variant of ["allowed", "denied"]) {
      const request = entry[variant];
      if (
        request?.method !== method ||
        !path.test(request.path ?? "") ||
        request.body === undefined ||
        !request.headers
      )
        fail("actual canonical authenticated route method/fixture required");
      credentialHeaders(request.headers, context.env);
    }
    if (
      !Array.isArray(entry.allowed.expectation?.path) ||
      entry.allowed.expectation.equals === undefined
    )
      fail("completed product response assertion required");
    if (canonicalJson(entry.allowed.body) === canonicalJson(entry.denied.body))
      fail("distinct in-scope/out-of-scope fixture requests required");
  }
  if (plan.environment === "production") {
    const verdict = context.authority;
    const integrity =
      verdict &&
      verifyVerdictIntegrity(verdict, { hmacKey: context.authorityKey });
    if (
      !integrity?.ok ||
      integrity.signature !== "verified" ||
      verdict.decision !== "PHASE_PASS" ||
      sha256Hex(canonicalJson(verdict)) !== plan.mutationAuthoritySha256 ||
      verdict.candidate?.manifest?.sha256 !== plan.manifestSha256 ||
      checkVerdictExpectations(verdict, {
        expectSha: plan.candidateSha,
        expectPhase: "pre-mutation",
        expectEnvironment: "production",
        policy: context.policy,
        policySha256: context.policySha256,
      }).length ||
      !Number.isFinite(Date.parse(verdict.generatedAt)) ||
      context.now() - Date.parse(verdict.generatedAt) < 0 ||
      context.now() - Date.parse(verdict.generatedAt) > 5 * 60_000
    )
      fail(
        "production requires current independently signed P01 pre-mutation authority",
      );
    for (const entry of plan.routes) {
      const assertion = entry.provider.sandboxAssertion;
      if (
        !(
          (assertion.path.at(-1) === "livemode" && assertion.equals === true) ||
          (assertion.path.at(-1) === "environment" &&
            assertion.equals === "Production") ||
          (assertion.path.at(-1) === "testPurchase" &&
            assertion.absence === true)
        )
      )
        fail("production cannot promote a provider sandbox fixture");
    }
  }
}

function snapshot(value) {
  if (
    !value ||
    value.state === undefined ||
    !Array.isArray(value.writeIds) ||
    value.writeIds.some((id) => typeof id !== "string") ||
    new Set(value.writeIds).size !== value.writeIds.length
  )
    fail("audited durable/provider snapshot unavailable");
  return { state: value.state, writeIds: [...value.writeIds].sort() };
}
function outcome(before, after, source) {
  const beforeSha256 = sha256Hex(canonicalJson(before)),
    afterSha256 = sha256Hex(canonicalJson(after));
  const changedEvents = [
    ...new Set([...before.writeIds, ...after.writeIds]),
  ].filter(
    (id) => before.writeIds.includes(id) !== after.writeIds.includes(id),
  ).length;
  return {
    source,
    beforeSha256,
    afterSha256,
    writeCount: Math.max(changedEvents, beforeSha256 === afterSha256 ? 0 : 1),
  };
}

export async function executeEnrollmentRoutes(plan, context, io) {
  validateRoutePlan(plan, context);
  if (
    context.runtime.environment !== plan.environment ||
    context.runtime.repository !== context.repository ||
    protectedObservationProblems(context.runtime, {
      kind: "enrollment-runtime",
      candidate: context.candidate,
      now: context.now(),
      transactionalRoutesVerified: true,
    }).length
  )
    fail(
      "complete current ACTIVE serving inventory required before transactions",
    );
  const identity = {
    candidateSha: plan.candidateSha,
    manifestSha256: plan.manifestSha256,
    repository: context.repository,
    environment: plan.environment,
    images: context.candidate.manifest.doc.images,
    schemaJournals: context.candidate.schemaJournals,
    evidenceClass: "deployed",
  };
  const reportFiles = {};
  const readbacks = async (entry) => {
    const database = snapshot(await io.database(entry.database));
    const raw = await io.provider(
      entry.provider,
      credentialHeaders(entry.provider.headers, context.env),
    );
    const marker = valueAt(raw, entry.provider.sandboxAssertion.path);
    if (
      entry.provider.sandboxAssertion.absence === true
        ? marker !== undefined
        : entry.provider.sandboxAssertion.presence === true
          ? marker === undefined || marker === null
          : canonicalJson(marker) !==
            canonicalJson(entry.provider.sandboxAssertion.equals)
    )
      fail("provider sandbox/readback authority mismatch");
    return {
      database,
      provider: snapshot({
        state: valueAt(raw, entry.provider.statePath),
        writeIds: valueAt(raw, entry.provider.writeIdsPath),
      }),
    };
  };
  for (const entry of plan.routes) {
    const report = {
      ...identity,
      schema: "aivo.enrollment-route-report/v1",
      route: entry.route,
      fixtureAuthorizationSha256: plan.fixtureAuthorizationSha256,
      mutationAuthoritySha256: plan.mutationAuthoritySha256,
    };
    for (const variant of ["allowed", "denied"]) {
      const request = entry[variant];
      await io.serving(plan.origins[entry.service], entry.service, context);
      const before = await readbacks(entry);
      const response = await io.request(
        `${plan.origins[entry.service]}${request.path}`,
        request,
        credentialHeaders(request.headers, context.env),
      );
      // Only observations settle; a product mutation is never retried.
      await io.wait(plan.observationWindowMs);
      const after = await readbacks(entry);
      const code = response.body?.code ?? response.body?.error?.code;
      if (
        variant === "allowed"
          ? ![200, 201, 204].includes(response.status) ||
            canonicalJson(valueAt(response.body, request.expectation.path)) !==
              canonicalJson(request.expectation.equals)
          : response.status !== 409 || code !== "UNSUPPORTED_FEATURE"
      )
        fail(
          `${entry.route}: actual product response did not satisfy ${variant}`,
        );
      report[variant] = {
        completed: variant === "allowed",
        httpStatus: response.status,
        ...(variant === "denied" ? { errorCode: code } : {}),
        requestSha256: sha256Hex(
          canonicalJson({
            method: request.method,
            path: request.path,
            body: request.body,
          }),
        ),
        database: outcome(before.database, after.database, "serving-database"),
        provider: outcome(before.provider, after.provider, "provider-readback"),
      };
      const measured = report[variant];
      if (
        variant === "allowed"
          ? measured.database.writeCount + measured.provider.writeCount === 0
          : measured.database.writeCount !== 0 ||
            measured.provider.writeCount !== 0
      )
        fail(`${entry.route}: measured ${variant} mutation outcome violated`);
    }
    report.observedAt = new Date(context.now()).toISOString();
    const bytes = Buffer.from(`${JSON.stringify(report, null, 2)}\n`);
    reportFiles[routeReportFile(entry.route)] = {
      doc: report,
      sha256: sha256Hex(bytes),
      fromArtifact: true,
      bytes,
    };
  }
  const doc = {
    ...identity,
    schema: ROUTE_RECEIPT_SCHEMA,
    observedAt: new Date(context.now()).toISOString(),
    workflowRun: context.workflowRun,
    receipts: REQUIRED_ENROLLMENT_ROUTES.map((route) => ({
      route,
      reportSha256: reportFiles[routeReportFile(route)].sha256,
    })),
  };
  const problems = enrollmentRouteReceiptProblems(
    { doc, provenance: { reportFiles } },
    {
      candidate: context.candidate,
      repository: context.repository,
      environment: plan.environment,
      now: context.now(),
    },
  );
  if (problems.length) fail(problems.join("; "));
  return { doc, reportFiles };
}

export async function main(env = process.env) {
  const planBytes = readFileSync(env.ENROLLMENT_ROUTE_PLAN_FILE);
  if (sha256Hex(planBytes) !== env.AIVO_ENROLLMENT_ROUTE_PLAN_SHA256)
    fail("protected reviewed plan digest mismatch");
  const manifestBytes = readFileSync(env.RELEASE_MANIFEST_FILE),
    manifest = JSON.parse(manifestBytes);
  const plan = JSON.parse(planBytes),
    registry = JSON.parse(readFileSync("ci/components.json"));
  const credentials = env.AIVO_ROUTE_EXTRA_CREDENTIALS
    ? JSON.parse(env.AIVO_ROUTE_EXTRA_CREDENTIALS)
    : {};
  if (
    Object.entries(credentials).some(
      ([key, value]) =>
        !/^AIVO_ROUTE_[A-Z0-9_]+$/.test(key) || typeof value !== "string",
    )
  )
    fail("invalid protected route credential map");
  const routeEnv = {
    ...Object.fromEntries(
      [
        "AIVO_ROUTE_WEB_AUTH",
        "AIVO_ROUTE_BILLING_AUTH",
        "AIVO_ROUTE_PROVIDER_AUTH",
        "AIVO_ROUTE_PROVIDER_SIGNATURE",
      ].map((key) => [key, env[key]]),
    ),
    ...credentials,
  };
  if (
    manifest.commit !== env.CANDIDATE_SHA ||
    env.AIVO_NAMESPACE !== registry.environments?.[plan.environment]?.namespace
  )
    fail("frozen candidate/serving namespace mismatch");
  const policyBytes = readFileSync("scripts/ci/candidate-evidence-policy.json");
  const context = {
    candidate: {
      sha: env.CANDIDATE_SHA,
      manifest: { doc: manifest, sha256: sha256Hex(manifestBytes) },
      schemaJournals: JSON.parse(readFileSync(env.SCHEMA_JOURNALS_FILE)),
      enrollmentDeployments: canonicalEnrollmentDeployments(registry),
      enrollmentPolicy: {
        policySha256: sha256Hex(
          readFileSync("scripts/release/launch-enrollment-guard.mjs"),
        ),
        readerSha256: sha256Hex(
          readFileSync("scripts/release/launch-enrollment-reader.mjs"),
        ),
      },
    },
    runtime: JSON.parse(readFileSync(env.ENROLLMENT_OBSERVATION_OUT)),
    repository: env.GITHUB_REPOSITORY,
    environment: env.TARGET_ENVIRONMENT,
    env: routeEnv,
    now: Date.now,
    policy: JSON.parse(policyBytes),
    policySha256: sha256Hex(policyBytes),
    authority: env.P01_AUTHORITY_FILE
      ? JSON.parse(readFileSync(env.P01_AUTHORITY_FILE))
      : null,
    authorityKey: env.CANDIDATE_EVIDENCE_HMAC_KEY,
    workflowRun: {
      id: env.GITHUB_RUN_ID,
      path: ".github/workflows/enrollment-route-certification.yml",
      attempt: Number(env.GITHUB_RUN_ATTEMPT),
    },
  };
  if (
    !env.GITHUB_TOKEN ||
    env.GITHUB_REF !== "refs/heads/main" ||
    !/^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPOSITORY ?? "")
  )
    fail("protected main governance API access required");
  const approvalResponse = await fetch(
    `https://api.github.com/repos/${env.GITHUB_REPOSITORY}/environments/enrollment-routes-${env.TARGET_ENVIRONMENT}`,
    {
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!approvalResponse.ok)
    fail("protected environment governance unavailable");
  const approval = await approvalResponse.json();
  const reviewers = approval.protection_rules?.find(
    (rule) => rule.type === "required_reviewers",
  );
  if (
    !reviewers?.reviewers?.length ||
    reviewers.prevent_self_review !== true ||
    !(
      approval.deployment_branch_policy?.protected_branches ||
      approval.deployment_branch_policy?.custom_branch_policies
    )
  )
    fail("independent required reviewers and protected ref policy required");
  context.approval = { verified: true };
  validateRoutePlan(plan, context);
  const require = createRequire(
    join(process.cwd(), "services/billing-svc/package.json"),
  );
  const postgres = require("postgres");
  if (!env.AIVO_ROUTE_DATABASE_URL)
    fail("read-only serving database credential required");
  const db = postgres(env.AIVO_ROUTE_DATABASE_URL, { max: 1 });
  const jsonGet = async (url, headers) => {
    const response = await fetch(url, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) fail("authenticated readback unavailable");
    return response.json();
  };
  try {
    const result = await executeEnrollmentRoutes(plan, context, {
      database: (query) =>
        db.begin("read only", async (sql) => {
          const replica = await sql`SELECT pg_is_in_recovery() AS replica`;
          if (replica[0].replica)
            fail("serving primary database, not a lagging replica, required");
          const rows = await sql.unsafe(query.sql, query.params);
          if (rows.length !== 1)
            fail("scoped complete audited database snapshot required");
          return rows[0].snapshot;
        }),
      provider: (config, headers) => jsonGet(config.url, headers),
      serving: async (origin, service, ctx) => {
        const token = env.AIVO_ENROLLMENT_OBSERVER_TOKEN;
        if (!token || token.length < 32)
          fail("serving observer credential required");
        const state = await jsonGet(
          `${origin}${service === "web" ? "/api/internal/enrollment-runtime" : "/internal/enrollment-runtime"}`,
          { Authorization: `Bearer ${token}` },
        );
        if (
          state.state !== "ACTIVE" ||
          state.candidateSha !== ctx.candidate.sha ||
          state.environment !== ctx.environment ||
          state.repository !== ctx.repository ||
          !DIGEST.test(state.configSha256 ?? "") ||
          state.configSha256 !== state.currentConfigSha256 ||
          state.policySha256 !== ctx.candidate.enrollmentPolicy.policySha256 ||
          state.readerSha256 !== ctx.candidate.enrollmentPolicy.readerSha256 ||
          !Number.isFinite(Date.parse(state.observedAt)) ||
          ctx.now() - Date.parse(state.observedAt) > 300_000 ||
          Date.parse(state.observedAt) > ctx.now()
        )
          fail(
            "actual target origin is not the approved ACTIVE serving candidate",
          );
      },
      request: async (url, request, headers) => {
        const response = await fetch(url, {
          method: request.method,
          headers: { "Content-Type": "application/json", ...headers },
          body:
            typeof request.body === "string"
              ? request.body
              : JSON.stringify(request.body),
          redirect: "error",
          signal: AbortSignal.timeout(30_000),
        });
        return { status: response.status, body: await response.json() };
      },
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    });
    for (const [file, report] of Object.entries(result.reportFiles))
      writeFileSync(join(env.ENROLLMENT_ROUTE_OUT_DIR, file), report.bytes);
    writeFileSync(
      join(env.ENROLLMENT_ROUTE_OUT_DIR, "enrollment-route-receipts.json"),
      `${JSON.stringify(result.doc, null, 2)}\n`,
    );
  } finally {
    await db.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(() => {
    console.error(
      "[enrollment-routes] execution blocked or failed; no qualifying receipt published",
    );
    process.exitCode = 1;
  });

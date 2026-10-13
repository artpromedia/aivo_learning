import assert from "node:assert/strict";
import { test } from "node:test";
import {
  executeEnrollmentRoutes,
  validateRoutePlan,
} from "../execute-enrollment-routes.mjs";
import { REQUIRED_ENROLLMENT_ROUTES } from "../protected-observation-core.mjs";
import * as F from "../../ci/__fixtures__/candidate-evidence/fixtures.mjs";
import {
  canonicalJson,
  evaluateCandidate,
  sealVerdict,
  sha256Hex,
} from "../../ci/candidate-evidence-core.mjs";

// Synthetic transport fixtures only. No deployed route/provider qualification.
function fixture() {
  let time = Date.parse("2026-10-13T12:00:00Z"),
    calls = 0;
  const sha = "a".repeat(40),
    digest = "b".repeat(64);
  const deployments = ["web", "billing"].map((service) => ({
    name: service,
    service,
    imageKey: service,
  }));
  const images = Object.fromEntries(
    deployments.map((entry) => [entry.name, { digest: `sha256:${digest}` }]),
  );
  const candidate = {
    sha,
    manifest: { sha256: digest, doc: { images } },
    schemaJournals: {},
    enrollmentDeployments: deployments,
    enrollmentPolicy: { policySha256: digest, readerSha256: digest },
  };
  const runtime = {
    schema: "aivo.protected-launch-observation/v1",
    kind: "enrollment-runtime",
    candidateSha: sha,
    manifestSha256: digest,
    repository: "fixture/repo",
    environment: "staging",
    images,
    schemaJournals: {},
    observedAt: new Date(time).toISOString(),
    payload: {
      routeExecutions: [],
      inventory: deployments.map((entry) => ({
        ...entry,
        replicas: 1,
        podUids: [`pod-${entry.name}`],
      })),
      workers: deployments.map((entry) => ({
        deployment: entry.name,
        service: entry.service,
        imageKey: entry.imageKey,
        podUid: `pod-${entry.name}`,
        ready: true,
        imageId: `fixture@sha256:${digest}`,
        snapshot: {
          state: "ACTIVE",
          workerId: `pod-${entry.name}`,
          candidateSha: sha,
          repository: "fixture/repo",
          environment: "staging",
          policySha256: digest,
          readerSha256: digest,
          configSha256: digest,
          currentConfigSha256: digest,
          observedAt: new Date(time).toISOString(),
        },
      })),
    },
  };
  const paths = [
    "/api/billing/checkout/session",
    "/api/billing/checkout/session",
    "/api/billing/free/activate",
    "/api/billing/learners/fixture-learner/subjects",
    "/api/billing/apple/verify",
    "/api/billing/fixture-tenant/allocate",
  ];
  const counts = Object.fromEntries(
    REQUIRED_ENROLLMENT_ROUTES.map((route) => [route, 0]),
  );
  const plan = {
    schema: "aivo.enrollment-route-plan/v1",
    environment: "staging",
    candidateSha: sha,
    manifestSha256: digest,
    fixtureAuthorizationSha256: digest,
    mutationAuthoritySha256: digest,
    observationWindowMs: 1000,
    origins: { web: "https://web.invalid", billing: "https://billing.invalid" },
    providerOrigins: ["https://provider.invalid"],
    routes: REQUIRED_ENROLLMENT_ROUTES.map((route, i) => ({
      route,
      service: [0, 3].includes(i) ? "web" : "billing",
      database: { sql: "SELECT $1 AS snapshot", params: [route] },
      provider: {
        url: `https://provider.invalid/${route}`,
        statePath: ["state"],
        writeIdsPath: ["writeIds"],
        sandboxAssertion: { path: ["livemode"], equals: false },
        headers: { Authorization: "AIVO_ROUTE_AUTH" },
      },
      ...Object.fromEntries(
        ["allowed", "denied"].map((variant) => [
          variant,
          {
            method: route === "subject-enrollment" ? "PUT" : "POST",
            path: paths[i],
            body: { fixture: variant, route },
            headers: { Authorization: "AIVO_ROUTE_AUTH" },
            ...(variant === "allowed"
              ? { expectation: { path: ["ok"], equals: true } }
              : {}),
          },
        ]),
      ),
    })),
  };
  const context = {
    candidate,
    runtime,
    repository: "fixture/repo",
    environment: "staging",
    approval: { verified: true },
    now: () => time,
    env: { AIVO_ROUTE_AUTH: "synthetic-only" },
    workflowRun: {
      id: "1",
      path: ".github/workflows/enrollment-route-certification.yml",
      attempt: 1,
    },
  };
  const state = (route) => ({
    state: [counts[route]],
    writeIds: counts[route] ? [`synthetic-${counts[route]}`] : [],
  });
  const io = {
    serving: async () => {},
    database: async (query) => state(query.params[0]),
    provider: async (config) => ({
      ...state(config.url.split("/").at(-1)),
      livemode: false,
    }),
    request: async (_url, request) => {
      calls++;
      if (request.body.route === "subject-enrollment" && request.method !== "PUT") return { status: 405, body: {} };
      if (request.body.fixture === "allowed") {
        counts[request.body.route]++;
        return { status: 201, body: { ok: true } };
      }
      return { status: 409, body: { code: "UNSUPPORTED_FEATURE" } };
    },
    wait: async (ms) => {
      time += ms;
    },
  };
  return { plan, context, io, calls: () => calls, counts };
}

test("parameterized executor executes all six actual route paths once per variant and measures readbacks", async () => {
  const f = fixture(),
    result = await executeEnrollmentRoutes(f.plan, f.context, f.io);
  assert.equal(f.calls(), 12);
  assert.equal(result.doc.receipts.length, 6);
  for (const report of Object.values(result.reportFiles)) {
    assert.equal(report.doc.allowed.completed, true);
    assert.equal(report.doc.denied.database.writeCount, 0);
    assert.equal(report.doc.denied.provider.writeCount, 0);
    assert.match(report.sha256, /^[a-f0-9]{64}$/);
  }
});

for (const [name, change] of [
  [
    "wrong candidate",
    (f) => {
      f.plan.candidateSha = "e".repeat(40);
    },
  ],
  [
    "missing independent approval",
    (f) => {
      delete f.context.approval;
    },
  ],
  [
    "origin header override",
    (f) => {
      f.plan.routes[0].allowed.headers.Host = "AIVO_ROUTE_AUTH";
    },
  ],
  [
    "wrong manifest",
    (f) => {
      f.plan.manifestSha256 = "e".repeat(64);
    },
  ],
  [
    "unknown route",
    (f) => {
      f.plan.routes[0].route = "invented";
    },
  ],
  [
    "duplicate route",
    (f) => {
      f.plan.routes[1] = f.plan.routes[0];
    },
  ],
  [
    "noncanonical path",
    (f) => {
      f.plan.routes[0].allowed.path = "/api/admin/delete";
    },
  ],
  [
    "wrong service",
    (f) => {
      f.plan.routes[0].service = "billing";
    },
  ],
  [
    "provider origin",
    (f) => {
      f.plan.routes[0].provider.url = "https://other.invalid/state";
    },
  ],
  [
    "live provider in staging",
    (f) => {
      f.plan.routes[0].provider.sandboxAssertion.equals = true;
    },
  ],
  [
    "missing credential",
    (f) => {
      f.context.env = {};
    },
  ],
  [
    "mutable database query",
    (f) => {
      f.plan.routes[0].database.sql = "DELETE FROM rows";
    },
  ],
  [
    "same scope fixture",
    (f) => {
      f.plan.routes[0].denied.body = f.plan.routes[0].allowed.body;
    },
  ],
  [
    "missing scope approval",
    (f) => {
      f.plan.fixtureAuthorizationSha256 = null;
    },
  ],
  [
    "production without P01 authority",
    (f) => {
      f.plan.environment = f.context.environment = "production";
    },
  ],
  [
    "legacy serving worker",
    (f) => {
      f.context.runtime.payload.workers[0].snapshot.state = "LEGACY";
    },
  ],
  [
    "partial inventory",
    (f) => {
      f.context.runtime.payload.workers.pop();
    },
  ],
])
  test(`${name} blocks before any product mutation`, async () => {
    const f = fixture();
    change(f);
    await assert.rejects(executeEnrollmentRoutes(f.plan, f.context, f.io));
    assert.equal(f.calls(), 0);
  });

test("waiting or blocked allowed response fails without retry or a wait-state PASS", async () => {
  const f = fixture();
  let calls = 0;
  f.io.request = async () => {
    calls++;
    return { status: 202, body: { ok: true } };
  };
  await assert.rejects(
    executeEnrollmentRoutes(f.plan, f.context, f.io),
    /actual product response/,
  );
  assert.equal(calls, 1);
});

test("denied durable/provider mutation aborts before later route transactions", async () => {
  const f = fixture(),
    request = f.io.request;
  f.io.request = async (url, input, headers) => {
    if (input.body.fixture === "denied") f.counts[input.body.route]++;
    return request(url, input, headers);
  };
  await assert.rejects(
    executeEnrollmentRoutes(f.plan, f.context, f.io),
    /mutation outcome/,
  );
  assert.equal(f.calls(), 2);
});

test("production authority cannot be an unsigned operator assertion", () => {
  const f = fixture();
  f.plan.environment = f.context.environment = "production";
  f.context.authority = { decision: "PHASE_PASS" };
  assert.throws(
    () => validateRoutePlan(f.plan, f.context),
    /independently signed P01/,
  );
});

test("canonical subject PUT executes both variants; POST is rejected before any mutation", async () => {
  const f = fixture(), methods = [], request = f.io.request;
  f.io.request = async (url, input, headers) => { if (input.body.route === "subject-enrollment") methods.push(input.method); return request(url, input, headers); };
  await executeEnrollmentRoutes(f.plan, f.context, f.io);
  assert.deepEqual(methods, ["PUT", "PUT"]);
  for (const variant of ["allowed", "denied"]) {
    const wrong = fixture(); wrong.plan.routes[3][variant].method = "POST";
    await assert.rejects(executeEnrollmentRoutes(wrong.plan, wrong.context, wrong.io), /canonical authenticated route method/);
    assert.equal(wrong.calls(), 0);
  }
});

test("wrong methods on the remaining canonical POST routes are rejected before mutations", async () => {
  for (const index of [0, 1, 2, 4, 5]) {
    const f = fixture(); f.plan.routes[index].allowed.method = "PUT";
    await assert.rejects(executeEnrollmentRoutes(f.plan, f.context, f.io), /canonical authenticated route method/);
    assert.equal(f.calls(), 0);
  }
});

function signedProductionFixture() {
  const f = fixture(),
    candidate = F.candidate();
  const authority = sealVerdict(
    evaluateCandidate({
      policy: F.policy(),
      policySha256: F.POLICY_SHA,
      phase: "pre-mutation",
      candidate,
      scope: F.fullScope(),
      snapshot: F.completeSnapshot("pre-mutation", { cand: candidate }),
      context: { dbCertification: F.DB_CERT, dbCertificationFloor: F.DB_CERT },
      currentRun: F.CURRENT_RUN,
      evaluator: F.evaluatorFor("pre-mutation"),
      now: F.NOW,
    }),
    { hmacKey: F.HMAC_KEY },
  );
  assert.equal(authority.decision, "PHASE_PASS");
  Object.assign(f.context, {
    candidate,
    environment: "production",
    authority,
    authorityKey: F.HMAC_KEY,
    policy: F.policy(),
    policySha256: F.POLICY_SHA,
    now: () => F.NOW,
  });
  Object.assign(f.plan, {
    candidateSha: candidate.sha,
    manifestSha256: candidate.manifest.sha256,
    environment: "production",
    mutationAuthoritySha256: sha256Hex(canonicalJson(authority)),
  });
  return f;
}

test("independent signed P01 authority enables only correctly bound non-sandbox production configuration", () => {
  const f = signedProductionFixture();
  for (const entry of f.plan.routes)
    entry.provider.sandboxAssertion.equals = true;
  assert.doesNotThrow(() => validateRoutePlan(f.plan, f.context));
  f.plan.manifestSha256 = "e".repeat(64);
  assert.throws(() => validateRoutePlan(f.plan, f.context));
});

test("signed P01 authority still cannot promote provider sandbox fixtures to production", () => {
  const f = signedProductionFixture();
  assert.throws(() => validateRoutePlan(f.plan, f.context), /cannot promote/);
});

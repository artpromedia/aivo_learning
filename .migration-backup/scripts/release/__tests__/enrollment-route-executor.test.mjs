import assert from "node:assert/strict";
import { test } from "node:test";
import {
  executeEnrollmentRoutes,
  loadRouteCertificationContext,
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

import { fixture } from "./enrollment-route-executor.fixture.mjs";

test("route certification rejects a null registered issuer workflow ID", async () => {
  const requirementsBytes = Buffer.from(JSON.stringify({
    conditions: [
      {
        id: "enrollment.runtime-enforcement",
        certificationProducer: { workflowId: null },
      },
    ],
  }));
  await assert.rejects(
    loadRouteCertificationContext(
      { authorizationClass: "CERTIFICATION_ONLY", environment: "production" },
      { environment: "production" },
      {
        env: {
          AIVO_CERTIFICATION_WEB_PERMIT_HMAC_KEY: "web",
          AIVO_CERTIFICATION_BILLING_PERMIT_HMAC_KEY: "billing",
          PRODUCTION_CERTIFICATE_HMAC_KEY: "p11",
          AIVO_APPROVED_OFFER_BINDINGS: "catalog",
        },
        client: {},
        requirementsBytes,
        matrixBytes: Buffer.from("{}"),
      },
    ),
    /registered numeric issuer workflow ID required/,
  );
});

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
    "Stripe webhook is not a provider-assignment route",
    (f) => {
      const route = f.plan.routes.find((entry) => entry.route === "provider-assignment");
      route.allowed.path = "/api/billing/webhooks/stripe";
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

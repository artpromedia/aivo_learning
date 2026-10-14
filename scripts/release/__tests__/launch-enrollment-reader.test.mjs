import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  createEnrollmentReader,
  canonicalOfferJson,
} from "../launch-enrollment-reader.mjs";

const sha = "a".repeat(40),
  repository = "unit-fixture/repository",
  targetEnvironment = "test";
const now = Date.parse("2026-10-13T12:00:00Z");
const scope = {
  curriculum: "us-ccss",
  subject: "math",
  gradeBand: "3-5",
  language: "en",
  learningProfile: "functioning:standard",
  device: "web",
  connectivity: "online",
};
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function fixture(run, mutate = () => {}) {
  const dir = await mkdtemp(join(tmpdir(), "p07-reader-")),
    key = randomBytes(32).toString("hex");
  const requirements = JSON.stringify({
    journeys: [],
    conditions: [
      {
        id: "enrollment.runtime-enforcement",
        certificationProducer: { workflowId: null },
      },
    ],
  });
  const matrix = JSON.stringify({
    schema: "aivo.launch-coverage/v1",
    slices: [
      {
        id: "math",
        dimensions: Object.fromEntries(
          Object.entries(scope).map(([name, value]) => [name, [value]]),
        ),
      },
    ],
  });
  const catalog = {
    schema: "aivo.approved-enrollment-offers/v1",
    candidateSha: sha,
    repository,
    targetEnvironment,
    requirementsSha256: digest(requirements),
    matrixSha256: digest(matrix),
    approvedBy: "unit-fixture-reviewer",
    approvedAt: "2026-10-13T11:00:00Z",
    expiresAt: "2026-10-14T00:00:00Z",
    offers: [
      {
        planId: "pro",
        operations: ["checkout"],
        paymentProviders: ["stripe"],
        scopeMode: "full-offer",
        sliceIds: ["math"],
      },
    ],
  };
  catalog.offers[0].prelearnerScope = scope;
  mutate(catalog);
  const signed = {
    ...catalog,
    integrity: {
      hmac: createHmac("sha256", key)
        .update(canonicalOfferJson(catalog))
        .digest("hex"),
    },
  };
  const env = {
    AIVO_RELEASE_SHA: sha,
    AIVO_RELEASE_REPOSITORY: repository,
    AIVO_RELEASE_ENVIRONMENT: targetEnvironment,
    AIVO_P11_CERTIFICATE: join(dir, "certificate.json"),
    AIVO_RELEASE_REQUIREMENTS: join(dir, "requirements.json"),
    AIVO_RELEASE_MATRIX: join(dir, "matrix.json"),
    AIVO_OFFER_BINDINGS: join(dir, "offers.json"),
    AIVO_OFFER_BINDINGS_HMAC_KEY: key,
    PRODUCTION_CERTIFICATE_HMAC_KEY: randomBytes(32).toString("hex"),
    AIVO_P11_MAX_AGE_HOURS: "24",
  };
  try {
    await Promise.all(
      [
        [env.AIVO_P11_CERTIFICATE, "{}"],
        [env.AIVO_RELEASE_REQUIREMENTS, requirements],
        [env.AIVO_RELEASE_MATRIX, matrix],
        [env.AIVO_OFFER_BINDINGS, JSON.stringify(signed)],
      ].map(([path, bytes]) => writeFile(path, bytes)),
    );
    const reader = await createEnrollmentReader({
      env,
      policyRoot: resolve("scripts/release"),
      now: () => now,
    });
    await run({ reader, env, signed, requirements, matrix });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
const request = {
  operation: "checkout",
  tenantId: "fixture-tenant",
  learnerId: null,
  planId: "pro",
};

test("positive subject selections require explicit signed bindings, not a plan-only verdict", async () => {
  await fixture(async ({ reader }) => {
    assert.deepEqual(
      await reader.resolveInput({}, { ...request, subjects: ["math"] }),
      {},
    );
    assert.deepEqual(
      await reader.resolveInput({}, { ...request, subjects: ["not-approved"] }),
      {},
    );
  });
});
test("each bound subject retains the whole offer and server dimensions; client scope cannot replace them", async () => {
  await fixture(
    async ({ reader }) => {
      const inputs = await reader.resolveInput(
        {},
        {
          ...request,
          subjects: ["selection-math", "selection-english"],
          scope: "client-forgery",
        },
      );
      assert.equal(inputs.length, 2);
      assert.deepEqual(
        inputs.map((input) => input.scope.subject),
        ["math", "english"],
      );
      for (const input of inputs) {
        assert.deepEqual(input.offer.sliceIds, ["math"]);
        assert.equal(input.scope.gradeBand, scope.gradeBand);
        assert.equal(input.authority.expectSha, sha);
      }
      assert.deepEqual(
        await reader.resolveInput(
          {},
          { ...request, subjects: ["selection-math", "selection-math"] },
        ),
        {},
      );
    },
    (catalog) => {
      catalog.offers[0].subjectBindings = {
        "selection-math": "math",
        "selection-english": "english",
      };
    },
  );
});

test("reader binds exact protected bytes and explicitly approved full-offer prelearner scope", async () =>
  fixture(async ({ reader, requirements, matrix }) => {
    const input = await reader.resolveInput(
      {},
      {
        ...request,
        authority: "client-forgery",
        scope: "client-forgery",
        offer: "client-forgery",
      },
    );
    assert.equal(String(input.requirementsBytes), requirements);
    assert.equal(String(input.matrixBytes), matrix);
    assert.deepEqual(input.offer, { sliceIds: ["math"] });
    assert.deepEqual(input.scope, scope);
    assert.equal(input.authority.expectSha, sha);
    assert.deepEqual(input.authority.certificate, {}); // A reader is not P11 GO authority.
  }));
test("reader denies a certification permit when the issuer workflow ID is unregistered", async () =>
  fixture(async ({ reader, env }) => {
    const permitPath = join(dirname(env.AIVO_P11_CERTIFICATE), "permit.json");
    const verdictPath = join(dirname(env.AIVO_P11_CERTIFICATE), "verdict.json");
    const policyPath = join(dirname(env.AIVO_P11_CERTIFICATE), "policy.json");
    env.AIVO_CERTIFICATION_PERMIT_FILE = permitPath;
    env.AIVO_P01_PRE_MUTATION_VERDICT = verdictPath;
    env.AIVO_P01_POLICY = policyPath;
    await Promise.all([
      writeFile(permitPath, JSON.stringify({ service: "web", issuer: { workflowId: 43 } })),
      writeFile(verdictPath, "{}"),
      writeFile(policyPath, "{}"),
    ]);
    const input = await reader.resolveInput(
      {},
      { ...request, certificationToken: "x".repeat(43) },
    );
    assert.equal(Object.hasOwn(input, "certification"), false);
  }));
test("unknown plan/operation and ambiguous duplicate offers cannot select release scope", async () => {
  await fixture(async ({ reader }) => {
    assert.deepEqual(
      await reader.resolveInput({}, { ...request, planId: "unapproved" }),
      {},
    );
    assert.deepEqual(
      await reader.resolveInput(
        {},
        { ...request, operation: "sponsored-seat" },
      ),
      {},
    );
  });
  await fixture(
    async ({ reader }) =>
      assert.deepEqual(await reader.resolveInput({}, request), {}),
    (catalog) => catalog.offers.push({ ...catalog.offers[0] }),
  );
});
test("learner-bound prelearner sale remains denied, and client learner dimensions cannot replace server scope", async () => {
  await fixture(
    async ({ reader }) => {
      const input = await reader.resolveInput({}, request);
      assert.equal(input.scope, null);
    },
    (catalog) => {
      catalog.offers[0].scopeMode = "learner-bound";
    },
  );
  await fixture(async ({ reader }) => {
    const input = await reader.resolveInput(
      {},
      { ...request, learnerId: "fixture-learner", scope },
    );
    assert.equal(input.scope, null);
  });
});
test("tampered signed catalog and post-evaluation matrix mutation are rejected", async () =>
  fixture(async ({ reader, env, signed, matrix }) => {
    await writeFile(
      env.AIVO_OFFER_BINDINGS,
      JSON.stringify({ ...signed, approvedBy: "forged" }),
    );
    await assert.rejects(reader.resolveInput({}, request), /signature invalid/);
    await writeFile(env.AIVO_OFFER_BINDINGS, JSON.stringify(signed));
    await writeFile(env.AIVO_RELEASE_MATRIX, matrix + " ");
    await assert.rejects(reader.resolveInput({}, request), /release identity/);
  }));
for (const [name, mutate] of [
  ["candidate", (c) => (c.candidateSha = "b".repeat(40))],
  ["environment", (c) => (c.targetEnvironment = "production")],
  ["repository", (c) => (c.repository = "other/repo")],
  ["absent reviewer", (c) => (c.approvedBy = "")],
  ["future review", (c) => (c.approvedAt = "2026-10-14T00:00:00Z")],
  ["expired offer", (c) => (c.expiresAt = "2026-10-12T00:00:00Z")],
]) {
  test(`signed but wrong ${name} cannot activate an offer`, async () =>
    fixture(
      async ({ reader }) =>
        assert.rejects(reader.resolveInput({}, request), /release identity/),
      mutate,
    ));
}
test("missing protected configuration cannot activate the reader", async () =>
  assert.rejects(
    createEnrollmentReader({ env: {}, policyRoot: resolve("scripts/release") }),
    /requires protected/,
  ));

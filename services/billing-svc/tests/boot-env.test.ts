/**
 * Boot-guard exemplar test — billing-svc's production env preflight.
 *
 * Verifies the fail-closed contract of assertServiceProductionEnv against the
 * service's real spec list (PRODUCTION_ENV_SPECS, exported by src/index.ts):
 * production refuses to boot on missing, placeholder, or localhost
 * configuration, while development only reports. No database needed.
 */
import { describe, it, test } from "node:test";
import assert from "node:assert";

const GOOD_ENV = {
  DATABASE_URL: "postgres://billing:s3cr3t-pass@db.internal:5432/aivo?sslmode=require",
  INTERNAL_SERVICE_KEY: "f3a9c2e14b7d86a05e91c47d2b38f6a1",
  STRIPE_SECRET_KEY: "sk_live_4eC39HqLyjWDarjtT1zdp7dc",
  STRIPE_WEBHOOK_SECRET: "whsec_8f2b1c9d4e7a605b3f1d2c8a9e4b7d61",
} as NodeJS.ProcessEnv;

async function bootstrap() {
  const { assertServiceProductionEnv } = await import("@aivo/security");
  const { PRODUCTION_ENV_SPECS } = await import("../src/index.js");
  return { assertServiceProductionEnv, PRODUCTION_ENV_SPECS };
}

/** Run fn with NODE_ENV forced to a value, restoring the original after. */
async function withNodeEnv(nodeEnv: string, fn: () => void | Promise<void>) {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = nodeEnv;
  try {
    await fn();
  } finally {
    if (prev === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prev;
  }
}

test("production boot passes with complete, well-formed env", async () => {
  const { assertServiceProductionEnv, PRODUCTION_ENV_SPECS } = await bootstrap();
  await withNodeEnv("production", () => {
    const report = assertServiceProductionEnv("billing-svc", PRODUCTION_ENV_SPECS, {
      ...GOOD_ENV,
    });
    assert.strictEqual(report.ok, true);
    assert.deepStrictEqual(report.problems, []);
  });
});

test("production refuses to boot when DATABASE_URL is missing", async () => {
  const { assertServiceProductionEnv, PRODUCTION_ENV_SPECS } = await bootstrap();
  await withNodeEnv("production", () => {
    const env = { ...GOOD_ENV };
    delete env.DATABASE_URL;
    assert.throws(
      () => assertServiceProductionEnv("billing-svc", PRODUCTION_ENV_SPECS, env),
      /DATABASE_URL is not set/,
    );
  });
});

test("production refuses a known dev-placeholder Stripe key", async () => {
  const { assertServiceProductionEnv, PRODUCTION_ENV_SPECS } = await bootstrap();
  await withNodeEnv("production", () => {
    assert.throws(
      () =>
        assertServiceProductionEnv("billing-svc", PRODUCTION_ENV_SPECS, {
          ...GOOD_ENV,
          STRIPE_SECRET_KEY: "dev-secret-stripe-key-not-real",
        }),
      /STRIPE_SECRET_KEY carries a known development placeholder/,
    );
  });
});

test("production refuses a localhost DATABASE_URL", async () => {
  const { assertServiceProductionEnv, PRODUCTION_ENV_SPECS } = await bootstrap();
  await withNodeEnv("production", () => {
    assert.throws(
      () =>
        assertServiceProductionEnv("billing-svc", PRODUCTION_ENV_SPECS, {
          ...GOOD_ENV,
          DATABASE_URL: "postgres://postgres:postgres@localhost:5432/aivo",
        }),
      /DATABASE_URL points at a local development address/,
    );
  });
});

test("staging is prod-like: short internal key refuses to boot", async () => {
  const { assertServiceProductionEnv, PRODUCTION_ENV_SPECS } = await bootstrap();
  await withNodeEnv("staging", () => {
    assert.throws(
      () =>
        assertServiceProductionEnv("billing-svc", PRODUCTION_ENV_SPECS, {
          ...GOOD_ENV,
          INTERNAL_SERVICE_KEY: "short",
        }),
      /INTERNAL_SERVICE_KEY is shorter than/,
    );
  });
});

test("development never throws — it reports and lets the service boot", async () => {
  const { assertServiceProductionEnv, PRODUCTION_ENV_SPECS } = await bootstrap();
  await withNodeEnv("development", () => {
    const report = assertServiceProductionEnv("billing-svc", PRODUCTION_ENV_SPECS, {});
    assert.strictEqual(report.ok, false);
    assert.ok(report.problems.some((p: string) => p.includes("DATABASE_URL is not set")));
  });
});

// ── typed boot-env contract (assertBootEnv) — the second, stricter check ──
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../src/boot-env.js";

describe("billing-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "DATABASE_URL is required but unset",
      "STRIPE_SECRET_KEY is required but unset",
      "STRIPE_WEBHOOK_SECRET is required but unset",
      "INTERNAL_SERVICE_KEY is required but unset",
      "AIVO_INTERNAL_SECRET is required but unset",
      "JWT_PUBLIC_KEY is required but unset",
      "RTDN_PUSH_TOKEN is required but unset",
    ]);
  });

  it("rejects weak/placeholder provider secrets in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        DATABASE_URL: "postgres://billing:pw@db:5432/billing",
        STRIPE_SECRET_KEY: "sk_test_placeholder",
        STRIPE_WEBHOOK_SECRET: "whsec_a_realistic_signing_secret",
        INTERNAL_SERVICE_KEY: "an-actually-long-internal-key",
        AIVO_INTERNAL_SECRET: "another-long-internal-secret",
        JWT_PUBLIC_KEY: "-----BEGIN PUBLIC KEY-----\nMIIBIjAN…\n-----END PUBLIC KEY-----",
        RTDN_PUSH_TOKEN: "a-long-random-rtdn-push-secret",
        IDENTITY_SVC_URL: "not a url",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "STRIPE_SECRET_KEY looks like a placeholder/default value — set a real secret",
      "IDENTITY_SVC_URL is not a valid URL",
    ]);
  });

  // Every authenticated billing route verifies bearer JWTs against this key;
  // without it initKeys throws at request time and each admin call collapses
  // to an opaque 401 while the pod reports healthy (the coupon-create
  // HTTP_401 failure mode). The contract must catch it at BOOT instead.
  it("rejects a JWT_PUBLIC_KEY that is not a PEM public key", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        DATABASE_URL: "postgres://billing:pw@db:5432/billing",
        STRIPE_SECRET_KEY: "sk_live_4eC39HqLyjWDarjtT1zdp7dc",
        STRIPE_WEBHOOK_SECRET: "whsec_a_realistic_signing_secret",
        INTERNAL_SERVICE_KEY: "an-actually-long-internal-key",
        AIVO_INTERNAL_SECRET: "another-long-internal-secret",
        JWT_PUBLIC_KEY: "not-a-pem",
        RTDN_PUSH_TOKEN: "a-long-random-rtdn-push-secret",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, ["JWT_PUBLIC_KEY must be a PEM (SPKI) public key"]);
  });

  it("is quiet in test env with nothing configured", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "test",
      collect: true,
    });
    assert.deepEqual(problems, []);
  });
});

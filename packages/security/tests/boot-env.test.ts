import { test } from "node:test";
import assert from "node:assert/strict";
import { assertBootEnv, BootEnvError, type BootEnvContract } from "../src/boot-env.js";

const CONTRACT: BootEnvContract = {
  service: "example-svc",
  vars: [
    { name: "DATABASE_URL", kind: "postgres-url" },
    { name: "REDIS_URL", kind: "redis-url" },
    { name: "NATS_URL", kind: "nats-url" },
    { name: "S3_BUCKET", kind: "s3-bucket" },
    { name: "JWT_SECRET", kind: "secret", minLength: 32 },
    { name: "BILLING_SVC_URL", kind: "url" },
  ],
  forbiddenValues: { AI_PROVIDER: ["mock", "deterministic", "fake"] },
};

const GOOD_ENV = {
  DATABASE_URL: "postgres://user:pw@db.internal:5432/aivo",
  REDIS_URL: "rediss://redis.internal:6380",
  NATS_URL: "nats://nats.internal:4222",
  S3_BUCKET: "aivo-prod-artifacts",
  JWT_SECRET: "1b7cbe3a9d2f4e6a8c0b2d4f6a8c0e2f4a6b8d0c",
  BILLING_SVC_URL: "http://billing-svc:3000",
  AI_PROVIDER: "anthropic",
} as unknown as NodeJS.ProcessEnv;

test("a complete production env passes", () => {
  const problems = assertBootEnv(CONTRACT, { env: GOOD_ENV, nodeEnv: "production", collect: true });
  assert.deepEqual(problems, []);
});

test("missing required backing stores fail in production", () => {
  const env = { ...GOOD_ENV } as Record<string, string>;
  delete env.DATABASE_URL;
  delete env.REDIS_URL;
  delete env.NATS_URL;
  delete env.S3_BUCKET;
  const problems = assertBootEnv(CONTRACT, {
    env: env as NodeJS.ProcessEnv,
    nodeEnv: "production",
    collect: true,
  });
  assert.equal(problems.length, 4);
  assert.throws(
    () => assertBootEnv(CONTRACT, { env: env as NodeJS.ProcessEnv, nodeEnv: "production" }),
    BootEnvError
  );
});

test("weak, short and placeholder secrets are rejected in production", () => {
  for (const bad of ["changeme", "aivo-dev-cookie-secret-change-me", "secret", "short"]) {
    const env = { ...GOOD_ENV, JWT_SECRET: bad } as NodeJS.ProcessEnv;
    const problems = assertBootEnv(CONTRACT, { env, nodeEnv: "production", collect: true });
    assert.equal(problems.length, 1, `expected rejection for secret "${bad}"`);
  }
});

test("staging enforces like production", () => {
  const env = { ...GOOD_ENV, JWT_SECRET: "placeholder" } as NodeJS.ProcessEnv;
  assert.throws(() => assertBootEnv(CONTRACT, { env, nodeEnv: "staging" }), BootEnvError);
});

test("mock providers are forbidden in production", () => {
  const env = { ...GOOD_ENV, AI_PROVIDER: "mock" } as NodeJS.ProcessEnv;
  const problems = assertBootEnv(CONTRACT, { env, nodeEnv: "production", collect: true });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /mock\/deterministic provider/);
});

test("development logs instead of throwing and tolerates missing vars", () => {
  const logged: string[] = [];
  const problems = assertBootEnv(CONTRACT, {
    env: {} as NodeJS.ProcessEnv,
    nodeEnv: "development",
    log: (m) => logged.push(m),
  });
  assert.equal(problems.length, 0, "nothing is required in dev by default");
});

test("malformed store URLs are rejected", () => {
  const env = {
    ...GOOD_ENV,
    DATABASE_URL: "mysql://nope",
    REDIS_URL: "http://not-redis",
    NATS_URL: "redis://not-nats",
  } as NodeJS.ProcessEnv;
  const problems = assertBootEnv(CONTRACT, { env, nodeEnv: "production", collect: true });
  assert.equal(problems.length, 3);
});

test("requiredInDev makes a var mandatory in development too", () => {
  const contract: BootEnvContract = {
    service: "x",
    vars: [{ name: "MUST_HAVE", kind: "string", requiredInDev: true }],
  };
  const problems = assertBootEnv(contract, {
    env: {} as NodeJS.ProcessEnv,
    nodeEnv: "development",
    collect: true,
  });
  assert.equal(problems.length, 1);
});

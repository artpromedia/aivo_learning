/**
 * B15 (G-055): Google RTDN accepted ANY push when RTDN_PUSH_TOKEN was unset,
 * and boot did not require it. Production/staging now refuse to boot without
 * it, and the route refuses every push there while it is unset; dev/test
 * keep the optional shared secret. No database needed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../src/boot-env.js";
import { registerGooglePlayRoutes, rtdnPushTokenOk } from "../src/routes/google-play.js";
import { GoogleNotConfiguredError } from "../src/lib/google.js";

const PEM = "-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE\n-----END PUBLIC KEY-----";
const GOOD_ENV: NodeJS.ProcessEnv = {
  DATABASE_URL: "postgres://billing:s3cr3t-pass@db.internal:5432/aivo",
  STRIPE_SECRET_KEY: "sk_live_4eC39HqLyjWDarjtT1zdp7dc",
  STRIPE_WEBHOOK_SECRET: "whsec_8f2b1c9d4e7a605b3f1d2c8a9e4b7d61",
  INTERNAL_SERVICE_KEY: "f3a9c2e14b7d86a05e91c47d2b38f6a1",
  AIVO_INTERNAL_SECRET: "9b1e4c7a2d8f60b35e1c9a7d4b2f8e06",
  JWT_PUBLIC_KEY: PEM,
  RTDN_PUSH_TOKEN: "c41f7a9e2b6d08f53a1e7c9b4d2f6a80",
};

const req = (token?: string) => ({ query: token === undefined ? {} : { token } }) as any;

test("production boot requires RTDN_PUSH_TOKEN", () => {
  const ok = assertBootEnv(bootEnvContract, { env: GOOD_ENV, nodeEnv: "production", collect: true });
  assert.deepEqual(ok, []);
  const env = { ...GOOD_ENV };
  delete env.RTDN_PUSH_TOKEN;
  const problems = assertBootEnv(bootEnvContract, { env, nodeEnv: "production", collect: true });
  assert.ok(problems.includes("RTDN_PUSH_TOKEN is required but unset"), problems.join("; "));
  assert.throws(() => assertBootEnv(bootEnvContract, { env, nodeEnv: "staging" }), /RTDN_PUSH_TOKEN/);
});

test("production boot refuses a weak or placeholder RTDN_PUSH_TOKEN", () => {
  for (const value of ["short", "changeme-changeme-changeme"]) {
    const problems = assertBootEnv(bootEnvContract, {
      env: { ...GOOD_ENV, RTDN_PUSH_TOKEN: value },
      nodeEnv: "production",
      collect: true,
    });
    assert.ok(problems.some((p) => p.startsWith("RTDN_PUSH_TOKEN")), value);
  }
});

test("development boot does not require RTDN_PUSH_TOKEN", () => {
  const env = { ...GOOD_ENV };
  delete env.RTDN_PUSH_TOKEN;
  const problems = assertBootEnv(bootEnvContract, { env, nodeEnv: "development", collect: true });
  assert.equal(problems.some((p) => p.startsWith("RTDN_PUSH_TOKEN")), false);
});

test("rtdnPushTokenOk fails closed in production when the token is unset", () => {
  assert.equal(rtdnPushTokenOk(req("anything"), { NODE_ENV: "production" }), false);
  assert.equal(rtdnPushTokenOk(req(), { NODE_ENV: "staging" }), false);
  assert.equal(rtdnPushTokenOk(req(), { NODE_ENV: "test" }), true);
  const env = { NODE_ENV: "production", RTDN_PUSH_TOKEN: "s3cret-token-value" };
  assert.equal(rtdnPushTokenOk(req("s3cret-token-value"), env), true);
  assert.equal(rtdnPushTokenOk(req("s3cret-token-valuX"), env), false);
  assert.equal(rtdnPushTokenOk(req(), env), false);
});

test("the RTDN route answers 403 in production with no token configured", async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevToken = process.env.RTDN_PUSH_TOKEN;
  delete process.env.RTDN_PUSH_TOKEN;
  const app = Fastify({ logger: false });
  registerGooglePlayRoutes(app as any, {} as any, {
    verifierFactory: async () => {
      throw new GoogleNotConfiguredError("not configured in this test");
    },
  });
  await app.ready();
  try {
    process.env.NODE_ENV = "production";
    const res = await app.inject({
      method: "POST",
      url: "/api/billing/google/rtdn?token=guess",
      payload: { message: { data: "e30=", messageId: "m-1" } },
    });
    assert.equal(res.statusCode, 403);
  } finally {
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevToken !== undefined) process.env.RTDN_PUSH_TOKEN = prevToken;
    await app.close();
  }
});

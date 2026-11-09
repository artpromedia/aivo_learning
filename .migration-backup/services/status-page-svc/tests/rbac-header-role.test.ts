/**
 * Status-page writes speak for the company. The unsigned `x-actor-role`
 * header must never authorize them outside the test suite, and a Bearer
 * that fails verification must never fall back to it.
 */
import { afterEach, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { headerRoleAllowed, requirePlatformAdmin } from "../src/statuspage/rbac.js";

const ORIGINAL_NODE_ENV = process.env.NODE_ENV;

async function app() {
  const a = Fastify();
  a.post("/write", { preHandler: requirePlatformAdmin() }, async () => ({ ok: true }));
  await a.ready();
  return a;
}

describe("status-page RBAC: x-actor-role is a test-only affordance", () => {
  afterEach(() => {
    process.env.NODE_ENV = ORIGINAL_NODE_ENV;
  });

  it("is honoured only under NODE_ENV=test", () => {
    expect(headerRoleAllowed({ NODE_ENV: "test" })).toBe(true);
    for (const env of ["production", "staging", "development", undefined]) {
      expect(headerRoleAllowed({ NODE_ENV: env })).toBe(false);
    }
  });

  it("refuses a header-only platform claim in production and staging", async () => {
    for (const env of ["production", "staging", "development"]) {
      process.env.NODE_ENV = env;
      const a = await app();
      const res = await a.inject({ method: "POST", url: "/write", headers: { "x-actor-role": "PLATFORM_ADMIN" } });
      expect(res.statusCode, env).toBe(403);
      await a.close();
    }
  });

  it("an unverifiable Bearer never falls back to the header, even in tests", async () => {
    process.env.NODE_ENV = "test";
    const a = await app();
    const res = await a.inject({
      method: "POST",
      url: "/write",
      headers: { authorization: "Bearer not-a-real-token", "x-actor-role": "PLATFORM_ADMIN" },
    });
    expect(res.statusCode).toBe(403);
    await a.close();
  });

  it("the test-suite header still works under NODE_ENV=test", async () => {
    process.env.NODE_ENV = "test";
    const a = await app();
    const res = await a.inject({ method: "POST", url: "/write", headers: { "x-actor-role": "PLATFORM_ADMIN" } });
    expect(res.statusCode).toBe(200);
    await a.close();
  });
});

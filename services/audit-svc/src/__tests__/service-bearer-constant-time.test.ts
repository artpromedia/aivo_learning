/**
 * audit-svc accepts the static INTERNAL_SERVICE_TOKEN as a bearer (producers
 * send it through HttpAuditTransport). The match used `===` (red team
 * 2026-11-04, SEC-2) and now goes through the shared constant-time receiver
 * check. The accepted value is unchanged: the configured token only, and an
 * unset token never matches.
 *
 * Real auth hook (no skipAuth), in-memory store, no database and no network.
 * Synthetic values only.
 */
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildApp } from "../server.js";
import { InMemoryAuditStore } from "../services/audit-store.js";

const TOKEN = "synthetic-audit-service-token-0123456789";
const URL_UNDER_AUTH = "/api/audit-events";
const SAVED = { NODE_ENV: process.env.NODE_ENV, TOKEN: process.env.INTERNAL_SERVICE_TOKEN };

afterEach(() => {
  for (const [key, value] of [
    ["NODE_ENV", SAVED.NODE_ENV],
    ["INTERNAL_SERVICE_TOKEN", SAVED.TOKEN],
  ] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

async function status(
  env: { NODE_ENV: string; INTERNAL_SERVICE_TOKEN?: string },
  bearer: string | undefined,
): Promise<number> {
  process.env.NODE_ENV = env.NODE_ENV;
  if (env.INTERNAL_SERVICE_TOKEN === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = env.INTERNAL_SERVICE_TOKEN;
  const app = await buildApp({ store: new InMemoryAuditStore() });
  try {
    await app.ready();
    const res = await app.inject({
      method: "POST",
      url: URL_UNDER_AUTH,
      headers: bearer === undefined ? {} : { authorization: `Bearer ${bearer}` },
      payload: {
        action: "test.service_bearer",
        resourceType: "audit",
        actorRole: "service",
      },
    });
    return res.statusCode;
  } finally {
    await app.close();
  }
}

const WRONG: Array<[string, string | undefined]> = [
  ["same length", `${TOKEN.slice(0, -1)}X`],
  ["shorter", TOKEN.slice(0, 8)],
  ["longer", `${TOKEN}-and-more`],
  ["public dev token", "aivo-internal-dev-token"],
  ["missing", undefined],
];

describe("audit-svc static service bearer", () => {
  for (const NODE_ENV of ["production", "test"]) {
    it(`allows the configured token and denies wrong and wrong-length ones (NODE_ENV=${NODE_ENV})`, async () => {
      const env = { NODE_ENV, INTERNAL_SERVICE_TOKEN: TOKEN };
      expect(await status(env, TOKEN)).toBe(201);
      for (const [label, presented] of WRONG) {
        expect(await status(env, presented), label).toBe(401);
      }
    });
  }

  it("production without INTERNAL_SERVICE_TOKEN: nothing matches the unset secret", async () => {
    const env = { NODE_ENV: "production" };
    for (const presented of [TOKEN, "aivo-internal-dev-token", "undefined", "null"]) {
      expect(await status(env, presented), presented).toBe(401);
    }
    expect(await status(env, undefined)).toBe(401);
  });

  it("does not compare the bearer with an equality operator", () => {
    const src = readFileSync(fileURLToPath(new URL("../server.ts", import.meta.url)), "utf8");
    expect(src).toMatch(/matchesLegacyInternalSecret\(token, process\.env\.INTERNAL_SERVICE_TOKEN\)/);
    expect(src).not.toMatch(/token\s*[!=]==\s*serviceToken/);
  });
});

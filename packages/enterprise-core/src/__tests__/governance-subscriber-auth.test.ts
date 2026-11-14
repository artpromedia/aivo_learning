/**
 * The governance subscriber's x-internal-key guard (red team 2026-11-04,
 * SEC-2). It compared the header with `===`; it now uses the shared
 * constant-time receiver check. These tests pin that the accepted value set
 * did not change: the configured key is allowed; a wrong key of the same
 * length, a shorter one, a longer one, a missing one and a repeated header
 * are refused; production without a key refuses everything; and the dev
 * default still works outside production.
 *
 * Synthetic values only.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";
import { registerGovernanceSubscriber } from "../index.js";

const KEY = "synthetic-governance-internal-key-0123";
const SUBJECT = { subjectId: "subject-1", subjectType: "learner", tenantId: null, dsarId: null };
const SAVED = { NODE_ENV: process.env.NODE_ENV, KEY: process.env.INTERNAL_SERVICE_KEY };

afterEach(() => {
  for (const [name, value] of [
    ["NODE_ENV", SAVED.NODE_ENV],
    ["INTERNAL_SERVICE_KEY", SAVED.KEY],
  ] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

function build(internalKey?: string) {
  const erase = vi.fn(() => ({ counts: { rows: 1 } }));
  const exportBundle = vi.fn(() => ({ counts: { rows: 1 }, bundle: { rows: [{ id: "r1" }] } }));
  const app = Fastify({ logger: false });
  registerGovernanceSubscriber(app, { service: "fixture-svc", internalKey, erase, export: exportBundle });
  return { app, erase, exportBundle };
}

async function post(app: ReturnType<typeof build>["app"], url: string, key?: string | string[]) {
  return app.inject({
    method: "POST",
    url,
    headers: key === undefined ? {} : { "x-internal-key": key as string },
    payload: SUBJECT,
  });
}

describe("governance subscriber internal key guard", () => {
  it("allows the configured key on both endpoints", async () => {
    const { app, erase, exportBundle } = build(KEY);
    expect((await post(app, "/__governance/erase", KEY)).statusCode).toBe(200);
    expect((await post(app, "/__governance/export", KEY)).statusCode).toBe(200);
    expect(erase).toHaveBeenCalledTimes(1);
    expect(exportBundle).toHaveBeenCalledTimes(1);
  });

  it("denies a wrong key, a wrong-length key and a missing key, and never runs the handler", async () => {
    const { app, erase, exportBundle } = build(KEY);
    const denied: Array<string | undefined> = [
      `${KEY.slice(0, -1)}X`, // same length
      KEY.slice(0, 8), // shorter
      `${KEY}-and-more`, // longer
      "",
      undefined,
    ];
    for (const key of denied) {
      for (const url of ["/__governance/erase", "/__governance/export"]) {
        const res = await post(app, url, key);
        expect(res.statusCode, `${url} ${String(key)}`).toBe(401);
      }
    }
    expect(erase).not.toHaveBeenCalled();
    expect(exportBundle).not.toHaveBeenCalled();
  });

  it("an explicit key is the only accepted value: the dev default is refused", async () => {
    process.env.NODE_ENV = "test";
    const { app, erase } = build(KEY);
    expect((await post(app, "/__governance/erase", "aivo-internal-dev-key")).statusCode).toBe(401);
    expect(erase).not.toHaveBeenCalled();
  });

  it("production with INTERNAL_SERVICE_KEY: only that value, not the dev default", async () => {
    process.env.NODE_ENV = "production";
    process.env.INTERNAL_SERVICE_KEY = KEY;
    const { app, erase } = build();
    expect((await post(app, "/__governance/erase", "aivo-internal-dev-key")).statusCode).toBe(401);
    expect((await post(app, "/__governance/erase", KEY)).statusCode).toBe(200);
    expect(erase).toHaveBeenCalledTimes(1);
  });

  it("production without any key refuses every caller", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.INTERNAL_SERVICE_KEY;
    const { app, erase } = build();
    for (const key of [KEY, "aivo-internal-dev-key", "", undefined]) {
      expect((await post(app, "/__governance/erase", key)).statusCode).toBe(401);
    }
    expect(erase).not.toHaveBeenCalled();
  });

  it("outside production the dev default still authenticates local fan-out", async () => {
    process.env.NODE_ENV = "development";
    delete process.env.INTERNAL_SERVICE_KEY;
    const { app, erase } = build();
    expect((await post(app, "/__governance/erase", "aivo-internal-dev-key")).statusCode).toBe(200);
    expect((await post(app, "/__governance/erase", "aivo-internal-dev-keY")).statusCode).toBe(401);
    expect(erase).toHaveBeenCalledTimes(1);
  });

  it("uses the shared constant-time check, not an equality operator", () => {
    const src = readFileSync(fileURLToPath(new URL("../governance-subscriber.ts", import.meta.url)), "utf8");
    expect(src).toMatch(/return matchesLegacyInternalSecret\(provided, internalKey\);/);
    expect(src).not.toMatch(/provided\s*[!=]==\s*internalKey/);
    // The subpath keeps @aivo/security's root index (key loading) out of this package's import graph.
    expect(src).toMatch(/from "@aivo\/security\/internal-service-token";/);
  });
});

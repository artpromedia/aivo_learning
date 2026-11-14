/**
 * assessment-svc compared the internal service secret with `===` / `!==` at
 * ten receivers (red team 2026-11-04, SEC-2). They now use the shared
 * constant-time check with the accepted value unchanged. Two of them are
 * exercised here end to end, without a store:
 *
 *   - authenticateProfileCaller (lib/profile-read-authorization.ts), the
 *     gate that mints the internal SERVICE principal for profile reads;
 *   - GET <baseline bank coverage> (routes/baseline-coverage.ts), a
 *     service-token-only route.
 *
 * Per gate: the correct token is allowed; a wrong token of the same length,
 * a shorter one, a longer one, an empty one and a missing one are denied;
 * and with no INTERNAL_SERVICE_TOKEN configured (the production posture this
 * guards against) nothing authenticates, the public dev tokens included.
 *
 * Synthetic values only; the coverage route is given an in-memory bank.
 */
import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import Fastify from "fastify";
import { authenticateProfileCaller } from "../src/lib/profile-read-authorization.js";
import { BASELINE_BANK_COVERAGE_PATH, registerBaselineCoverageRoutes } from "../src/routes/baseline-coverage.js";

const TOKEN = "synthetic-assessment-service-token-0123456789";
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

function configure(nodeEnv: string, token: string | undefined): void {
  process.env.NODE_ENV = nodeEnv;
  if (token === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = token;
}

const DENIED: Array<[string, string | undefined]> = [
  ["same length", `${TOKEN.slice(0, -1)}X`],
  ["shorter", TOKEN.slice(0, 8)],
  ["longer", `${TOKEN}-and-more`],
  ["empty", ""],
  ["missing", undefined],
  ["public dev token", "aivo-internal-dev-token"],
  ["public dev key", "aivo-internal-dev-key"],
];

describe("authenticateProfileCaller (SERVICE principal)", () => {
  async function call(presented: string | undefined) {
    let status = 200;
    const reply = {
      code(code: number) {
        status = code;
        return reply;
      },
      send() {
        return reply;
      },
    };
    const headers: Record<string, string> = { "x-internal-service": "synthetic-svc" };
    if (presented !== undefined) headers["x-service-token"] = presented;
    const principal = await authenticateProfileCaller({ headers } as never, reply as never);
    return { status, principal };
  }

  for (const nodeEnv of ["production", "test"]) {
    it(`allows the configured token as the SERVICE principal (NODE_ENV=${nodeEnv})`, async () => {
      configure(nodeEnv, TOKEN);
      const { status, principal } = await call(TOKEN);
      assert.equal(status, 200);
      assert.deepEqual(principal, { sub: "service:synthetic-svc", role: "SERVICE", tenantId: "*" });
    });

    it(`denies wrong, wrong-length, empty, missing and public dev tokens (NODE_ENV=${nodeEnv})`, async () => {
      configure(nodeEnv, TOKEN);
      for (const [label, presented] of DENIED) {
        const { status, principal } = await call(presented);
        assert.equal(status, 401, label);
        assert.equal(principal, null, label);
      }
    });

    it(`with no token configured nothing mints a SERVICE principal (NODE_ENV=${nodeEnv})`, async () => {
      configure(nodeEnv, undefined);
      for (const [label, presented] of [...DENIED, ["the token another pod uses", TOKEN] as [string, string]]) {
        const { status, principal } = await call(presented);
        assert.equal(status, 401, label);
        assert.equal(principal, null, label);
      }
    });
  }
});

describe("baseline bank coverage route (service token only)", () => {
  async function probe(presented: string | undefined): Promise<number> {
    const app = Fastify({ logger: false });
    await registerBaselineCoverageRoutes(app, {
      loadBank: async () => ({ bankId: "synthetic-bank", version: "synthetic-1", items: [] }),
      prodLike: () => false,
    });
    await app.ready();
    try {
      const res = await app.inject({
        method: "GET",
        url: `${BASELINE_BANK_COVERAGE_PATH}?grade=3`,
        headers: presented === undefined ? {} : { "x-service-token": presented },
      });
      return res.statusCode;
    } finally {
      await app.close();
    }
  }

  it("allows the configured token", async () => {
    configure("production", TOKEN);
    assert.equal(await probe(TOKEN), 200);
  });

  it("denies wrong, wrong-length, empty, missing and public dev tokens", async () => {
    configure("production", TOKEN);
    for (const [label, presented] of DENIED) assert.equal(await probe(presented), 401, label);
  });

  it("with no token configured every caller is refused", async () => {
    for (const nodeEnv of ["production", "test"]) {
      configure(nodeEnv, undefined);
      for (const presented of [TOKEN, "aivo-internal-dev-token", "", undefined]) {
        assert.equal(await probe(presented), 401, `${nodeEnv} ${String(presented)}`);
      }
    }
  });
});

describe("source pin", () => {
  it("no assessment-svc source compares the internal secret with an equality operator", () => {
    const offenders: string[] = [];
    const scan = (dir: URL) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const url = new URL(`${entry.name}${entry.isDirectory() ? "/" : ""}`, dir);
        if (entry.isDirectory()) scan(url);
        else if (entry.name.endsWith(".ts")) {
          readFileSync(url, "utf8")
            .split("\n")
            .forEach((line, index) => {
              if (
                /[!=]==\s*(internalToken|INTERNAL_KEY|expected|token)\b/.test(line) &&
                /(presented|serviceToken|internalKey|x-service-token|x-internal-key)/.test(line)
              ) {
                offenders.push(`${entry.name}:${index + 1}: ${line.trim()}`);
              }
            });
        }
      }
    };
    scan(new URL("../src/", import.meta.url));
    assert.deepEqual(offenders, []);
  });
});

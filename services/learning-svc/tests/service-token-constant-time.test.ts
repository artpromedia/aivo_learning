/**
 * learning-svc's global auth hook (lib/tenant.ts) compared x-service-token
 * with `===` (red team 2026-11-04, SEC-2). It now uses the shared
 * constant-time receiver check; the accepted value is unchanged
 * (expectedInternalServiceToken(): the configured INTERNAL_SERVICE_TOKEN,
 * else the dev fallback outside production, else nothing).
 *
 * Pinned: the correct token is allowed; a wrong token of the same length, a
 * shorter one, a longer one, an empty one and a missing one are denied; and
 * the production-mode behaviour (the public dev token is never a credential;
 * the module refuses to load without a token).
 *
 * No store and no network: a bare Fastify app with the real hook.
 * Synthetic values only.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Fastify, { type FastifyInstance } from "fastify";

const TOKEN = "synthetic-learning-service-token-0123456789";
const DEV_TOKEN = "aivo-internal-dev-token";
const ENV_KEYS = ["NODE_ENV", "INTERNAL_SERVICE_TOKEN"] as const;
const SAVED: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) SAVED[key] = process.env[key];

let registerAuthHook: (app: FastifyInstance) => void;
let expectedInternalServiceToken: () => string;

before(async () => {
  // Loaded with no token configured (allowed outside production) so both
  // the configured and the unconfigured posture can be exercised below.
  process.env.NODE_ENV = "test";
  delete process.env.INTERNAL_SERVICE_TOKEN;
  ({ registerAuthHook, expectedInternalServiceToken } = await import("../src/lib/tenant.js"));
});

after(() => {
  for (const key of ENV_KEYS) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key];
  }
});

/** The hook resolves its expected token when it is registered. */
async function probe(
  env: { NODE_ENV: string; INTERNAL_SERVICE_TOKEN?: string },
  presented: string | undefined,
): Promise<{ status: number; role: string | null }> {
  process.env.NODE_ENV = env.NODE_ENV;
  if (env.INTERNAL_SERVICE_TOKEN === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = env.INTERNAL_SERVICE_TOKEN;
  const app = Fastify({ logger: false });
  try {
    registerAuthHook(app);
    app.get("/api/ping", async (req) => ({ role: (req as { auth?: { role?: string } }).auth?.role ?? null }));
    await app.ready();
    const res = await app.inject({
      method: "GET",
      url: "/api/ping",
      headers: presented === undefined ? {} : { "x-service-token": presented },
    });
    return { status: res.statusCode, role: res.statusCode === 200 ? (res.json().role as string | null) : null };
  } finally {
    await app.close();
  }
}

const denied = (secret: string): Array<[string, string | undefined]> => [
  ["same length", `${secret.slice(0, -1)}X`],
  ["shorter", secret.slice(0, 8)],
  ["longer", `${secret}-and-more`],
  ["empty", ""],
  ["missing", undefined],
];

for (const NODE_ENV of ["test", "staging", "production"]) {
  describe(`configured INTERNAL_SERVICE_TOKEN (NODE_ENV=${NODE_ENV})`, () => {
    const env = { NODE_ENV, INTERNAL_SERVICE_TOKEN: TOKEN };

    it("allows the configured token as the service principal", async () => {
      assert.deepEqual(await probe(env, TOKEN), { status: 200, role: "service" });
    });

    it("denies wrong, wrong-length, empty and missing tokens", async () => {
      for (const [label, presented] of denied(TOKEN)) {
        assert.equal((await probe(env, presented)).status, 401, label);
      }
    });

    it("denies the public dev token once a real one is configured", async () => {
      assert.equal((await probe(env, DEV_TOKEN)).status, 401);
    });
  });
}

describe("no INTERNAL_SERVICE_TOKEN configured", () => {
  it("production: nothing authenticates, not even the public dev token or an empty header", async () => {
    assert.equal(expectedInternalServiceTokenIn("production"), "");
    for (const presented of [DEV_TOKEN, TOKEN, "", undefined]) {
      assert.equal((await probe({ NODE_ENV: "production" }, presented)).status, 401, String(presented));
    }
  });

  it("outside production the dev fallback still works, and only that exact value", async () => {
    assert.equal(expectedInternalServiceTokenIn("test"), DEV_TOKEN);
    assert.deepEqual(await probe({ NODE_ENV: "test" }, DEV_TOKEN), { status: 200, role: "service" });
    for (const [label, presented] of denied(DEV_TOKEN)) {
      assert.equal((await probe({ NODE_ENV: "test" }, presented)).status, 401, label);
    }
  });

  it("the module refuses to load in production", () => {
    const env = { ...process.env, NODE_ENV: "production" } as Record<string, string | undefined>;
    delete env.INTERNAL_SERVICE_TOKEN;
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          ["--import", "tsx", "-e", `await import(${JSON.stringify(new URL("../src/lib/tenant.ts", import.meta.url).href)});`],
          { env: env as NodeJS.ProcessEnv, stdio: "pipe", timeout: 120_000, cwd: fileURLToPath(new URL("..", import.meta.url)) },
        ),
      (err: unknown) =>
        /INTERNAL_SERVICE_TOKEN must be set in production/.test(String((err as { stderr?: Buffer }).stderr ?? "")),
    );
  });
});

function expectedInternalServiceTokenIn(nodeEnv: string): string {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = nodeEnv;
  delete process.env.INTERNAL_SERVICE_TOKEN;
  try {
    return expectedInternalServiceToken();
  } finally {
    process.env.NODE_ENV = previous;
  }
}

describe("source pin", () => {
  it("the hook does not compare the service token with an equality operator", () => {
    const src = readFileSync(new URL("../src/lib/tenant.ts", import.meta.url), "utf8");
    assert.match(src, /matchesLegacyInternalSecret\(serviceToken, expectedServiceToken\)/);
    assert.doesNotMatch(src, /serviceToken\s*[!=]==/);
  });
});

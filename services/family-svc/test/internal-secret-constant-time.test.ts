/**
 * Internal shared-secret gates in family-svc (red team 2026-11-04, SEC-2).
 *
 *   1. POST /api/family/internal/holiday-progress compared x-service-token
 *      against a module constant that fell back to the PUBLIC dev token in
 *      every environment, so a production pod without INTERNAL_SERVICE_TOKEN
 *      accepted "aivo-internal-dev-token" from anyone. The dev token is now a
 *      credential only when NODE_ENV is exactly "development" or "test".
 *   2. That route and the four x-internal-key gates (collaboration
 *      contribution opt-out, internal guardians, tutor consent verify, Speech
 *      Buddy consent verify) compared with `===` / `!==`. They now use the
 *      shared constant-time check, with the accepted value set unchanged.
 *
 * Each gate: correct secret allowed (the request gets past the gate), wrong
 * secret of the same length denied, wrong-length secret denied, missing
 * secret denied, production-mode behaviour.
 *
 * No database: the routes are registered against a store that throws on any
 * use, and every "allowed" request is one the handler answers before it
 * would read anything. Synthetic values only.
 */
import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Fastify, { type FastifyInstance } from "fastify";

const KEY = "synthetic-family-internal-key-0123456789";
const TOKEN = "synthetic-family-service-token-0123456789";
const DEV_TOKEN = "aivo-internal-dev-token";
const DEV_KEY = "aivo-internal-dev-key";

const ENV_KEYS = ["NODE_ENV", "INTERNAL_SERVICE_KEY", "INTERNAL_SERVICE_TOKEN"] as const;
const SAVED: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) SAVED[key] = process.env[key];

function setEnv(env: Partial<Record<(typeof ENV_KEYS)[number], string>>): void {
  for (const key of ENV_KEYS) delete process.env[key];
  for (const [key, value] of Object.entries(env)) process.env[key] = value;
}

/** Any read through the store means a request got further than these tests intend. */
const untouchableStore: unknown = new Proxy(
  {},
  {
    get(_target, prop) {
      // Fastify's decorate() probes `getter`/`setter`; awaiting probes `then`.
      if (typeof prop === "symbol" || prop === "then" || prop === "getter" || prop === "setter") return undefined;
      throw new Error(`the store was used (${String(prop)}) in a test that must not reach it`);
    },
  },
);

let app: FastifyInstance;
let holidayProgressServiceToken: (env?: Record<string, string | undefined>) => string;

before(async () => {
  // collaboration.ts captures INTERNAL_SERVICE_KEY when it is first imported.
  setEnv({ NODE_ENV: "test", INTERNAL_SERVICE_KEY: KEY });
  const holiday = await import("../src/routes/holiday-plans.js");
  holidayProgressServiceToken = holiday.holidayProgressServiceToken;
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  const { registerInternalGuardianRoutes } = await import("../src/routes/internal-guardians.js");
  const { registerTutorConsentRoutes } = await import("../src/routes/tutor-consent.js");
  const { registerSpeechBuddyConsentRoutes } = await import("../src/routes/speech-buddy-consent.js");
  app = Fastify({ logger: false });
  app.decorate("db", untouchableStore);
  await holiday.registerHolidayPlanRoutes(app);
  await registerCollaborationRoutes(app);
  await registerInternalGuardianRoutes(app);
  await registerTutorConsentRoutes(app);
  await registerSpeechBuddyConsentRoutes(app);
  await app.ready();
});

after(async () => {
  await app?.close();
  for (const key of ENV_KEYS) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key];
  }
});

const wrongVariants = (secret: string): Array<[string, string | undefined]> => [
  ["same length", `${secret.slice(0, -1)}X`],
  ["shorter", secret.slice(0, 8)],
  ["longer", `${secret}-and-more`],
  ["empty", ""],
  ["missing", undefined],
];

describe("POST /api/family/internal/holiday-progress", () => {
  const send = (token: string | undefined) =>
    app.inject({
      method: "POST",
      url: "/api/family/internal/holiday-progress",
      headers: token === undefined ? {} : { "x-service-token": token },
      payload: { eventType: "holiday.item.completed", idempotencyKey: "synthetic" },
    });

  it("allows the configured INTERNAL_SERVICE_TOKEN", async () => {
    for (const NODE_ENV of ["production", "staging", "development", "test"]) {
      setEnv({ NODE_ENV, INTERNAL_SERVICE_TOKEN: TOKEN });
      const res = await send(TOKEN);
      assert.equal(res.statusCode, 200, NODE_ENV);
      assert.deepEqual(res.json(), { received: true });
    }
  });

  it("denies a wrong token, a wrong-length token and a missing token", async () => {
    setEnv({ NODE_ENV: "production", INTERNAL_SERVICE_TOKEN: TOKEN });
    for (const [label, presented] of wrongVariants(TOKEN)) {
      assert.equal((await send(presented)).statusCode, 401, label);
    }
  });

  it("production without INTERNAL_SERVICE_TOKEN refuses the public dev token (and everything else)", async () => {
    // The boot contract only requires INTERNAL_SERVICE_KEY, so this is a pod that boots.
    setEnv({ NODE_ENV: "production", INTERNAL_SERVICE_KEY: KEY });
    for (const presented of [DEV_TOKEN, DEV_KEY, KEY, "", undefined]) {
      assert.equal((await send(presented)).statusCode, 401, String(presented));
    }
  });

  it("the dev token is refused everywhere outside development and test", async () => {
    for (const NODE_ENV of ["staging", "prod", "qa", ""]) {
      setEnv(NODE_ENV ? { NODE_ENV } : {});
      assert.equal((await send(DEV_TOKEN)).statusCode, 401, NODE_ENV || "(unset)");
    }
  });

  it("the dev token still works in development and test when nothing is configured", async () => {
    for (const NODE_ENV of ["development", "test"]) {
      setEnv({ NODE_ENV });
      assert.equal((await send(DEV_TOKEN)).statusCode, 200, NODE_ENV);
      assert.equal((await send(`${DEV_TOKEN.slice(0, -1)}X`)).statusCode, 401, NODE_ENV);
    }
  });

  it("a configured token replaces the dev token even in development (the route is not widened)", async () => {
    setEnv({ NODE_ENV: "development", INTERNAL_SERVICE_TOKEN: TOKEN });
    assert.equal((await send(DEV_TOKEN)).statusCode, 401);
    assert.equal((await send(TOKEN)).statusCode, 200);
    // INTERNAL_SERVICE_KEY was never accepted on this route and still is not.
    setEnv({ NODE_ENV: "development", INTERNAL_SERVICE_TOKEN: TOKEN, INTERNAL_SERVICE_KEY: KEY });
    assert.equal((await send(KEY)).statusCode, 401);
  });

  it("holidayProgressServiceToken resolves exactly one accepted value", () => {
    assert.equal(holidayProgressServiceToken({ NODE_ENV: "production", INTERNAL_SERVICE_TOKEN: TOKEN }), TOKEN);
    assert.equal(holidayProgressServiceToken({ NODE_ENV: "production" }), "");
    assert.equal(holidayProgressServiceToken({ NODE_ENV: "staging" }), "");
    assert.equal(holidayProgressServiceToken({}), "");
    assert.equal(holidayProgressServiceToken({ NODE_ENV: "development" }), DEV_TOKEN);
    assert.equal(holidayProgressServiceToken({ NODE_ENV: "test" }), DEV_TOKEN);
  });
});

/**
 * The x-internal-key gates. `allowed` is the status of a request that got
 * PAST the gate and was answered by the handler's own validation, before any
 * read.
 */
const KEY_GATES: Array<{
  name: string;
  method: "GET" | "POST";
  url: string;
  payload?: Record<string, unknown>;
  allowed: number;
  /** collaboration.ts captures the key at import, so its expected value does not follow the env. */
  capturedAtImport?: boolean;
}> = [
  {
    name: "collaboration contribution opt-out",
    method: "POST",
    url: "/api/family/collaboration/invites/not-a-kind/synthetic-id/contribution-opt-out",
    allowed: 400,
    capturedAtImport: true,
  },
  {
    name: "internal guardians",
    method: "GET",
    url: "/api/family/internal/learners/not-a-uuid/guardians?tenantId=not-a-uuid",
    allowed: 404,
  },
  { name: "tutor consent verify", method: "POST", url: "/api/family/internal/tutor/consent/verify", payload: {}, allowed: 400 },
  {
    name: "speech buddy consent verify",
    method: "POST",
    url: "/api/family/internal/speech-buddy/consent/verify",
    payload: {},
    allowed: 400,
  },
];

for (const gate of KEY_GATES) {
  describe(`x-internal-key gate: ${gate.name}`, () => {
    const send = (key: string | undefined) =>
      app.inject({
        method: gate.method,
        url: gate.url,
        headers: key === undefined ? {} : { "x-internal-key": key },
        ...(gate.payload ? { payload: gate.payload } : {}),
      });

    beforeEach(() => setEnv({ NODE_ENV: "production", INTERNAL_SERVICE_KEY: KEY }));

    it("allows the configured INTERNAL_SERVICE_KEY", async () => {
      assert.equal((await send(KEY)).statusCode, gate.allowed);
    });

    it("denies a wrong key, a wrong-length key and a missing key", async () => {
      for (const [label, presented] of wrongVariants(KEY)) {
        assert.equal((await send(presented)).statusCode, 401, label);
      }
    });

    it("refuses the public dev key in production", async () => {
      assert.equal((await send(DEV_KEY)).statusCode, 401);
      assert.equal((await send(DEV_TOKEN)).statusCode, 401);
    });

    if (!gate.capturedAtImport) {
      it("production without INTERNAL_SERVICE_KEY refuses every caller", async () => {
        setEnv({ NODE_ENV: "production" });
        for (const presented of [DEV_KEY, KEY, "", undefined]) {
          assert.equal((await send(presented)).statusCode, 401, String(presented));
        }
      });

      it("outside production the dev key still works when nothing is configured", async () => {
        setEnv({ NODE_ENV: "development" });
        assert.equal((await send(DEV_KEY)).statusCode, gate.allowed);
        assert.equal((await send(`${DEV_KEY.slice(0, -1)}X`)).statusCode, 401);
      });
    }
  });
}

describe("source pins", () => {
  const read = (name: string) => readFileSync(new URL(`../src/routes/${name}`, import.meta.url), "utf8");

  it("no family-svc route compares an internal secret with an equality operator", () => {
    for (const file of [
      "holiday-plans.ts",
      "collaboration.ts",
      "internal-guardians.ts",
      "tutor-consent.ts",
      "speech-buddy-consent.ts",
    ]) {
      const src = read(file);
      assert.match(src, /matchesLegacyInternalSecret\(/, file);
      assert.doesNotMatch(src, /[!=]==\s*(INTERNAL_SERVICE_TOKEN|INTERNAL_KEY|expectedKey)\b/, file);
    }
  });

  it("holiday-progress no longer compares against the module constant with the dev fallback", () => {
    const src = read("holiday-plans.ts");
    assert.match(
      src,
      /matchesLegacyInternalSecret\(request\.headers\["x-service-token"\], holidayProgressServiceToken\(\)\)/,
    );
  });
});

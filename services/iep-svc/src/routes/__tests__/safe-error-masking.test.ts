process.env.NODE_ENV = "test";

/**
 * G-016: a server error never echoes its message. A database driver error's
 * message is the failed statement with its bound parameters (IEP narrative,
 * learner ids); the route surfaces it as a 500 whose body is
 * `{ error: "internal_error", ref }`, `ref` matching `x-request-id`.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EVENTS } from "@aivo/events";
import { buildApp } from "../../index.js";

const SQL_MESSAGE =
  'Failed query: insert into "sped_goal_observations" ("narrative") values ($1)\nparams: Sam cried during reading';

function driverError(): Error {
  return Object.assign(new Error(SQL_MESSAGE), { code: "23505" });
}

/** A database handle whose every operation fails like the postgres driver. */
function failingDb(): any {
  const fail = () => {
    throw driverError();
  };
  return new Proxy(
    {},
    {
      get: (_t, prop) => (prop === "then" ? undefined : fail),
    },
  );
}

type App = Awaited<ReturnType<typeof buildApp>>;
let app: App;

// Booting the full app cold-imports every route module; under the
// monorepo's parallel test run that can exceed vitest's 10 s default, so
// this hook gets the same bound as the other full-app hooks in iep-svc.
beforeAll(async () => {
  app = await buildApp(failingDb());
  await app.ready();
}, 120_000);

afterAll(async () => {
  await app?.close();
});

describe("iep-svc 5xx masking", () => {
  it("a forced DB error answers internal_error + ref, never the SQL or its params", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/iep/internal/events",
      headers: { "x-service-token": "aivo-internal-dev-token", "x-request-id": "iep-ref-1" },
      payload: {
        eventType: EVENTS.MASTERY_UPDATED,
        idempotencyKey: "k-1",
        tenantId: "00000000-0000-0000-0000-0000000000aa",
        learnerId: "00000000-0000-0000-0000-0000000000bb",
        payload: {},
      },
    });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: "internal_error", ref: "iep-ref-1" });
    expect(res.body).not.toMatch(/insert|params|Sam|sped_/);
  });

  it("readiness reports a failed DB probe without the driver message", async () => {
    const res = await app.inject({ method: "GET", url: "/readyz" });
    expect(res.statusCode).toBe(503);
    expect(res.json().error).toBe("readiness_check_failed");
    expect(res.body).not.toMatch(/insert|params|Sam/);
  });

  it("keeps 4xx messages", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/iep/internal/events",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: { eventType: "x" },
    });
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().error).toBe("string");
    expect(res.json().error.length).toBeGreaterThan(0);
  });
});

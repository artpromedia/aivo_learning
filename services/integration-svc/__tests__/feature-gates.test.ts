/**
 * Enterprise feature gating — AIVO_FEATURE_LTI_13 + AIVO_FEATURE_SIS_SYNC.
 *
 * The flags previously had zero code consumers; these tests pin BOTH states:
 *   OFF → gated routes answer 409 {error:"feature_disabled", feature} before
 *         any side effect (no auth attempted, nothing enqueued/persisted);
 *   ON  → the routes answer from their own validation/auth (400/401/403),
 *         never the 409 envelope.
 *
 * The suite-wide vitest env turns both flags ON (vitest.config.ts); each test
 * here flips the specific flag and restores it, and the gate resolves flags
 * per request so the change is visible immediately.
 */
import { describe, expect, it, beforeAll, afterAll, afterEach } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { registerLtiRoutes, registerLtiOidcRoutes } from "../src/routes/lti.js";
import { registerSisRoutes } from "../src/routes/sis.js";
import { registerConnectorRoutes } from "../src/routes/connectors.js";
import { createMemoryLtiStore } from "../src/lti/store.js";

let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify();
  const store = createMemoryLtiStore();
  // OIDC first — mirrors production ownership for the store-backed leg
  registerLtiOidcRoutes(app, undefined, { store });
  registerLtiRoutes(app, undefined, { store });
  registerSisRoutes(app, { db: null });
  // Connector routes never reach the db in these tests (409/401 first).
  registerConnectorRoutes(app, {} as never);
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

afterEach(() => {
  process.env.AIVO_FEATURE_LTI_13 = "true";
  process.env.AIVO_FEATURE_SIS_SYNC = "true";
  delete process.env.AIVO_KILL_LTI_13;
});

const LTI_RUNTIME_ROUTES: Array<{ method: "GET" | "POST"; url: string }> = [
  { method: "POST", url: "/api/lti/validate" },
  { method: "GET", url: "/api/lti/login?iss=x&login_hint=y&target_link_uri=/z" },
  { method: "POST", url: "/api/lti/login" },
  { method: "POST", url: "/api/lti/launch" },
  { method: "POST", url: "/api/lti/deeplinking/select" },
  { method: "POST", url: "/api/lti/ags/score" },
  { method: "POST", url: "/api/lti/token" },
  { method: "GET", url: "/api/lti/nrps/contexts/ctx-1/memberships" },
];

describe("AIVO_FEATURE_LTI_13", () => {
  it("OFF: every runtime protocol leg answers the 409 feature_disabled envelope while JWKS stays public", async () => {
    process.env.AIVO_FEATURE_LTI_13 = "false";
    for (const route of LTI_RUNTIME_ROUTES) {
      const res = await app.inject({
        method: route.method,
        url: route.url,
        ...(route.method === "POST" ? { payload: {} } : {}),
      });
      expect(res.statusCode, `${route.method} ${route.url}`).toBe(409);
      expect(res.json()).toMatchObject({ error: "feature_disabled", feature: "lti13" });
    }
    for (const jwksUrl of ["/.well-known/jwks.json", "/api/lti/jwks"]) {
      const res = await app.inject({ method: "GET", url: jwksUrl });
      expect(res.statusCode, jwksUrl).toBe(200);
    }
  });

  it("KILL: AIVO_KILL_LTI_13=true disables JWKS as well as protocol legs", async () => {
    process.env.AIVO_KILL_LTI_13 = "true";
    for (const jwksUrl of ["/.well-known/jwks.json", "/api/lti/jwks"]) {
      const res = await app.inject({ method: "GET", url: jwksUrl });
      expect(res.statusCode, jwksUrl).toBe(409);
      expect(res.json()).toMatchObject({ error: "feature_disabled", feature: "lti13" });
    }
  });

  it("OFF: platform registration CRUD stays reachable (operators configure before enabling)", async () => {
    process.env.AIVO_FEATURE_LTI_13 = "false";
    const res = await app.inject({ method: "GET", url: "/api/lti/platforms" });
    // Its own auth answers, not the feature gate.
    expect(res.statusCode).toBe(401);
    expect(res.json()).not.toMatchObject({ error: "feature_disabled" });
  });

  it("ON: the same legs answer with their own validation instead of 409", async () => {
    process.env.AIVO_FEATURE_LTI_13 = "true";
    const launch = await app.inject({ method: "POST", url: "/api/lti/launch", payload: {} });
    expect(launch.statusCode).toBe(400);
    expect(launch.json()).toMatchObject({ error: "missing_launch_parameters" });

    const login = await app.inject({ method: "POST", url: "/api/lti/login", payload: {} });
    expect(login.statusCode).toBe(400);
    expect(login.json()).toMatchObject({ error: "missing_login_parameters" });

    const jwks = await app.inject({ method: "GET", url: "/.well-known/jwks.json" });
    expect(jwks.statusCode).toBe(200);

    const nrps = await app.inject({
      method: "GET",
      url: "/api/lti/nrps/contexts/ctx-1/memberships",
    });
    expect(nrps.statusCode).toBe(403); // its own auth (missing token), not the gate
    expect(nrps.json()).toMatchObject({ error: "missing_access_token" });
  });
});

describe("AIVO_FEATURE_SIS_SYNC", () => {
  // Payloads are schema-valid so the requests reach the gate (Fastify runs
  // schema validation before preHandler) — the 409 must come from the flag.
  const SIS_SYNC_ROUTES: Array<{ method: "GET" | "POST"; url: string; payload?: unknown }> = [
    { method: "POST", url: "/api/sis/import-export", payload: { vendor: "clever", export: {} } },
    { method: "GET", url: "/api/integrations/oauth/google_classroom/authorize" },
    { method: "GET", url: "/api/integrations/oauth/callback" },
    {
      method: "POST",
      url: "/api/integrations/connect",
      payload: { tenantId: "t-1", connectorId: "clever" },
    },
    { method: "POST", url: "/api/integrations/sync/conn-1", payload: {} },
  ];

  it("OFF: sync-triggering routes answer 409 with no side effects", async () => {
    process.env.AIVO_FEATURE_SIS_SYNC = "false";
    for (const route of SIS_SYNC_ROUTES) {
      const res = await app.inject({
        method: route.method,
        url: route.url,
        ...(route.payload !== undefined ? { payload: route.payload } : {}),
      });
      expect(res.statusCode, `${route.method} ${route.url}`).toBe(409);
      expect(res.json()).toMatchObject({ error: "feature_disabled", feature: "sisSync" });
    }
  });

  it("OFF: read-only catalogue/status routes stay readable", async () => {
    process.env.AIVO_FEATURE_SIS_SYNC = "false";
    const catalogue = await app.inject({ method: "GET", url: "/api/integrations/connectors" });
    expect(catalogue.statusCode).toBe(200);
    expect((catalogue.json() as { connectors: unknown[] }).connectors.length).toBeGreaterThan(0);
  });

  it("OFF: a gated route leaves no trace (no persistence writes from gated calls)", async () => {
    // The waitlist moved to DB-backed persistence (integration_waitlist_entries);
    // register a fresh connector scope with a recording fake db and prove the
    // 409 gate fires BEFORE any insert reaches persistence.
    process.env.AIVO_FEATURE_SIS_SYNC = "false";
    const writes: unknown[] = [];
    const fakeDb = {
      select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
      insert: () => ({
        values: (v: unknown) => {
          writes.push(v);
          return { returning: async () => [{ id: "w-1" }], onConflictDoNothing: async () => [] };
        },
      }),
    };
    const scoped = Fastify({ logger: false });
    registerConnectorRoutes(scoped, fakeDb as never, null);
    registerSisRoutes(scoped, { db: null });
    await scoped.inject({ method: "POST", url: "/api/integrations/connect", payload: { tenantId: "t", connectorId: "clever" } });
    await scoped.inject({ method: "POST", url: "/api/sis/import-export", payload: { vendor: "clever", export: {} } });
    expect(writes).toHaveLength(0);
    await scoped.close();
  });

  it("ON: the same routes answer with their own validation/auth instead of 409", async () => {
    process.env.AIVO_FEATURE_SIS_SYNC = "true";
    // Past the gate the SIS import checks the caller's role first (D20 N2):
    // this bare app carries no role, so the answer is the route's own 403.
    const noRole = await app.inject({ method: "POST", url: "/api/sis/import-export", payload: {} });
    expect(noRole.statusCode).toBe(403);
    expect(noRole.json()).toMatchObject({ error: "forbidden" });
    expect(noRole.json()).not.toMatchObject({ error: "feature_disabled" });

    // A district admin reaches the handler's own validation.
    const asAdmin = Fastify({ logger: false });
    asAdmin.addHook("preHandler", async (req) => {
      (req as unknown as { enterpriseContext: unknown }).enterpriseContext = {
        tenant: { tenantId: "t-1", role: "DISTRICT_ADMIN" },
        actorId: "actor-1",
      };
    });
    registerSisRoutes(asAdmin, { db: null });
    await asAdmin.ready();
    try {
      const sis = await asAdmin.inject({ method: "POST", url: "/api/sis/import-export", payload: {} });
      expect(sis.statusCode).toBe(400);
      expect(sis.json()).toMatchObject({ error: "vendor and export are required" });
    } finally {
      await asAdmin.close();
    }

    // Reaches requireAdmin (401 without a bearer), not the gate.
    for (const url of [
      "/api/integrations/oauth/google_classroom/authorize",
      "/api/integrations/sync/conn-1",
    ]) {
      const res = await app.inject({
        method: url.includes("sync") ? "POST" : "GET",
        url,
        ...(url.includes("sync") ? { payload: {} } : {}),
      });
      expect(res.statusCode, url).toBe(401);
      expect(res.json()).not.toMatchObject({ error: "feature_disabled" });
    }
  });
});

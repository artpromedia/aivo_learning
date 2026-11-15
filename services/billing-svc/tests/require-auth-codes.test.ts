/**
 * Every billing-svc bearer guard (`requireAuth`) answers its 401s with a
 * stable `code` next to the unchanged `error` text, the class 137811f57
 * fixed for the admin subscription refusals: `missing_bearer_token` when no
 * bearer is sent, `invalid_token` when it does not verify. billing-svc has
 * seven copies of the guard (plans, seats, admin subscriptions, learner
 * billing, household billing, focus add-ons, and the Apple guard the Google
 * Play rail reuses); one route of each is asked here.
 *
 * No database: each guard refuses before any query. On the old code every
 * 401 body was `{ error }` only, so every `code` assertion fails there.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { initKeys } from "@aivo/security";
import { registerPlanRoutes } from "../src/routes/plans.js";
import { registerSeatRoutes } from "../src/routes/seats.js";
import { registerAdminSubscriptionRoutes } from "../src/routes/admin-subscriptions.js";
import { registerLearnerBillingRoutes } from "../src/routes/learner-billing.js";
import { registerHouseholdBillingRoutes } from "../src/routes/household-billing.js";
import { registerFocusAddonRoutes } from "../src/routes/focus-addons.js";
import { registerAppleIapRoutes } from "../src/routes/apple-iap.js";
import { registerGooglePlayRoutes } from "../src/routes/google-play.js";

before(async () => {
  await initKeys();
});

const T = randomUUID();
const L = randomUUID();

const cases: Array<{
  guard: string;
  register: (app: FastifyInstance) => void;
  method: "GET" | "POST";
  url: string;
  /** The guard's error text, unchanged by this fix. */
  missing: string;
  invalid: string;
}> = [
  { guard: "plans", register: (app) => registerPlanRoutes(app, {}), method: "GET", url: `/api/billing/subscription/${T}`, missing: "Missing authorization header", invalid: "Invalid token" },
  { guard: "seats", register: (app) => registerSeatRoutes(app, {}), method: "GET", url: `/api/billing/${T}/pool`, missing: "Missing authorization header", invalid: "Invalid token" },
  {
    guard: "admin subscriptions",
    register: (app) => registerAdminSubscriptionRoutes(app, {}),
    method: "GET",
    url: `/api/billing/admin/tenants/${T}/subscriptions/${randomUUID()}/recovery`,
    missing: "Missing authorization header",
    invalid: "Invalid token",
  },
  { guard: "learner billing", register: (app) => registerLearnerBillingRoutes(app, {}), method: "GET", url: `/api/billing/learners/${L}/plan`, missing: "Missing authorization header", invalid: "Invalid token" },
  { guard: "household billing", register: (app) => registerHouseholdBillingRoutes(app, {}), method: "GET", url: "/api/billing/households/mine/summary", missing: "Missing authorization header", invalid: "Invalid token" },
  { guard: "focus add-ons", register: (app) => registerFocusAddonRoutes(app, {}), method: "GET", url: `/api/billing/learners/${L}/addons/focus`, missing: "Missing authorization header", invalid: "Invalid token" },
  { guard: "apple", register: (app) => registerAppleIapRoutes(app, {}), method: "POST", url: "/api/billing/apple/verify", missing: "Missing authorization header", invalid: "Invalid token" },
  { guard: "google (apple guard)", register: (app) => registerGooglePlayRoutes(app, {}), method: "POST", url: "/api/billing/google/verify", missing: "Missing authorization header", invalid: "Invalid token" },
];

for (const c of cases) {
  test(`${c.guard}: a 401 carries missing_bearer_token or invalid_token`, async () => {
    const app = Fastify({ logger: false });
    c.register(app);
    await app.ready();
    try {
      const payload = c.method === "POST" ? {} : undefined;
      const missing = await app.inject({ method: c.method, url: c.url, payload });
      assert.equal(missing.statusCode, 401, missing.body);
      assert.deepEqual(
        { error: missing.json().error, code: missing.json().code },
        { error: c.missing, code: "missing_bearer_token" },
      );
      const invalid = await app.inject({ method: c.method, url: c.url, payload, headers: { authorization: "Bearer not-a-jwt" } });
      assert.equal(invalid.statusCode, 401, invalid.body);
      assert.deepEqual(
        { error: invalid.json().error, code: invalid.json().code },
        { error: c.invalid, code: "invalid_token" },
      );
    } finally {
      await app.close();
    }
  });
}

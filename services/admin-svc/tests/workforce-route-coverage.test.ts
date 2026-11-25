import { auditedFlagInventory } from "../src/routes/feature-flags.js";
import test from "node:test";
import assert from "node:assert/strict";
import { verifyRouteRegister, type MountedStaffRoute } from "../src/lib/verify-route-register.js";
import { registerPlatformOverviewDemoRoutes } from "../src/routes/platform-overview-demo.js";
import { retiredStaffAlias } from "../src/lib/legacy-staff-boundary.js";
import { adminRouteReview } from "../src/lib/legacy-route-register.js";
import type { FastifyInstance } from "fastify";

const mounted: MountedStaffRoute[] = [];
const guard = { retired: retiredStaffAlias, flagInventory: auditedFlagInventory };
const stubRouter = Object.fromEntries(["get","post"].map(method =>
  [method, (url: string, handler: unknown) => mounted.push({ method: method.toUpperCase(), url, handler })]));
registerPlatformOverviewDemoRoutes(stubRouter as unknown as FastifyInstance);
const expected = Object.fromEntries(Object.entries(adminRouteReview).filter(([key]) => key.includes("/api/admin/overview/")));

test("all sixteen overview aliases mount with the actual denial handler", async () => {
  assert.equal(mounted.length, 16);
  assert.deepEqual(verifyRouteRegister(mounted, guard, {expected, testMode: false, release: true}).errors, []);
  for (const route of mounted) {
    let status = 0, code: unknown;
    const reply = { code(v: number) { status = v; return this; }, send(body: {code:string}) {code = body.code; return this;} };
    await (route.handler as Function)({}, reply);
    assert.equal(status, 403);
    assert.equal(code, "governed_workflow_required");
  }
});

test("new, removed, unprotected and independent HEAD registrations turn the gate red", () => {
  const [first, ...rest] = mounted;
  const mutations = [
    [...mounted, {...first, url:"/api/admin/overview/new"}],
    rest,
    [{...first, handler: () => ({})}, ...rest],
    [...mounted, {...first, method:"HEAD", handler: () => ({})}],
  ];
  for (const routes of mutations)
    assert.ok(verifyRouteRegister(routes, guard, {expected, testMode:false, release:true}).errors.length);
});

test("a registered route with a pending business decision blocks release even if an auth hook exists", () => {
  const route = {method:"GET", url:"/jobs", handler: () => ({}), preHandler: () => true};
  const options = {expected: {"GET /jobs":"pending"} as const, testMode:false};
  assert.deepEqual(verifyRouteRegister([route], guard, {...options, release:false}).pending, ["GET /jobs"]);
  assert.deepEqual(verifyRouteRegister([route], guard, {...options, release:true}).errors, ["Unverified owner policy: GET /jobs"]);
});

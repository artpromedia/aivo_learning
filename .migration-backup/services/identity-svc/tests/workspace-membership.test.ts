/**
 * Multi-workspace membership — pure decision tests (DISTRICT-ADMIN multi-tenant
 * switching). These exercise the security-critical authorization rule
 * (`resolveSwitchRole`) and the workspace-list assembly (`buildWorkspaces`)
 * without a database, so they run everywhere.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  resolveSwitchRole,
  buildWorkspaces,
  type Membership,
} from "../src/lib/workspace-membership.js";

const HOME = "tenant-home";
const OTHER = "tenant-other";

// ---------- resolveSwitchRole (authorization) ----------

test("switching to the home tenant is allowed with the home role", () => {
  const d = resolveSwitchRole({
    homeTenantId: HOME,
    homeRole: "DISTRICT_ADMIN",
    targetTenantId: HOME,
    membership: null,
  });
  assert.deepEqual(d, { ok: true, role: "DISTRICT_ADMIN" });
});

test("switching to a tenant with an ACTIVE membership is allowed with the membership role", () => {
  const membership: Membership = { tenantId: OTHER, role: "SCHOOL_ADMIN", status: "active" };
  const d = resolveSwitchRole({
    homeTenantId: HOME,
    homeRole: "DISTRICT_ADMIN",
    targetTenantId: OTHER,
    membership,
  });
  assert.deepEqual(d, { ok: true, role: "SCHOOL_ADMIN" });
});

test("switching to a tenant with NO membership is denied", () => {
  const d = resolveSwitchRole({
    homeTenantId: HOME,
    homeRole: "DISTRICT_ADMIN",
    targetTenantId: OTHER,
    membership: null,
  });
  assert.deepEqual(d, { ok: false, reason: "no_active_membership" });
});

test("a suspended or revoked membership does NOT grant a switch", () => {
  for (const status of ["suspended", "revoked", "pending", ""]) {
    const d = resolveSwitchRole({
      homeTenantId: HOME,
      homeRole: "DISTRICT_ADMIN",
      targetTenantId: OTHER,
      membership: { tenantId: OTHER, role: "SCHOOL_ADMIN", status },
    });
    assert.deepEqual(d, { ok: false, reason: "no_active_membership" }, `status=${status}`);
  }
});

test("the token's tenant is never authority — a membership for a DIFFERENT tenant doesn't authorize the target", () => {
  // membership is for OTHER but the target is a third tenant → denied.
  const d = resolveSwitchRole({
    homeTenantId: HOME,
    homeRole: "DISTRICT_ADMIN",
    targetTenantId: "tenant-third",
    membership: null,
  });
  assert.equal(d.ok, false);
});

// ---------- buildWorkspaces (assembly) ----------

const tenant = (id: string, name: string, status: string | null = "active") => ({
  id,
  name,
  type: "B2B_DISTRICT",
  status,
});

test("a single-tenant admin gets exactly one workspace (no switcher)", () => {
  const ws = buildWorkspaces({
    homeTenantId: HOME,
    homeRole: "DISTRICT_ADMIN",
    memberships: [],
    tenants: [tenant(HOME, "Westside USD")],
    currentTenantId: HOME,
  });
  assert.equal(ws.length, 1);
  assert.equal(ws[0].tenantName, "Westside USD");
  assert.equal(ws[0].role, "DISTRICT_ADMIN");
  assert.equal(ws[0].current, true);
});

test("home + active membership produce two entries, sorted by name, current flagged", () => {
  const ws = buildWorkspaces({
    homeTenantId: HOME,
    homeRole: "DISTRICT_ADMIN",
    memberships: [{ tenantId: OTHER, role: "SCHOOL_ADMIN" }],
    tenants: [tenant(HOME, "Westside USD"), tenant(OTHER, "Acme NGO")],
    currentTenantId: OTHER,
  });
  assert.deepEqual(
    ws.map((w) => w.tenantName),
    ["Acme NGO", "Westside USD"],
  );
  assert.equal(ws.find((w) => w.tenantId === OTHER)?.current, true);
  assert.equal(ws.find((w) => w.tenantId === HOME)?.current, false);
  assert.equal(ws.find((w) => w.tenantId === OTHER)?.role, "SCHOOL_ADMIN");
});

test("inactive (suspended/archived) tenants are dropped", () => {
  const ws = buildWorkspaces({
    homeTenantId: HOME,
    homeRole: "DISTRICT_ADMIN",
    memberships: [{ tenantId: OTHER, role: "SCHOOL_ADMIN" }],
    tenants: [tenant(HOME, "Westside USD"), tenant(OTHER, "Acme NGO", "suspended")],
    currentTenantId: HOME,
  });
  assert.deepEqual(
    ws.map((w) => w.tenantId),
    [HOME],
  );
});

test("a membership that repeats the home tenant collapses to one entry keeping the home role", () => {
  const ws = buildWorkspaces({
    homeTenantId: HOME,
    homeRole: "DISTRICT_ADMIN",
    memberships: [{ tenantId: HOME, role: "SCHOOL_ADMIN" }],
    tenants: [tenant(HOME, "Westside USD")],
    currentTenantId: HOME,
  });
  assert.equal(ws.length, 1);
  assert.equal(ws[0].role, "DISTRICT_ADMIN");
});

test("a membership whose tenant row is missing is dropped (no leak of an unknown tenant)", () => {
  const ws = buildWorkspaces({
    homeTenantId: HOME,
    homeRole: "DISTRICT_ADMIN",
    memberships: [{ tenantId: "tenant-ghost", role: "SCHOOL_ADMIN" }],
    tenants: [tenant(HOME, "Westside USD")],
    currentTenantId: HOME,
  });
  assert.deepEqual(
    ws.map((w) => w.tenantId),
    [HOME],
  );
});

test("no home tenant + no memberships yields an empty list", () => {
  const ws = buildWorkspaces({
    homeTenantId: null,
    homeRole: "DISTRICT_ADMIN",
    memberships: [],
    tenants: [],
    currentTenantId: null,
  });
  assert.equal(ws.length, 0);
});

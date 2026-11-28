/**
 * Prompt J1.3 & J1.4 unit checks for identity-svc:
 *   - Sponsor org detection (`B2B_FOUNDATION`, `B2B_NONPROFIT`)
 *   - `buildDistrictSettings` never reports `perLearnerDrilldownEnabled: true`
 *     for sponsor orgs even if a legacy featureOverrides row contains it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildDistrictSettings,
  isSponsorOrgTenantType,
  PER_LEARNER_DRILLDOWN_KEY,
} from "../src/lib/district-settings.js";

test("isSponsorOrgTenantType identifies B2B_FOUNDATION and B2B_NONPROFIT only", () => {
  assert.equal(isSponsorOrgTenantType("B2B_FOUNDATION"), true);
  assert.equal(isSponsorOrgTenantType("B2B_NONPROFIT"), true);
  assert.equal(isSponsorOrgTenantType("b2b_foundation"), true);
  assert.equal(isSponsorOrgTenantType("B2B_DISTRICT"), false);
  assert.equal(isSponsorOrgTenantType("B2B_SCHOOL"), false);
  assert.equal(isSponsorOrgTenantType("B2C_FAMILY"), false);
  assert.equal(isSponsorOrgTenantType(null), false);
});

test("buildDistrictSettings forces perLearnerDrilldownEnabled=false for sponsor orgs (J1.4)", () => {
  for (const tenantType of ["B2B_FOUNDATION", "B2B_NONPROFIT"] as const) {
    const view = buildDistrictSettings({
      tenant: {
        name: "Test Sponsor",
        type: tenantType,
        status: "active",
        licensingTier: "B2B_SEAT_LICENSED",
        seatLimit: 50,
        settings: {},
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
      settingsRow: {
        featureOverrides: { [PER_LEARNER_DRILLDOWN_KEY]: true },
      },
      seatPool: { total: 50, allocated: 0, used: 10 },
      subscription: null,
    });
    assert.equal(view.privacy.perLearnerDrilldownEnabled, false, `${tenantType} must remain aggregate-only`);
  }

  // Regular school district still honors its explicit override.
  const districtView = buildDistrictSettings({
    tenant: {
      name: "Test District",
      type: "B2B_DISTRICT",
      status: "active",
      licensingTier: "B2B_SEAT_LICENSED",
      seatLimit: 300,
      settings: {},
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
    settingsRow: {
      featureOverrides: { [PER_LEARNER_DRILLDOWN_KEY]: true },
    },
    seatPool: { total: 300, allocated: 100, used: 30 },
    subscription: null,
  });
  assert.equal(districtView.privacy.perLearnerDrilldownEnabled, true);
});

/**
 * District settings composition — pure assembler tests. Cover the section
 * derivations (profile / org-system / curriculum / notifications / SSO /
 * branding / features / provisioning / license) without a database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildDistrictSettings,
  isPerLearnerDrilldownEnabled,
  resolveOrgType,
  resolveCurriculumPolicy,
  PER_LEARNER_DRILLDOWN_KEY,
  type DistrictSettingsInput,
} from "../src/lib/district-settings.js";

const base = (over: Partial<DistrictSettingsInput> = {}): DistrictSettingsInput => ({
  tenant: {
    name: "Westside USD",
    type: "B2B_DISTRICT",
    status: "active",
    licensingTier: "B2B_SEAT_LICENSED",
    seatLimit: 50,
    settings: {},
    createdAt: new Date("2026-01-15T00:00:00Z"),
    ...(over.tenant ?? {}),
  },
  settingsRow: over.settingsRow ?? null,
  seatPool: over.seatPool ?? null,
  subscription: over.subscription ?? null,
});

// ---------- org type ----------

test("resolveOrgType maps tenant types and honors settings.orgKind", () => {
  assert.equal(resolveOrgType("B2B_DISTRICT", undefined), "district");
  assert.equal(resolveOrgType("B2B_SCHOOL", undefined), "school");
  assert.equal(resolveOrgType("B2B_NONPROFIT", undefined), "nonprofit");
  assert.equal(resolveOrgType("B2B_FOUNDATION", undefined), "foundation");
  // orgKind refines (e.g. a district-typed tenant run as a program)
  assert.equal(resolveOrgType("B2B_DISTRICT", "program"), "program");
  assert.equal(resolveOrgType("B2B_NONPROFIT", "foundation"), "foundation");
});

test("profile reflects the real tenant + the org-system kind follows the type", () => {
  const v = buildDistrictSettings(base());
  assert.equal(v.profile.name, "Westside USD");
  assert.equal(v.profile.organizationType, "district");
  assert.equal(v.profile.organizationTypeLabel, "School district");
  assert.equal(v.profile.status, "active");
  assert.equal(v.orgSystem.kind, "school_system");
  assert.equal(v.orgSystem.label, "School system");
});

test("a nonprofit/foundation/program org is a PROGRAM system", () => {
  for (const type of ["B2B_NONPROFIT", "B2B_FOUNDATION"]) {
    const v = buildDistrictSettings(base({ tenant: { ...base().tenant!, type } }));
    assert.equal(v.orgSystem.kind, "program_system");
    assert.equal(v.orgSystem.label, "Program system");
  }
});

// ---------- curriculum policy ----------

test("curriculum policy is platform_default when unset, configured when present", () => {
  const def = buildDistrictSettings(base());
  assert.equal(def.curriculumPolicy.source, "platform_default");
  assert.equal(def.curriculumPolicy.mode, "location_based");

  const configured = buildDistrictSettings(
    base({
      tenant: {
        ...base().tenant!,
        settings: {
          curriculumPolicy: {
            mode: "district_default",
            defaultCurriculumId: "ccss-math",
            allowSchoolOverrides: false,
            unmappedLearnerBehavior: "block_activation",
          },
        },
      },
    }),
  );
  assert.equal(configured.curriculumPolicy.source, "configured");
  assert.equal(configured.curriculumPolicy.mode, "district_default");
  assert.equal(configured.curriculumPolicy.defaultCurriculum, "ccss-math");
  assert.equal(configured.curriculumPolicy.allowSchoolOverrides, false);
  assert.equal(configured.curriculumPolicy.unmappedLearnerBehavior, "block_activation");
});

// ---------- notifications ----------

test("notifications report effective state with configured vs default source", () => {
  const v = buildDistrictSettings(
    base({ settingsRow: { notificationPrefs: { weeklyReports: true, emailNotifications: false } } }),
  );
  const weekly = v.notifications.find((n) => n.key === "weeklyReports")!;
  const email = v.notifications.find((n) => n.key === "emailNotifications")!;
  const baseline = v.notifications.find((n) => n.key === "baselineNotifications")!;
  assert.equal(weekly.enabled, true);
  assert.equal(weekly.source, "configured");
  assert.equal(email.enabled, false);
  assert.equal(email.source, "configured");
  // untouched category keeps its default + is flagged as a default
  assert.equal(baseline.enabled, true);
  assert.equal(baseline.source, "default");
});

// ---------- SSO ----------

test("SSO summary derives enabled/provider/status and never exposes secrets", () => {
  const off = buildDistrictSettings(base());
  assert.equal(off.sso.enabled, false);
  assert.equal(off.sso.status, "not_configured");

  const on = buildDistrictSettings(
    base({ settingsRow: { ssoConfig: { provider: "okta", idpCert: "SECRET", status: "active" } } }),
  );
  assert.equal(on.sso.enabled, true);
  assert.equal(on.sso.provider, "okta");
  assert.equal(on.sso.status, "active");
  assert.equal((on.sso as Record<string, unknown>).idpCert, undefined);
});

// ---------- branding + features ----------

test("branding summary flags custom vs default; features list reflects overrides", () => {
  const dflt = buildDistrictSettings(base());
  assert.equal(dflt.brandingSummary.source, "default");
  assert.equal(dflt.brandingSummary.hasLogo, false);
  assert.deepEqual(dflt.features, []);

  const custom = buildDistrictSettings(
    base({
      settingsRow: {
        branding: { displayName: "Westside", primaryColor: "#0D9488", logoUrl: "https://cdn/x.png" },
        featureOverrides: { advancedAnalytics: true, betaTutor: false },
      },
    }),
  );
  assert.equal(custom.brandingSummary.source, "custom");
  assert.equal(custom.brandingSummary.hasLogo, true);
  assert.equal(custom.brandingSummary.primaryColor, "#0D9488");
  assert.equal(custom.features.length, 2);
  assert.equal(custom.features.find((f) => f.key === "advancedAnalytics")?.enabled, true);
  assert.equal(custom.features.find((f) => f.key === "betaTutor")?.enabled, false);
});

// ---------- privacy: per-learner drill-down (design §7 — off by default) ----------

test("per-learner drill-down is OFF by default; only a stored override changes it", () => {
  const dflt = buildDistrictSettings(base());
  assert.equal(dflt.privacy.perLearnerDrilldownEnabled, false);
  assert.equal(dflt.privacy.source, "default");

  const on = buildDistrictSettings(
    base({ settingsRow: { featureOverrides: { [PER_LEARNER_DRILLDOWN_KEY]: true } } }),
  );
  assert.equal(on.privacy.perLearnerDrilldownEnabled, true);
  assert.equal(on.privacy.source, "configured");

  const explicitOff = buildDistrictSettings(
    base({ settingsRow: { featureOverrides: { [PER_LEARNER_DRILLDOWN_KEY]: false } } }),
  );
  assert.equal(explicitOff.privacy.perLearnerDrilldownEnabled, false);
  assert.equal(explicitOff.privacy.source, "configured");

  // A malformed (non-boolean, non-truthy-string) override still fails CLOSED.
  const junk = buildDistrictSettings(
    base({ settingsRow: { featureOverrides: { [PER_LEARNER_DRILLDOWN_KEY]: { nested: true } } } }),
  );
  assert.equal(junk.privacy.perLearnerDrilldownEnabled, false);
});

// ---------- provisioning ----------

test("provisioning policy defaults to enabled for seat-licensed tenants", () => {
  const v = buildDistrictSettings(base());
  assert.equal(v.provisioningPolicy.source, "platform_default");
  assert.equal(v.provisioningPolicy.districtLearnerProvisioning, true);
  assert.equal(v.provisioningPolicy.bulkImport, true);
  assert.equal(v.provisioningPolicy.parentConnectionRequired, false);

  const unlicensed = buildDistrictSettings(
    base({ tenant: { ...base().tenant!, licensingTier: null, seatLimit: 0 } }),
  );
  assert.equal(unlicensed.provisioningPolicy.districtLearnerProvisioning, false);
});

// ---------- license / seats ----------

test("license uses the seat pool when present and computes utilization + remaining", () => {
  const v = buildDistrictSettings(
    base({
      seatPool: { total: 50, allocated: 30, used: 20 },
      subscription: { plan: "enterprise", status: "ACTIVE", currentPeriodEnd: new Date("2027-01-01T00:00:00Z") },
    }),
  );
  assert.equal(v.license.source, "seat_pool");
  assert.equal(v.license.plan, "enterprise");
  assert.equal(v.license.seatsTotal, 50);
  assert.equal(v.license.seatsUsed, 20);
  assert.equal(v.license.seatsRemaining, 30);
  assert.equal(v.license.utilizationPct, 40);
  assert.equal(v.license.periodEnd, "2027-01-01T00:00:00.000Z");
});

test("license falls back to the tenant seat limit when there is no pool", () => {
  const v = buildDistrictSettings(base());
  assert.equal(v.license.source, "tenant");
  assert.equal(v.license.seatsTotal, 50);
  assert.equal(v.license.seatsUsed, null);
  assert.equal(v.license.utilizationPct, null);
});

// ---------- resilience ----------

test("a null tenant + null settings row yields safe defaults, not a crash", () => {
  const v = buildDistrictSettings({ tenant: null, settingsRow: null, seatPool: null, subscription: null });
  assert.equal(v.profile.name, "—");
  assert.equal(v.profile.organizationType, "district");
  assert.equal(v.notifications.length, 5);
  assert.equal(v.features.length, 0);
  assert.equal(v.license.seatsTotal, null);
});

// ---------- curriculum policy (shared with the curriculum console) ----------

test("resolveCurriculumPolicy returns the platform default when unconfigured", () => {
  const p = resolveCurriculumPolicy(null);
  assert.equal(p.source, "platform_default");
  assert.equal(p.mode, "location_based");
  assert.equal(p.defaultCurriculum, null);
  assert.equal(p.allowSchoolOverrides, true);
  assert.equal(p.allowManualOverrides, true);
  assert.equal(p.unmappedLearnerBehavior, "manual_review");
});

// ---------- per-learner drill-down route gate (fail closed) ----------

test("isPerLearnerDrilldownEnabled fails closed on absent/malformed overrides", () => {
  assert.equal(isPerLearnerDrilldownEnabled(undefined), false);
  assert.equal(isPerLearnerDrilldownEnabled(null), false);
  assert.equal(isPerLearnerDrilldownEnabled("nope"), false);
  assert.equal(isPerLearnerDrilldownEnabled({}), false);
  assert.equal(isPerLearnerDrilldownEnabled({ [PER_LEARNER_DRILLDOWN_KEY]: "banana" }), false);
  assert.equal(isPerLearnerDrilldownEnabled({ [PER_LEARNER_DRILLDOWN_KEY]: false }), false);
});

test("isPerLearnerDrilldownEnabled honors an explicit true override only", () => {
  assert.equal(isPerLearnerDrilldownEnabled({ [PER_LEARNER_DRILLDOWN_KEY]: true }), true);
  assert.equal(isPerLearnerDrilldownEnabled({ [PER_LEARNER_DRILLDOWN_KEY]: "true" }), true);
});

test("resolveCurriculumPolicy reads a configured override from tenant settings", () => {
  const p = resolveCurriculumPolicy({
    curriculumPolicy: {
      mode: "district_default",
      defaultCurriculumId: "Common Core State Standards",
      allowSchoolOverrides: false,
      allowManualOverrides: false,
      unmappedLearnerBehavior: "block",
    },
  });
  assert.equal(p.source, "configured");
  assert.equal(p.mode, "district_default");
  assert.equal(p.defaultCurriculum, "Common Core State Standards");
  assert.equal(p.allowSchoolOverrides, false);
  assert.equal(p.allowManualOverrides, false);
  assert.equal(p.unmappedLearnerBehavior, "block");
});

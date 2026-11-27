/**
 * District settings composition — pure assembler (district-admin settings console).
 *
 * The `/api/district/settings` route does the DB I/O; this module turns the raw
 * rows (the tenant, the `district_settings` jsonb row, the seat pool, and the
 * subscription) into the structured, section-per-concern payload the settings
 * page renders. It is PURE so it is fully unit-testable without a database.
 *
 * Honesty rule: every value is REAL — derived from the tenant/settings/seat/
 * subscription rows — or a clearly-labelled platform default (the actual
 * effective behaviour when a district hasn't overridden it). Nothing here
 * fabricates a configured policy that doesn't exist; "not configured" /
 * "platform default" is surfaced as such via `source`.
 */

import { jurisdictionLabel } from "./whole-learner-jurisdiction.js";

export type OrgType = "district" | "school" | "nonprofit" | "foundation" | "program";

type Json = Record<string, unknown>;

export interface DistrictSettingsInput {
  tenant: {
    name: string;
    type: string | null;
    status: string | null;
    licensingTier: string | null;
    seatLimit: number | null;
    settings: Json | null;
    createdAt: Date | string | null;
  } | null;
  settingsRow: {
    notificationPrefs?: Json | null;
    ssoConfig?: Json | null;
    branding?: Json | null;
    featureOverrides?: Json | null;
    // Whole-learner district policy (migration 0384): the legal jurisdiction.
    jurisdictionCountry?: string | null;
    jurisdictionSubdivision?: string | null;
    jurisdictionNcesId?: string | null;
    jurisdictionVerifiedAt?: Date | string | null;
    jurisdictionSetAt?: Date | string | null;
  } | null;
  seatPool: { total: number; allocated: number; used: number } | null;
  subscription: { plan?: string | null; status?: string | null; currentPeriodEnd?: Date | string | null } | null;
}

const ORG_TYPE_LABEL: Record<OrgType, string> = {
  district: "School district",
  school: "School",
  nonprofit: "Nonprofit",
  foundation: "Foundation",
  program: "Program",
};

/** Map the tenant type (+ optional `settings.orgKind` refinement) to an org type. */
export function resolveOrgType(tenantType: string | null | undefined, orgKind: unknown): OrgType {
  const kind = typeof orgKind === "string" ? orgKind.toLowerCase() : "";
  if (kind === "nonprofit" || kind === "foundation" || kind === "program" || kind === "district" || kind === "school") {
    return kind as OrgType;
  }
  switch (tenantType) {
    case "B2B_DISTRICT":
      return "district";
    case "B2B_SCHOOL":
      return "school";
    case "B2B_NONPROFIT":
      return "nonprofit";
    case "B2B_FOUNDATION":
      return "foundation";
    default:
      return "district";
  }
}

function asString(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function asBool(v: unknown, fallback: boolean): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") return v === "true" || v === "1" || v === "on";
  return fallback;
}

function isoOrNull(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Format a location stored either as a string or a {city,state,country} object. */
function formatLocation(loc: unknown): string | null {
  if (typeof loc === "string") return loc.trim() || null;
  if (loc && typeof loc === "object") {
    const o = loc as Json;
    const parts = [o.city, o.stateProvinceRegion ?? o.state, o.country]
      .map((p) => (typeof p === "string" ? p.trim() : ""))
      .filter(Boolean);
    return parts.length ? parts.join(", ") : null;
  }
  return null;
}

export interface CurriculumPolicyView {
  mode: string;
  defaultCurriculum: string | null;
  allowSchoolOverrides: boolean;
  allowManualOverrides: boolean;
  unmappedLearnerBehavior: string;
  source: "configured" | "platform_default";
}

/**
 * Resolve the effective district curriculum policy from the tenant `settings`
 * jsonb — a configured override (`settings.curriculumPolicy`) or the real
 * platform default (location-based resolution). Shared by the settings console
 * and the curriculum console so both read the exact same shape + defaults.
 */
export function resolveCurriculumPolicy(tenantSettings: Json | null | undefined): CurriculumPolicyView {
  const settings: Json = (tenantSettings as Json) ?? {};
  const cp = (settings.curriculumPolicy as Json) ?? null;
  return cp
    ? {
        mode: asString(cp.mode) ?? "location_based",
        defaultCurriculum: asString(cp.defaultCurriculumId) ?? asString(cp.defaultCurriculum),
        allowSchoolOverrides: asBool(cp.allowSchoolOverrides, true),
        allowManualOverrides: asBool(cp.allowManualOverrides, true),
        unmappedLearnerBehavior: asString(cp.unmappedLearnerBehavior) ?? "manual_review",
        source: "configured",
      }
    : {
        mode: "location_based",
        defaultCurriculum: null,
        allowSchoolOverrides: true,
        allowManualOverrides: true,
        unmappedLearnerBehavior: "manual_review",
        source: "platform_default",
      };
}

/**
 * Per-learner drill-down (Adaptive Lesson Shell design §7: "per-child
 * drill-down off by default for District"). Stored as a boolean under this key
 * in `district_settings.feature_overrides` — the same per-tenant override
 * store identity-svc already consults for `forceMfa` and the enterprise
 * feature flags — so it persists through the existing
 * `PUT /api/district/settings` featureOverrides write with no new column.
 * Absent = OFF: district reporting is aggregate-first by default.
 */
export const PER_LEARNER_DRILLDOWN_KEY = "perLearnerDrilldown";

const NOTIFICATION_CATEGORIES: Array<{ key: string; label: string; default: boolean }> = [
  { key: "emailNotifications", label: "Email notifications", default: true },
  { key: "invitationEmails", label: "Invitation emails", default: true },
  { key: "baselineNotifications", label: "Baseline updates", default: true },
  { key: "weeklyReports", label: "Weekly reports", default: false },
  { key: "failureAlerts", label: "Provisioning & email failure alerts", default: true },
];

export interface DistrictSettingsView {
  // Raw jsonb (kept for backward compatibility with existing consumers).
  notificationPrefs: Json;
  ssoConfig: Json;
  branding: Json;
  featureOverrides: Json;
  // Structured, section-per-concern view.
  profile: {
    name: string;
    organizationType: OrgType;
    organizationTypeLabel: string;
    status: string;
    location: string | null;
    createdAt: string | null;
  };
  orgSystem: {
    kind: "school_system" | "program_system";
    label: string;
    displayName: string;
    status: string;
  };
  curriculumPolicy: CurriculumPolicyView;
  notifications: Array<{ key: string; label: string; enabled: boolean; source: "configured" | "default" }>;
  sso: { enabled: boolean; provider: string | null; status: string };
  brandingSummary: { displayName: string | null; primaryColor: string | null; hasLogo: boolean; source: "custom" | "default" };
  features: Array<{ key: string; enabled: boolean; source: "district" }>;
  /** Privacy posture (design §7): per-learner drill-down is OFF unless the
   *  district has stored an explicit `perLearnerDrilldown: true` override. */
  privacy: { perLearnerDrilldownEnabled: boolean; source: "configured" | "default" };
  /**
   * Legal jurisdiction for the whole-learner (health & SEL) policy. `source`
   * is "not_configured" until a district admin sets it (step-up) — and until
   * then no sensitive content is served, which the settings page says plainly.
   */
  jurisdiction: {
    country: string | null;
    subdivision: string | null;
    ncesId: string | null;
    label: string | null;
    verifiedAt: string | null;
    setAt: string | null;
    source: "configured" | "not_configured";
  };
  provisioningPolicy: {
    districtLearnerProvisioning: boolean;
    schoolLearnerProvisioning: boolean;
    teacherLearnerProvisioning: boolean;
    bulkImport: boolean;
    parentConnectionRequired: boolean;
    source: "configured" | "platform_default";
  };
  license: {
    plan: string | null;
    licensingTier: string | null;
    status: string;
    seatsTotal: number | null;
    seatsAllocated: number | null;
    seatsUsed: number | null;
    seatsRemaining: number | null;
    utilizationPct: number | null;
    periodEnd: string | null;
    source: "seat_pool" | "subscription" | "tenant";
  };
}

/**
 * Route-level gate for per-learner drill-down, from a raw featureOverrides
 * blob. Fail closed: absent row, malformed value, or anything but an
 * explicit true all mean OFF (aggregate-first district reporting) — the
 * same semantics the settings view reports.
 */
export function isSponsorOrgTenantType(tenantType: string | null | undefined): boolean {
  const t = String(tenantType ?? "").trim().toUpperCase();
  return t === "B2B_FOUNDATION" || t === "B2B_NONPROFIT";
}

export function isPerLearnerDrilldownEnabled(featureOverrides: unknown): boolean {
  if (!featureOverrides || typeof featureOverrides !== "object") return false;
  const overrides = featureOverrides as Record<string, unknown>;
  if (!Object.prototype.hasOwnProperty.call(overrides, PER_LEARNER_DRILLDOWN_KEY)) return false;
  return asBool(overrides[PER_LEARNER_DRILLDOWN_KEY], false);
}

export function buildDistrictSettings(input: DistrictSettingsInput): DistrictSettingsView {
  const tenant = input.tenant;
  const settings: Json = (tenant?.settings as Json) ?? {};
  const row = input.settingsRow ?? {};
  const notificationPrefs = (row.notificationPrefs as Json) ?? {};
  const ssoConfig = (row.ssoConfig as Json) ?? {};
  const branding = (row.branding as Json) ?? {};
  const featureOverrides = (row.featureOverrides as Json) ?? {};

  const orgType = resolveOrgType(tenant?.type, settings.orgKind);
  const status = asString(tenant?.status) ?? "active";

  // --- Curriculum policy: configured override (settings.curriculumPolicy) or the
  //     real platform default (location-based resolution → platform default).
  //     Shared with the curriculum console via resolveCurriculumPolicy. ---
  const curriculumPolicy = resolveCurriculumPolicy(settings);

  // --- Notifications: effective state per known category. ---
  const notifications = NOTIFICATION_CATEGORIES.map((c) => {
    const has = Object.prototype.hasOwnProperty.call(notificationPrefs, c.key);
    return {
      key: c.key,
      label: c.label,
      enabled: has ? asBool(notificationPrefs[c.key], c.default) : c.default,
      source: (has ? "configured" : "default") as "configured" | "default",
    };
  });

  // --- SSO: safe summary (never the cert/secret material). ---
  const ssoEnabled = asBool(ssoConfig.enabled, false) || !!asString(ssoConfig.provider);
  const sso = {
    enabled: ssoEnabled,
    provider: asString(ssoConfig.provider),
    status: asString(ssoConfig.status) ?? (ssoEnabled ? "active" : "not_configured"),
  };

  // --- Branding summary. ---
  const hasLogo = !!asString(branding.logoUrl);
  const brandingDisplay = asString(branding.displayName);
  const primaryColor = asString(branding.primaryColor);
  const brandingSummary = {
    displayName: brandingDisplay,
    primaryColor,
    hasLogo,
    source: (hasLogo || brandingDisplay || primaryColor ? "custom" : "default") as "custom" | "default",
  };

  // --- Feature overrides → list. ---
  const features = Object.entries(featureOverrides).map(([key, value]) => ({
    key,
    enabled: asBool(value, false),
    source: "district" as const,
  }));

  // --- Privacy: per-learner drill-down. Default OFF (aggregate-first district
  //     reporting). For sponsor orgs (B2B_FOUNDATION, B2B_NONPROFIT), self-enable
  //     is forbidden (J1.4) — child-level sharing requires per-family consent. ---
  const sponsorOrg = isSponsorOrgTenantType(tenant?.type);
  const hasDrilldownOverride =
    !sponsorOrg && Object.prototype.hasOwnProperty.call(featureOverrides, PER_LEARNER_DRILLDOWN_KEY);
  const privacy: DistrictSettingsView["privacy"] = {
    perLearnerDrilldownEnabled: hasDrilldownOverride
      ? asBool(featureOverrides[PER_LEARNER_DRILLDOWN_KEY], false)
      : false,
    source: hasDrilldownOverride ? "configured" : "default",
  };

  // --- Provisioning policy: configured override or derived platform default. ---
  const pp = (settings.provisioning as Json) ?? null;
  const seatLicensed = tenant?.licensingTier === "B2B_SEAT_LICENSED" || (tenant?.seatLimit ?? 0) > 0;
  const provisioningPolicy: DistrictSettingsView["provisioningPolicy"] = pp
    ? {
        districtLearnerProvisioning: asBool(pp.districtLearnerProvisioning, seatLicensed),
        schoolLearnerProvisioning: asBool(pp.schoolLearnerProvisioning, seatLicensed),
        teacherLearnerProvisioning: asBool(pp.teacherLearnerProvisioning, seatLicensed),
        bulkImport: asBool(pp.bulkImport, seatLicensed),
        parentConnectionRequired: asBool(pp.parentConnectionRequired, false),
        source: "configured",
      }
    : {
        districtLearnerProvisioning: seatLicensed,
        schoolLearnerProvisioning: seatLicensed,
        teacherLearnerProvisioning: seatLicensed,
        bulkImport: seatLicensed,
        parentConnectionRequired: false,
        source: "platform_default",
      };

  // --- License / seats. ---
  const sub = (settings.subscription as Json) ?? {};
  const plan = asString(input.subscription?.plan) ?? asString(sub.plan);
  const pool = input.seatPool;
  const seatsTotal = pool ? pool.total : tenant?.seatLimit ?? null;
  const seatsUsed = pool ? pool.used : null;
  const seatsAllocated = pool ? pool.allocated : null;
  const seatsRemaining = seatsTotal != null && seatsUsed != null ? Math.max(0, seatsTotal - seatsUsed) : null;
  const utilizationPct =
    seatsTotal && seatsTotal > 0 && seatsUsed != null ? Math.round((seatsUsed / seatsTotal) * 100) : null;
  const license: DistrictSettingsView["license"] = {
    plan,
    licensingTier: asString(tenant?.licensingTier),
    status: asString(input.subscription?.status) ?? status,
    seatsTotal,
    seatsAllocated,
    seatsUsed,
    seatsRemaining,
    utilizationPct,
    periodEnd: isoOrNull(input.subscription?.currentPeriodEnd),
    source: pool ? "seat_pool" : input.subscription ? "subscription" : "tenant",
  };

  // --- Jurisdiction (whole-learner policy): real columns or "not configured";
  //     never a guessed country. ---
  const jCountry = asString(row.jurisdictionCountry)?.toUpperCase() ?? null;
  const jSubdivision = jCountry ? (asString(row.jurisdictionSubdivision)?.toUpperCase() ?? null) : null;
  const jurisdiction: DistrictSettingsView["jurisdiction"] = {
    country: jCountry,
    subdivision: jSubdivision,
    ncesId: jCountry ? asString(row.jurisdictionNcesId) : null,
    label: jCountry ? jurisdictionLabel(jCountry, jSubdivision) : null,
    verifiedAt: jCountry ? isoOrNull(row.jurisdictionVerifiedAt ?? null) : null,
    setAt: jCountry ? isoOrNull(row.jurisdictionSetAt ?? null) : null,
    source: jCountry ? "configured" : "not_configured",
  };

  return {
    notificationPrefs,
    ssoConfig,
    branding,
    featureOverrides,
    profile: {
      name: asString(tenant?.name) ?? "—",
      organizationType: orgType,
      organizationTypeLabel: ORG_TYPE_LABEL[orgType],
      status,
      location: formatLocation(settings.location),
      createdAt: isoOrNull(tenant?.createdAt ?? null),
    },
    orgSystem: {
      kind: orgType === "nonprofit" || orgType === "foundation" || orgType === "program" ? "program_system" : "school_system",
      label:
        orgType === "nonprofit" || orgType === "foundation" || orgType === "program"
          ? "Program system"
          : "School system",
      displayName: asString(tenant?.name) ?? "—",
      status,
    },
    curriculumPolicy,
    notifications,
    sso,
    brandingSummary,
    features,
    privacy,
    jurisdiction,
    provisioningPolicy,
    license,
  };
}

/**
 * Registry-backed provider policy & dynamic connector catalog helper (I02/I03).
 *
 * Consumes `integration_providers` and immutable snapshots from
 * `integration_provider_versions` as the single authority for:
 *   - Installed adapter families (instructional + roster/SIS built-ins)
 *   - Active published capabilities, required scopes, and approved origins
 *   - Lifecycle enforcement (PUBLISHED vs PAUSED vs RETIRED vs unpublished)
 *   - Tenant availability scoping (`availability.mode === "selected"`)
 *   - Safe redacted secret-reference summaries
 */
import { eq, inArray, sql } from "drizzle-orm";
import { integrationProviders, integrationProviderVersions } from "@aivo/db";
import { getInstructionalConnector, instructionalProviders } from "../instructional/registry.js";
import { integrationRouteLog } from "./route-log.js";

export interface BuiltinConnectorDefinition {
  id: string;
  name: string;
  status: "available" | "coming_soon" | "paused" | "retired";
  category: "lms" | "sis" | "sso" | "assessment";
  description: string;
  icon: string;
  features: string[];
  /** Catalog-level authType ("oauth2" | "api_key"). */
  authType: "oauth2" | "api_key";
  /** Registry-level authType ("oauth2" | "api_token" | "none"). */
  registryAuthType: "oauth2" | "api_token" | "none";
  docsUrl: string;
  defaultCapabilities: string[];
  defaultScopes: string[];
  defaultOrigins: string[];
  instructional: boolean;
}

export const ROSTER_BUILTIN_FAMILIES = ["clever", "classlink", "powerschool"] as const;

export const BUILTIN_CONNECTOR_DEFINITIONS: readonly BuiltinConnectorDefinition[] = [
  {
    id: "google_classroom",
    name: "Google Classroom",
    status: "available",
    category: "lms",
    description: "Sync rosters, classes, topics, and classwork from Google Classroom.",
    icon: "google_classroom",
    features: ["roster_sync", "class_sync", "teacher_sync", "classwork_read", "material_read", "submission_state_read"],
    authType: "oauth2",
    registryAuthType: "oauth2",
    docsUrl: "https://developers.google.com/classroom",
    defaultCapabilities: [],
    defaultScopes: [],
    defaultOrigins: ["https://classroom.googleapis.com", "https://accounts.google.com", "https://oauth2.googleapis.com"],
    instructional: true,
  },
  {
    id: "clever",
    name: "Clever",
    status: "available",
    category: "sis",
    description: "Automatic roster sync via Clever's secure data platform.",
    icon: "clever",
    features: ["roster_sync", "school_sync", "teacher_sync", "section_sync"],
    authType: "oauth2",
    registryAuthType: "oauth2",
    docsUrl: "https://dev.clever.com",
    defaultCapabilities: ["ROSTER_SYNC"],
    defaultScopes: ["read:district_admin"],
    defaultOrigins: ["https://clever.com", "https://api.clever.com"],
    instructional: false,
  },
  {
    id: "classlink",
    name: "ClassLink",
    status: "available",
    category: "sso",
    description: "OneRoster-compatible roster sync and single sign-on via ClassLink.",
    icon: "classlink",
    features: ["roster_sync", "sso", "teacher_sync", "org_sync"],
    authType: "oauth2",
    registryAuthType: "oauth2",
    docsUrl: "https://developer.classlink.com",
    defaultCapabilities: ["ROSTER_SYNC", "SSO"],
    defaultScopes: ["oneroster", "profile"],
    defaultOrigins: ["https://launchpad.classlink.com", "https://nodeapi.classlink.com"],
    instructional: false,
  },
  {
    id: "canvas_lms",
    name: "Canvas LMS",
    status: "available",
    category: "lms",
    description:
      "Connect with Instructure Canvas for rosters and read-only classwork and course calendar import.",
    icon: "canvas",
    features: ["roster_sync", "class_sync", "classwork_read", "material_read", "submission_state_read"],
    authType: "api_key",
    registryAuthType: "oauth2",
    docsUrl: "https://canvas.instructure.com/doc/api",
    defaultCapabilities: [],
    defaultScopes: [],
    defaultOrigins: [],
    instructional: true,
  },
  {
    id: "schoology",
    name: "Schoology",
    status: "available",
    category: "lms",
    description:
      "Roster and class sync via Schoology/PowerSchool Learning, with read-only classwork and course calendar import.",
    icon: "schoology",
    features: ["roster_sync", "class_sync", "teacher_sync", "classwork_read"],
    authType: "oauth2",
    registryAuthType: "oauth2",
    docsUrl: "https://developers.schoology.com",
    defaultCapabilities: [],
    defaultScopes: [],
    defaultOrigins: ["https://app.schoology.com", "https://api.schoology.com"],
    instructional: true,
  },
  {
    id: "powerschool",
    name: "PowerSchool SIS",
    status: "available",
    category: "sis",
    description: "Direct PowerSchool SIS integration for student demographics and rosters.",
    icon: "powerschool",
    features: ["roster_sync", "demographics", "teacher_sync", "section_sync"],
    authType: "api_key",
    registryAuthType: "api_token",
    docsUrl: "https://support.powerschool.com",
    defaultCapabilities: ["ROSTER_SYNC"],
    defaultScopes: [],
    defaultOrigins: [],
    instructional: false,
  },
];

const BUILTIN_BY_ID = new Map<string, BuiltinConnectorDefinition>(
  BUILTIN_CONNECTOR_DEFINITIONS.map((d) => [d.id, d]),
);

const LMS_WRITE_CONNECTORS = new Set(["google_classroom", "canvas_lms", "schoology"]);
const LMS_WRITE_FEATURES = ["assignment_create", "grade_passback"] as const;

export const LTI_1_3_CANONICAL_ID = "lti_1_3";
export const LTI_1_3_CAPABILITIES = [
  "SSO",
  "DEEP_LINKING",
  "NRPS_READ",
  "AGS_LINEITEM",
  "AGS_SCORE_WRITE",
] as const;
export const LTI_1_3_DEFAULT_SCOPES = [
  "https://purl.imsglobal.org/spec/lti-ags/scope/lineitem",
  "https://purl.imsglobal.org/spec/lti-ags/scope/score",
  "https://purl.imsglobal.org/spec/lti-ags/scope/result.readonly",
  "https://purl.imsglobal.org/spec/lti-nrps/scope/contextmembership.readonly",
] as const;

export function isInstalledAdapterFamily(family: string): boolean {
  if (family === LTI_1_3_CANONICAL_ID) return true;
  if (getInstructionalConnector(family) !== null) return true;
  return (ROSTER_BUILTIN_FAMILIES as readonly string[]).includes(family);
}

export function implementedCapabilitiesForFamily(family: string): string[] {
  if (family === LTI_1_3_CANONICAL_ID) {
    return [...LTI_1_3_CAPABILITIES];
  }
  const instructional = getInstructionalConnector(family);
  if (instructional) {
    return [...(instructional.implementedCapabilities() as string[])];
  }
  const def = BUILTIN_BY_ID.get(family);
  return def ? [...def.defaultCapabilities] : [];
}

export function defaultScopesForFamily(family: string): string[] {
  if (family === LTI_1_3_CANONICAL_ID) {
    return [...LTI_1_3_DEFAULT_SCOPES];
  }
  const instructional = getInstructionalConnector(family);
  if (instructional) {
    return [...new Set(instructional.implementedCapabilities().flatMap((c) => instructional.requiredScopes(c)))];
  }
  const def = BUILTIN_BY_ID.get(family);
  return def ? [...def.defaultScopes] : [];
}

export function builtinProviderDefinitions() {
  const defs: Array<{
    canonicalId: string;
    displayName: string;
    adapterFamily: string;
    adapterVersion: string;
    authType: "oauth2" | "api_token" | "none";
    capabilities: string[];
    requiredScopes: string[];
    approvedOrigins: string[];
  }> = [];

  for (const family of instructionalProviders()) {
    const connector = getInstructionalConnector(family)!;
    const meta = BUILTIN_BY_ID.get(family);
    defs.push({
      canonicalId: family,
      displayName: meta?.name ?? family.replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()),
      adapterFamily: family,
      adapterVersion: "builtin-1",
      authType: meta?.registryAuthType ?? "oauth2",
      capabilities: [...(connector.implementedCapabilities() as string[])],
      requiredScopes: [
        ...new Set(connector.implementedCapabilities().flatMap((c) => connector.requiredScopes(c))),
      ],
      approvedOrigins: meta?.defaultOrigins ?? [],
    });
  }

  for (const family of ROSTER_BUILTIN_FAMILIES) {
    const meta = BUILTIN_BY_ID.get(family)!;
    defs.push({
      canonicalId: family,
      displayName: meta.name,
      adapterFamily: family,
      adapterVersion: "builtin-1",
      authType: meta.registryAuthType,
      capabilities: [...meta.defaultCapabilities],
      requiredScopes: [...meta.defaultScopes],
      approvedOrigins: [...meta.defaultOrigins],
    });
  }

  return defs;
}

/** Mask a secret reference key so raw Vault/secret URIs never leak in API reads. */
function maskSecretRefLabel(raw: string, index: number): string {
  const trimmed = raw.trim();
  if (!trimmed) return `ref_${index + 1}`;
  // Strip protocol/path prefixes and keep only a short non-sensitive key suffix.
  const withoutScheme = trimmed.replace(/^[a-z0-9+.-]+:\/\//i, "");
  const parts = withoutScheme.split("/").filter(Boolean);
  const key = parts[parts.length - 1] ?? `ref_${index + 1}`;
  const cleanKey = key.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 32);
  return cleanKey ? `key:${cleanKey}` : `ref_${index + 1}`;
}

export function redactSecretRefs(secretRefs: unknown): {
  secretRefsPresent: boolean;
  secretRefsCount: number;
  secretRefKeys: string[];
} {
  const arr = Array.isArray(secretRefs)
    ? secretRefs.map((s) => String(s)).filter((s) => s.trim().length > 0)
    : [];
  return {
    secretRefsPresent: arr.length > 0,
    secretRefsCount: arr.length,
    secretRefKeys: arr.map((s, idx) => maskSecretRefLabel(s, idx)),
  };
}

export type ProviderRejectionReason =
  | "ok"
  | "provider_paused"
  | "provider_retired"
  | "provider_not_published"
  | "provider_not_available_for_tenant"
  | "provider_not_found";

export interface EffectiveProviderPolicy {
  canonicalId: string;
  adapterFamily: string;
  displayName: string;
  lifecycle: string;
  allowed: boolean;
  reason: ProviderRejectionReason;
  publishedVersion: number | null;
  publishedVersionId: string | null;
  capabilities: string[];
  requiredScopes: string[];
  approvedOrigins: string[];
  availability: { mode: "all" | "selected"; tenantIds: string[] };
  authType: string;
  configSchema: any[];
  builtin: boolean;
}

function defaultBuiltinPolicy(canonicalId: string): EffectiveProviderPolicy | null {
  if (canonicalId === LTI_1_3_CANONICAL_ID) {
    return {
      canonicalId: LTI_1_3_CANONICAL_ID,
      adapterFamily: LTI_1_3_CANONICAL_ID,
      displayName: "LTI 1.3 Advantage",
      lifecycle: "PUBLISHED",
      allowed: true,
      reason: "ok",
      publishedVersion: 1,
      publishedVersionId: null,
      capabilities: [...LTI_1_3_CAPABILITIES],
      requiredScopes: [...LTI_1_3_DEFAULT_SCOPES],
      approvedOrigins: [],
      availability: { mode: "all", tenantIds: [] },
      authType: "oauth2",
      configSchema: [],
      builtin: true,
    };
  }
  const meta = BUILTIN_BY_ID.get(canonicalId);
  if (!meta) return null;
  return {
    canonicalId: meta.id,
    adapterFamily: meta.id,
    displayName: meta.name,
    lifecycle: "PUBLISHED",
    allowed: true,
    reason: "ok",
    publishedVersion: 1,
    publishedVersionId: null,
    capabilities: implementedCapabilitiesForFamily(meta.id),
    requiredScopes: defaultScopesForFamily(meta.id),
    approvedOrigins: [...meta.defaultOrigins],
    availability: { mode: "all", tenantIds: [] },
    authType: meta.registryAuthType,
    configSchema: [],
    builtin: true,
  };
}

function evaluateRowPolicy(
  row: any,
  versionRow: any | null,
  tenantId?: string,
): EffectiveProviderPolicy {
  const snap = (versionRow?.snapshot as Record<string, any> | undefined) ?? null;
  const source = snap ?? row;
  const availabilityRaw = source.availability ?? row.availability ?? { mode: "all", tenantIds: [] };
  const availability: { mode: "all" | "selected"; tenantIds: string[] } = {
    mode: availabilityRaw?.mode === "selected" ? "selected" : "all",
    tenantIds: Array.isArray(availabilityRaw?.tenantIds) ? availabilityRaw.tenantIds.map(String) : [],
  };

  let reason: ProviderRejectionReason = "ok";
  if (row.lifecycle === "PAUSED") {
    reason = "provider_paused";
  } else if (row.lifecycle === "RETIRED") {
    reason = "provider_retired";
  } else if (row.lifecycle !== "PUBLISHED") {
    reason = "provider_not_published";
  } else if (tenantId && availability.mode === "selected" && !availability.tenantIds.includes(tenantId)) {
    reason = "provider_not_available_for_tenant";
  }

  return {
    canonicalId: String(row.canonicalId),
    adapterFamily: String(source.adapterFamily ?? row.adapterFamily),
    displayName: String(source.displayName ?? row.displayName),
    lifecycle: String(row.lifecycle),
    allowed: reason === "ok",
    reason,
    publishedVersion: versionRow?.version ?? (row.lifecycle === "PUBLISHED" ? Number(row.version ?? 1) : null),
    publishedVersionId: row.publishedVersionId ? String(row.publishedVersionId) : null,
    capabilities: Array.isArray(source.capabilities) ? source.capabilities.map(String) : [],
    requiredScopes: Array.isArray(source.requiredScopes) ? source.requiredScopes.map(String) : [],
    approvedOrigins: Array.isArray(source.approvedOrigins) ? source.approvedOrigins.map(String) : [],
    availability,
    authType: String(source.authType ?? row.authType ?? "oauth2"),
    configSchema: Array.isArray(source.configSchema) ? source.configSchema : [],
    builtin: Boolean(row.builtin),
  };
}

/**
 * Resolve the effective runtime policy for a canonical provider id (and optional
 * tenantId). Reads the immutable snapshot from `integration_provider_versions`
 * when published, while still honoring live PAUSED/RETIRED status transitions.
 */
export async function resolvePublishedProviderPolicy(
  db: any,
  canonicalId: string,
  tenantId?: string,
): Promise<EffectiveProviderPolicy | null> {
  if (!db || typeof db.select !== "function") {
    throw new Error("Provider registry database unavailable");
  }
  try {
    const env=process.env.AIVO_DEPLOYMENT_ENV ?? null;
    const selected=await db.execute(sql`SELECT EXISTS(SELECT 1 FROM workforce_runtime_policy
      WHERE kind='integrations' AND target=${canonicalId} AND held AND (${env}::text IS NULL OR environment=${env})) AS held`);
    const [control]=Array.isArray(selected)?selected:selected.rows;
    if(typeof control?.held!=="boolean") throw new Error("Connector hold authority unavailable");
    if(control.held) return {canonicalId,adapterFamily:canonicalId,displayName:canonicalId,
      lifecycle:"PAUSED",allowed:false,reason:"provider_paused",publishedVersion:null,publishedVersionId:null,
      capabilities:[],requiredScopes:[],approvedOrigins:[],availability:{mode:"selected",tenantIds:[]},
      authType:"none",configSchema:[],builtin:false};
    const [row] = await db
      .select()
      .from(integrationProviders)
      .where(eq(integrationProviders.canonicalId, canonicalId))
      .limit(1);
    if (!row || row.canonicalId !== canonicalId || typeof row.lifecycle !== "string") {
      return defaultBuiltinPolicy(canonicalId);
    }
    let versionRow: any | null = null;
    if (row.publishedVersionId) {
      const [v] = await db
        .select()
        .from(integrationProviderVersions)
        .where(eq(integrationProviderVersions.id, row.publishedVersionId))
        .limit(1);
      if (!v) throw new Error("Published provider snapshot missing");
      versionRow = v;
    }
    return evaluateRowPolicy(row, versionRow, tenantId);
  } catch (err) {
    integrationRouteLog.logger.error({ err }, "provider registry policy unavailable");
    throw err;
  }
}

export function providerPolicyRejection(policy: EffectiveProviderPolicy): {
  status: 409;
  body: { error: string; code: string; providerId: string; lifecycle: string };
} {
  return {
    status: 409,
    body: {
      error: policy.reason,
      code: policy.reason,
      providerId: policy.canonicalId,
      lifecycle: policy.lifecycle,
    },
  };
}

/**
 * Whether an effective `lti_1_3` provider policy permits AGS score write-back.
 * Default built-in `lti_1_3` policy includes `AGS_SCORE_WRITE` and the AGS
 * score scope; an operator snapshot that pauses/retires `lti_1_3` or narrows
 * out `AGS_SCORE_WRITE` / `score` scope disables write-back immediately.
 */
export function ltiScoreWriteAllowedByPolicy(policy: EffectiveProviderPolicy | null): boolean {
  if (!policy) return true;
  if (!policy.allowed) return false;
  if (
    policy.capabilities.length > 0 &&
    !policy.capabilities.includes("AGS_SCORE_WRITE") &&
    !policy.capabilities.includes("GRADE_WRITEBACK") &&
    !policy.capabilities.includes("SUBMISSION_WRITE")
  ) {
    return false;
  }
  if (
    policy.requiredScopes.length > 0 &&
    !policy.requiredScopes.includes("https://purl.imsglobal.org/spec/lti-ags/scope/score")
  ) {
    return false;
  }
  return true;
}

/**
 * Whether an effective API LMS provider policy permits submission/grade write-back.
 * Built-in instructional definitions list `SUBMISSION_READ`/`CLASSWORK_READ` by default;
 * if an operator publishes a narrowed snapshot removing submission/write capabilities
 * (e.g. `READ_ONLY` or roster/classwork-only without `SUBMISSION_READ`/`SUBMISSION_WRITE`),
 * write-back is blocked.
 */
export function apiSubmissionWriteAllowedByPolicy(policy: EffectiveProviderPolicy | null): boolean {
  if (!policy) return true;
  if (!policy.allowed) return false;
  if (policy.capabilities.includes("READ_ONLY")) return false;
  if (
    policy.capabilities.length > 0 &&
    !policy.capabilities.includes("SUBMISSION_WRITE") &&
    !policy.capabilities.includes("GRADE_WRITEBACK") &&
    !policy.capabilities.includes("SUBMISSION_READ")
  ) {
    return false;
  }
  return true;
}

function featuresFromPolicy(
  familyMeta: BuiltinConnectorDefinition | undefined,
  policy: EffectiveProviderPolicy,
  includeWrites: boolean,
): string[] {
  const caps = new Set(policy.capabilities);
  const features = new Set<string>();
  const baseFeatures = familyMeta?.features ?? [];

  if (caps.has("ROSTER_SYNC") || !familyMeta?.instructional || caps.size === 0) {
    // Keep roster-level features unless explicitly narrowed on an instructional provider.
    for (const f of baseFeatures) {
      if (f === "roster_sync" || f === "school_sync" || f === "teacher_sync" || f === "section_sync" || f === "org_sync" || f === "demographics") {
        features.add(f);
      }
    }
  }
  if (caps.has("ROSTER_SYNC")) features.add("roster_sync");
  if (caps.has("SSO")) features.add("sso");
  if (caps.has("COURSE_DISCOVERY")) features.add("class_sync");
  if (caps.has("CLASSWORK_READ")) {
    features.add("classwork_read");
    features.add("material_read");
  }
  if (caps.has("SUBMISSION_READ")) features.add("submission_state_read");
  if (caps.has("CHANGE_NOTIFICATIONS")) features.add("change_notifications");
  if (caps.has("CALENDAR_READ")) features.add("calendar_sync");
  if (includeWrites && LMS_WRITE_CONNECTORS.has(policy.adapterFamily)) {
    for (const f of LMS_WRITE_FEATURES) features.add(f);
  }
  // Built-in default: if no capabilities were trimmed compared to base, ensure all base features remain present.
  if (features.size === 0 && baseFeatures.length > 0) {
    for (const f of baseFeatures) features.add(f);
  }
  return [...features];
}

export interface EffectiveConnectorCatalogItem {
  id: string;
  name: string;
  status: string;
  category: string;
  description: string;
  icon: string;
  features: string[];
  authType: string;
  docsUrl: string;
  adapterFamily?: string;
  capabilities?: string[];
  requiredScopes?: string[];
  approvedOrigins?: string[];
  publishedVersion?: number | null;
  builtin?: boolean;
}

export async function listEffectiveConnectors(
  db: any,
  tenantId?: string,
  opts: { lmsWritesEnabled?: boolean; includePaused?: boolean; includeAllTenants?: boolean } = {},
): Promise<EffectiveConnectorCatalogItem[]> {
  const writesOn = opts.lmsWritesEnabled ?? false;
  const staticFallback = () =>
    BUILTIN_CONNECTOR_DEFINITIONS.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      category: c.category,
      description: c.description,
      icon: c.icon,
      features:
        writesOn && LMS_WRITE_CONNECTORS.has(c.id)
          ? [...c.features, ...LMS_WRITE_FEATURES]
          : [...c.features],
      authType: c.authType,
      docsUrl: c.docsUrl,
      adapterFamily: c.id,
      capabilities: implementedCapabilitiesForFamily(c.id),
      requiredScopes: defaultScopesForFamily(c.id),
      approvedOrigins: [...c.defaultOrigins],
      publishedVersion: 1,
      builtin: true,
    }));

  if (!db || typeof db.select !== "function") {
    return staticFallback();
  }

  let rows: any[] = [];
  let versionMap = new Map<string, any>();
  try {
    rows = await db.select().from(integrationProviders);
    if (!Array.isArray(rows) || rows.length === 0) {
      return staticFallback();
    }
    const versionIds = rows
      .map((r) => r.publishedVersionId)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    if (versionIds.length > 0) {
      const versions = await db
        .select()
        .from(integrationProviderVersions)
        .where(inArray(integrationProviderVersions.id, versionIds));
      for (const v of versions) {
        versionMap.set(String(v.id), v);
      }
    }
  } catch {
    return staticFallback();
  }

  const byCanonical = new Map<string, any>(rows.map((r) => [String(r.canonicalId), r]));
  const items: EffectiveConnectorCatalogItem[] = [];
  const handled = new Set<string>();

  for (const builtin of BUILTIN_CONNECTOR_DEFINITIONS) {
    handled.add(builtin.id);
    const row = byCanonical.get(builtin.id);
    if (!row) {
      items.push(staticFallback().find((x) => x.id === builtin.id)!);
      continue;
    }
    const policy = evaluateRowPolicy(
      row,
      row.publishedVersionId ? (versionMap.get(String(row.publishedVersionId)) ?? null) : null,
      tenantId,
    );
    if (policy.lifecycle === "RETIRED") continue;
    if (
      !opts.includeAllTenants &&
      policy.availability.mode === "selected" &&
      (!tenantId || !policy.availability.tenantIds.includes(tenantId))
    ) {
      continue;
    }
    if (policy.lifecycle !== "PUBLISHED" && !(opts.includePaused && policy.lifecycle === "PAUSED")) continue;
    items.push({
      id: policy.canonicalId,
      name: policy.displayName || builtin.name,
      status: policy.lifecycle === "PUBLISHED" ? "available" : policy.lifecycle === "PAUSED" ? "paused" : "unavailable",
      category: builtin.category,
      description: builtin.description,
      icon: builtin.icon,
      features: featuresFromPolicy(builtin, policy, writesOn),
      authType: policy.authType === "api_token" && builtin.authType === "api_key" ? "api_key" : builtin.authType,
      docsUrl: builtin.docsUrl,
      adapterFamily: policy.adapterFamily,
      capabilities: policy.capabilities,
      requiredScopes: policy.requiredScopes,
      approvedOrigins: policy.approvedOrigins,
      publishedVersion: policy.publishedVersion,
      builtin: true,
    });
  }

  // Add published custom provider instances configured via Platform Provider Registry.
  for (const row of rows) {
    const cid = String(row.canonicalId);
    if (handled.has(cid)) continue;
    const policy = evaluateRowPolicy(
      row,
      row.publishedVersionId ? (versionMap.get(String(row.publishedVersionId)) ?? null) : null,
      tenantId,
    );
    if (policy.lifecycle !== "PUBLISHED" && !(opts.includePaused && policy.lifecycle === "PAUSED")) {
      continue;
    }
    if (
      !opts.includeAllTenants &&
      policy.availability.mode === "selected" &&
      (!tenantId || !policy.availability.tenantIds.includes(tenantId))
    ) {
      continue;
    }
    const familyMeta = BUILTIN_BY_ID.get(policy.adapterFamily);
    if (!familyMeta) continue;
    items.push({
      id: policy.canonicalId,
      name: policy.displayName,
      status: policy.lifecycle === "PUBLISHED" ? "available" : "paused",
      category: familyMeta.category,
      description: familyMeta.description,
      icon: familyMeta.icon,
      features: featuresFromPolicy(familyMeta, policy, writesOn),
      authType: policy.authType === "api_token" ? "api_key" : policy.authType,
      docsUrl: familyMeta.docsUrl,
      adapterFamily: policy.adapterFamily,
      capabilities: policy.capabilities,
      requiredScopes: policy.requiredScopes,
      approvedOrigins: policy.approvedOrigins,
      publishedVersion: policy.publishedVersion,
      builtin: false,
    });
  }

  return items;
}

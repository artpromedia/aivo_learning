/**
 * Durable per-tenant feature-flag resolution for `family-svc`.
 *
 * Precedence (highest wins):
 *   1. Kill switch (`AIVO_KILL_<FLAG_ENV_NAME>`) — evaluated live on every call
 *      so break-glass env flips take effect immediately without waiting for TTL.
 *   2. Per-tenant override stored in `district_settings.feature_overrides`
 *      (`@aivo/db` / `drizzle-orm`).
 *   3. Process environment default (`resolveEnterpriseFlags(process.env)`).
 */
import { eq } from "drizzle-orm";
import { districtSettings } from "@aivo/db";
import {
  ENTERPRISE_FLAG_ENV_VARS,
  FOCUS_FLAG_KEYS,
  createTenantFlagResolver,
  isFocusGloballyKilled,
  isValidFlagKey,
  killSwitchEnvVar,
  readBooleanFromSource,
  resolveEnterpriseFlags,
  type EnterpriseFeatureFlags,
  type EnterpriseFlagKey,
  type TenantFlagResolver,
  type TenantOverrides,
} from "@aivo/feature-flags";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROD_CACHE_TTL_MS = 15_000;

function isTestRuntime(): boolean {
  return (
    process.env.NODE_ENV === "test" ||
    process.execArgv.includes("--test") ||
    process.argv.includes("--test")
  );
}

function envSnapshotFingerprint(env: Record<string, string | undefined>): string {
  const parts: string[] = [];
  for (const [key, envVar] of Object.entries(ENTERPRISE_FLAG_ENV_VARS)) {
    const flagKey = key as EnterpriseFlagKey;
    parts.push(
      `${envVar}=${env[envVar] ?? ""}`,
      `${killSwitchEnvVar(flagKey)}=${env[killSwitchEnvVar(flagKey)] ?? ""}`,
    );
  }
  parts.push(`AIVO_KILL_FOCUS=${env.AIVO_KILL_FOCUS ?? ""}`);
  return parts.join("|");
}

function enforceLiveKillSwitches(
  flags: EnterpriseFeatureFlags,
  env: Record<string, string | undefined>,
): EnterpriseFeatureFlags {
  let mutated = false;
  const copy: EnterpriseFeatureFlags = { ...flags };
  for (const key of Object.keys(ENTERPRISE_FLAG_ENV_VARS) as EnterpriseFlagKey[]) {
    if (readBooleanFromSource(env, killSwitchEnvVar(key), false) && copy[key]) {
      copy[key] = false;
      mutated = true;
    }
  }
  if (isFocusGloballyKilled(env)) {
    for (const key of FOCUS_FLAG_KEYS) {
      if (copy[key]) {
        copy[key] = false;
        mutated = true;
      }
    }
  }
  return mutated ? copy : flags;
}

async function loadDistrictOverridesFromDb(
  db: unknown,
  tenantId: string,
): Promise<TenantOverrides | null> {
  if (!db || !UUID_RE.test(tenantId)) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await (db as any)
      .select({ featureOverrides: districtSettings.featureOverrides })
      .from(districtSettings)
      .where(eq(districtSettings.tenantId, tenantId))
      .limit(1);
    const raw = rows?.[0]?.featureOverrides;
    if (!raw || typeof raw !== "object") return null;
    const out: TenantOverrides = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (isValidFlagKey(key) && typeof value === "boolean") {
        out[key] = value;
      }
    }
    return out;
  } catch {
    return null;
  }
}

let customLoader: ((tenantId: string) => Promise<TenantOverrides | null>) | null = null;
const resolversByDb = new WeakMap<
  object,
  { resolver: TenantFlagResolver; lastEnvFingerprint: string }
>();
let fallbackResolverState: { resolver: TenantFlagResolver; lastEnvFingerprint: string } | null =
  null;

function getResolverForDb(db: unknown): TenantFlagResolver {
  const env = process.env as Record<string, string | undefined>;
  const fp = envSnapshotFingerprint(env);
  const ttl = isTestRuntime() ? 0 : PROD_CACHE_TTL_MS;

  if (customLoader || !db || typeof db !== "object") {
    if (!fallbackResolverState) {
      fallbackResolverState = {
        resolver: createTenantFlagResolver({
          loadOverrides: (tenantId: string) =>
            customLoader ? customLoader(tenantId) : loadDistrictOverridesFromDb(db, tenantId),
          cacheTtlMs: ttl,
        }),
        lastEnvFingerprint: fp,
      };
    } else if (fallbackResolverState.lastEnvFingerprint !== fp) {
      fallbackResolverState.resolver.invalidate();
      fallbackResolverState.lastEnvFingerprint = fp;
    }
    return fallbackResolverState.resolver;
  }

  let entry = resolversByDb.get(db);
  if (!entry) {
    entry = {
      resolver: createTenantFlagResolver({
        loadOverrides: (tenantId: string) => loadDistrictOverridesFromDb(db, tenantId),
        cacheTtlMs: ttl,
      }),
      lastEnvFingerprint: fp,
    };
    resolversByDb.set(db, entry);
  } else if (entry.lastEnvFingerprint !== fp) {
    entry.resolver.invalidate();
    entry.lastEnvFingerprint = fp;
  }
  return entry.resolver;
}

/** Instant break-glass check for `AIVO_KILL_<NAME>`. */
export function isFamilyFlagKilled(
  flagKey: EnterpriseFlagKey,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if ((FOCUS_FLAG_KEYS as readonly EnterpriseFlagKey[]).includes(flagKey) && isFocusGloballyKilled(env)) {
    return true;
  }
  return readBooleanFromSource(env, killSwitchEnvVar(flagKey), false);
}

/**
 * Resolve all enterprise flags for `tenantId` using durable
 * `district_settings.feature_overrides` with kill-switch > tenant-override >
 * env-default precedence.
 */
export async function resolveFamilyTenantFlags(
  db: unknown,
  tenantId: string | null | undefined,
): Promise<EnterpriseFeatureFlags> {
  const env = process.env as Record<string, string | undefined>;
  const trimmed = tenantId?.trim() || null;
  if (!trimmed || (!customLoader && !UUID_RE.test(trimmed))) {
    return enforceLiveKillSwitches(resolveEnterpriseFlags(env), env);
  }
  const resolved = await getResolverForDb(db).resolveForTenant(trimmed);
  return enforceLiveKillSwitches(resolved, env);
}

/** Resolve a single enterprise flag for `tenantId` (optionally against a custom `env` snapshot). */
export async function isFamilyTenantFlagEnabled(
  db: unknown,
  tenantId: string | null | undefined,
  flagKey: EnterpriseFlagKey,
  envOverride?: Record<string, string | undefined>,
): Promise<boolean> {
  const env = envOverride ?? (process.env as Record<string, string | undefined>);
  if (isFamilyFlagKilled(flagKey, env)) return false;
  if (envOverride && envOverride !== process.env) {
    const trimmed = tenantId?.trim() || null;
    const overrides =
      trimmed && (customLoader || UUID_RE.test(trimmed))
        ? customLoader
          ? await customLoader(trimmed)
          : await loadDistrictOverridesFromDb(db, trimmed)
        : null;
    if (overrides && typeof overrides[flagKey] === "boolean") {
      return overrides[flagKey] === true;
    }
    return resolveEnterpriseFlags(env)[flagKey] === true;
  }
  const flags = await resolveFamilyTenantFlags(db, tenantId);
  return flags[flagKey] === true;
}

export async function isParentHomeschoolCurriculumEnabled(
  db: unknown,
  tenantId: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  if (readBooleanFromSource(env, "AIVO_KILL_CURRICULUM_PARENT_HOMESCHOOL", false)) return false;

  const trimmed = tenantId?.trim() || null;
  if (db && typeof db === "object" && trimmed && UUID_RE.test(trimmed)) {
    try {
      const rows = await (db as any)
        .select({ featureOverrides: districtSettings.featureOverrides })
        .from(districtSettings)
        .where(eq(districtSettings.tenantId, trimmed))
        .limit(1);
      const override = (rows?.[0]?.featureOverrides as Record<string, unknown> | null)?.parentHomeschoolCurriculum;
      if (typeof override === "boolean") return override;
    } catch {
      // A missing tenant override falls through to the process default.
    }
  }

  return readBooleanFromSource(env, "AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL", false);
}

/**
 * Returns true if any `district_settings.feature_overrides` row explicitly
 * enables `flagKey` (used by fleet cron passes when the global env default is off).
 */
export async function hasAnyTenantOverrideEnabled(
  db: unknown,
  flagKey: EnterpriseFlagKey,
): Promise<boolean> {
  if (customLoader) return true;
  if (!db || typeof db !== "object") return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await (db as any)
      .select({ featureOverrides: districtSettings.featureOverrides })
      .from(districtSettings);
    for (const row of rows ?? []) {
      const raw = row?.featureOverrides;
      if (raw && typeof raw === "object" && (raw as Record<string, unknown>)[flagKey] === true) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/** Invalidate cached tenant overrides (e.g. after test writes). */
export function invalidateFamilyTenantFlagCache(db?: unknown, tenantId?: string): void {
  if (db && typeof db === "object") {
    resolversByDb.get(db)?.resolver.invalidate(tenantId);
  }
  fallbackResolverState?.resolver.invalidate(tenantId);
}

/** Test-only: inject a custom override loader (or `null` to restore DB-backed loading). */
export function __setFamilyTenantFlagLoaderForTests(
  loader: ((tenantId: string) => Promise<TenantOverrides | null>) | null,
): void {
  customLoader = loader;
  fallbackResolverState = null;
}

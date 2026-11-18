/**
 * Durable tenant-scoped enterprise feature-flag helper for learning-svc.
 *
 * Precedence on every call:
 *   1. Kill switch (`killSwitchEnvVar(key)` / `isFocusGloballyKilled(env)`) — read
 *      live from `env` BEFORE any resolver cache so break-glass kills take
 *      effect immediately without waiting for TTL expiry.
 *   2. Per-district boolean override in `district_settings.feature_overrides`
 *      via `@aivo/feature-flags` `createTenantFlagResolver`.
 *   3. Environment default (`resolveEnterpriseFlags(env)`).
 *
 * When `db` or a valid UUID `tenantId` is absent, degrades cleanly to
 * `resolveEnterpriseFlags(env)` without touching the database.
 */
import { districtSettings } from "@aivo/db";
import { eq } from "drizzle-orm";
import {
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

type EnvSource = Record<string, string | undefined>;

const resolversByDb = new WeakMap<object, TenantFlagResolver>();

async function loadDistrictOverrides(db: any, tenantId: string): Promise<TenantOverrides> {
  if (!db || typeof db.select !== "function" || !UUID_RE.test(tenantId)) return {};
  const [settings] = await db
    .select({ featureOverrides: districtSettings.featureOverrides })
    .from(districtSettings)
    .where(eq(districtSettings.tenantId, tenantId))
    .limit(1);
  const raw = (settings?.featureOverrides ?? {}) as Record<string, unknown>;
  const out: TenantOverrides = {};
  for (const [key, value] of Object.entries(raw)) {
    if (isValidFlagKey(key) && typeof value === "boolean") {
      out[key] = value;
    }
  }
  return out;
}

function getResolver(db: any, env: EnvSource): TenantFlagResolver {
  const isDefaultEnv = env === process.env;
  const cacheTtlMs = process.env.NODE_ENV === "production" ? 15_000 : 0;
  if (isDefaultEnv && db && typeof db === "object") {
    const existing = resolversByDb.get(db as object);
    if (existing && cacheTtlMs > 0) return existing;
    const created = createTenantFlagResolver({
      cacheTtlMs,
      loadOverrides: (tenantId) => loadDistrictOverrides(db, tenantId),
    });
    if (cacheTtlMs > 0) resolversByDb.set(db as object, created);
    return created;
  }
  return createTenantFlagResolver({
    env,
    cacheTtlMs: 0,
    loadOverrides: (tenantId) => loadDistrictOverrides(db, tenantId),
  });
}

export function invalidateLearningTenantFlags(db: any, tenantId?: string): void {
  if (db && typeof db === "object") {
    resolversByDb.get(db as object)?.invalidate(tenantId);
  }
}

export async function resolveLearningTenantFlags(
  db: any,
  tenantId: string | null | undefined,
  env: EnvSource = process.env as EnvSource,
): Promise<EnterpriseFeatureFlags> {
  const cleanTenantId = typeof tenantId === "string" && UUID_RE.test(tenantId.trim()) ? tenantId.trim() : null;
  let flags: EnterpriseFeatureFlags;
  if (!db || !cleanTenantId) {
    flags = { ...resolveEnterpriseFlags(env) };
  } else {
    try {
      flags = { ...(await getResolver(db, env).resolveForTenant(cleanTenantId)) };
    } catch {
      flags = { ...resolveEnterpriseFlags(env) };
    }
  }
  // Always apply live kill switches on top of any cached snapshot.
  for (const key of Object.keys(flags) as EnterpriseFlagKey[]) {
    if (readBooleanFromSource(env, killSwitchEnvVar(key), false)) {
      flags[key] = false;
    }
  }
  if (isFocusGloballyKilled(env)) {
    for (const key of FOCUS_FLAG_KEYS) flags[key] = false;
  }
  return flags;
}

export async function isTenantFlagEnabled(
  db: any,
  tenantId: string | null | undefined,
  key: EnterpriseFlagKey,
  env: EnvSource = process.env as EnvSource,
): Promise<boolean> {
  if (readBooleanFromSource(env, killSwitchEnvVar(key), false)) return false;
  if (isFocusGloballyKilled(env) && (FOCUS_FLAG_KEYS as readonly string[]).includes(key)) return false;
  const cleanTenantId = typeof tenantId === "string" && UUID_RE.test(tenantId.trim()) ? tenantId.trim() : null;
  if (!db || !cleanTenantId) {
    return resolveEnterpriseFlags(env)[key] === true;
  }
  const flags = await resolveLearningTenantFlags(db, cleanTenantId, env);
  return flags[key] === true;
}

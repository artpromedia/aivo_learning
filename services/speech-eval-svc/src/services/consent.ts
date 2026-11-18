/**
 * B05 (frontend audit F05) & Workstream 4 Real Speech Capture Gate:
 *
 * Enforces:
 *   1. Tenant `stageRealSpeechCapture` enabled AND `!isKilled("stageRealSpeechCapture")`
 *      via `createTenantFlagResolver` backed by `district_settings.feature_overrides`.
 *   2. Active guardian `speech_capture` consent in `consents` matching BOTH
 *      `(tenantId, learnerId)` with `granted = true`, `revokedAt IS NULL`,
 *      `effectiveFrom <= now`, and `(effectiveUntil IS NULL OR effectiveUntil > now)`.
 *   3. Approved capture client build/version (`approvedCaptureBuild`).
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { consents, districtSettings, learners } from "@aivo/db";
import {
  createTenantFlagResolver,
  isValidFlagKey,
  killSwitchEnvVar,
  readBooleanFromSource,
  type EnterpriseFeatureFlags,
  type TenantOverrides,
} from "@aivo/feature-flags";

export const SPEECH_CAPTURE_CONSENT_TYPE = "speech_capture";

export const DEFAULT_APPROVED_CAPTURE_BUILDS = [
  "web-stage@1",
  "web-homework@1",
  "mobile-stage@1",
  "internal-service@1",
] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type OverrideLoader = (tenantId: string) => Promise<TenantOverrides | null | undefined>;
let testOverrideLoader: OverrideLoader | null = null;
let activeDbForResolver: any = null;

async function loadDistrictFeatureOverrides(tenantId: string): Promise<TenantOverrides | null> {
  if (testOverrideLoader) {
    return (await testOverrideLoader(tenantId)) ?? null;
  }
  if (!activeDbForResolver || !UUID_RE.test(tenantId)) return null;
  const [row] = await activeDbForResolver
    .select({ featureOverrides: districtSettings.featureOverrides })
    .from(districtSettings)
    .where(eq(districtSettings.tenantId, tenantId))
    .limit(1);
  const raw = row?.featureOverrides;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const overrides: TenantOverrides = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isValidFlagKey(key) && typeof value === "boolean") {
      overrides[key] = value;
    }
  }
  return overrides;
}

const speechEvalFlagResolver = createTenantFlagResolver({
  loadOverrides: loadDistrictFeatureOverrides,
  cacheTtlMs: 5_000,
});

export function __setSpeechEvalTenantFlagLoaderForTests(loader: OverrideLoader | null): void {
  testOverrideLoader = loader;
  speechEvalFlagResolver.invalidate();
}

export function __resetSpeechEvalTenantFlagCacheForTests(): void {
  speechEvalFlagResolver.invalidate();
}

export function isStageRealSpeechCaptureKilled(
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): boolean {
  return readBooleanFromSource(env, killSwitchEnvVar("stageRealSpeechCapture"), false);
}

export async function resolveSpeechEvalTenantFlags(
  db: any,
  tenantId: string | null | undefined,
): Promise<EnterpriseFeatureFlags> {
  activeDbForResolver = db;
  // In test / dynamic env switches, bypass stale cache when kill/feature env changed.
  if (process.env.NODE_ENV !== "production") {
    speechEvalFlagResolver.invalidate(tenantId ?? undefined);
  }
  return speechEvalFlagResolver.resolveForTenant(tenantId);
}

export async function isTenantRealSpeechCaptureEnabled(
  db: any,
  tenantId: string | null | undefined,
): Promise<boolean> {
  if (isStageRealSpeechCaptureKilled()) return false;
  if (!tenantId) return false;
  const flags = await resolveSpeechEvalTenantFlags(db, tenantId);
  return flags.stageRealSpeechCapture && !isStageRealSpeechCaptureKilled();
}

export function approvedCaptureBuilds(
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): string[] {
  const raw = (env.SPEECH_CAPTURE_APPROVED_BUILDS ?? "").trim();
  if (!raw) return [...DEFAULT_APPROVED_CAPTURE_BUILDS];
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function isApprovedCaptureBuild(
  captureBuild: unknown,
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): boolean {
  if (typeof captureBuild !== "string") return false;
  const trimmed = captureBuild.trim();
  if (!trimmed || trimmed.length > 128) return false;
  return approvedCaptureBuilds(env).includes(trimmed);
}

export async function hasSpeechCaptureConsent(
  db: any,
  learnerId: string,
  now: Date = new Date(),
  expectedTenantId?: string | null,
): Promise<boolean> {
  if (!db || !learnerId || !UUID_RE.test(learnerId)) return false;
  const [learner] = await db
    .select({ id: learners.id, userId: learners.userId, tenantId: learners.tenantId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner || !learner.tenantId) return false;
  if (expectedTenantId && learner.tenantId !== expectedTenantId) return false;

  const subjectIds = [learner.id, learner.userId].filter(Boolean) as string[];
  const rows = await db
    .select()
    .from(consents)
    .where(
      and(
        eq(consents.tenantId, learner.tenantId),
        inArray(consents.subjectId, subjectIds),
        eq(consents.consentType, SPEECH_CAPTURE_CONSENT_TYPE),
      ),
    )
    .orderBy(desc(consents.createdAt))
    .limit(1);
  const latest = rows[0];
  if (!latest || !latest.granted || latest.revokedAt) return false;
  if (latest.effectiveFrom && new Date(latest.effectiveFrom) > now) return false;
  if (latest.effectiveUntil && new Date(latest.effectiveUntil) <= now) return false;
  return true;
}

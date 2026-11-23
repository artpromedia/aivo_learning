/**
 * Which store owns a tenant's school IEP, read from the same durable
 * override identity-svc owns (`district_settings.feature_overrides`
 * `iepCanonicalCutover`, served to other services over
 * `GET /api/internal/iep/cutover` and read directly by assessment-svc's
 * `lib/iep-cutover.ts`).
 *
 * Unlike the legacy-WRITE gate (which fails open to OFF on a loader error),
 * this answer decides which goal may govern a lesson, so an unreadable
 * override is reported as `null` and the caller refuses retryably instead of
 * guessing a plane.
 */
import { eq } from "drizzle-orm";
import { districtSettings } from "@aivo/db";

export async function readTenantIepPlane(db: any, tenantId: string): Promise<"canonical" | "legacy" | null> {
  try {
    const [row] = await db
      .select({ featureOverrides: districtSettings.featureOverrides })
      .from(districtSettings)
      .where(eq(districtSettings.tenantId, tenantId))
      .limit(1);
    const overrides = (row?.featureOverrides ?? {}) as Record<string, unknown>;
    return overrides.iepCanonicalCutover === true ? "canonical" : "legacy";
  } catch {
    return null;
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAudit } from "@/server/core/audit";
import { authorizeDistrictOversight, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { serviceBaseUrl } from "@/lib/services/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reportSchema = z.object({
  tenantId: z.string().min(1),
  dau: z.number().nonnegative(),
  wau: z.number().nonnegative(),
  mau: z.number().nonnegative(),
  xpDau: z.number().nonnegative(),
  xpWau: z.number().nonnegative(),
  xpMau: z.number().nonnegative(),
  enrolledLearners: z.number().int().nonnegative().nullable(),
  cohortReturn30dPct: z.number().min(0).max(100).nullable(),
  learningMinutes: z.number().nonnegative(),
  learningMinutesBasis: z.string().min(1),
  attendanceProxyPct: z.number().min(0).max(100),
}).strict();

export async function GET() {
  return guard(async () => {
    const auth = await authorizeDistrictOversight("progress:read");
    if (auth instanceof NextResponse) return auth;
    const tenantId = auth.actor.tenantId;
    const base = serviceBaseUrl("engagement");
    const token = process.env.INTERNAL_SERVICE_TOKEN;
    if (!base || !token) {
      return fail("engagement_report_unconfigured", "Engagement reporting is not configured", 503);
    }

    let upstream: Response;
    try {
      upstream = await fetch(`${base}/api/internal/reports/engagement?tenantId=${encodeURIComponent(tenantId)}`, {
        headers: { accept: "application/json", authorization: `Bearer ${token}` },
        cache: "no-store",
      });
    } catch {
      return fail("engagement_report_unavailable", "Engagement reporting is unavailable", 503);
    }
    if (!upstream.ok) {
      return fail("engagement_report_unavailable", "Engagement reporting is unavailable", 503);
    }
    const parsed = reportSchema.safeParse(await upstream.json().catch(() => null));
    if (!parsed.success || parsed.data.tenantId !== tenantId) {
      return fail("engagement_report_unavailable", "Engagement reporting returned invalid data", 503);
    }

    const db = await getDb();
    await appendAudit(db, {
      tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "view_district_analytics",
      resource: "analytics/engagement",
    });
    return ok(parsed.data);
  });
}

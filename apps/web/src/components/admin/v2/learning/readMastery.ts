import "server-only";
import { getSession } from "@/lib/auth/session";
import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { readService } from "@/lib/admin-dashboard/sources/server";
import { projectMastery, type MasteryResult } from "./mastery";

/**
 * The caller gates the workspace and organization type. Re-check the role
 * against the authenticated session. School requests must carry a single
 * verified campus to the owner service, which rechecks durable assignments.
 */
export async function readMastery(
  role: string,
  school?: string,
): Promise<MasteryResult> {
  const denied = { state: "permission_limited" } as const;
  if (role !== "district_admin" && role !== "school_admin") return denied;
  try {
    const campus =
      role === "school_admin" ? await resolveSchoolPageScope({ school }) : null;
    const session =
      role === "school_admin" ? campus?.session : await getSession();
    if (
      !session?.tenantId ||
      session.role !== role ||
      (role === "school_admin" && (!campus?.schoolId || campus.denial))
    )
      return denied;
    const schoolId = campus?.schoolId ?? null;
    const params = new URLSearchParams({ days: "30" });
    if (schoolId) params.set("schoolId", schoolId);
    const [daily, directory] = await Promise.all([
      readService<unknown>(
        "admin",
        `/api/admin-svc/district/current/adaptive-daily?${params}`,
        session,
      ),
      role === "district_admin"
        ? readService<unknown>("identity", "/api/district/schools", session)
        : null,
    ]);
    if (daily.kind === "failed") return { state: daily.state };
    return projectMastery(
      { tenantId: session.tenantId, schoolId },
      daily.body,
      directory?.kind === "ok" ? directory.body : undefined,
    );
  } catch {
    return { state: "unavailable" };
  }
}

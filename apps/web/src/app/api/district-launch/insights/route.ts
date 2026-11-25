import { getSession } from "@/lib/auth/session";
import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { readService } from "@/lib/admin-dashboard/sources/server";
import { readProtectedInsights } from "@/components/district-launch/InsightsBridge";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return readProtectedInsights(request, {
    getSession,
    resolveCampus: school => resolveSchoolPageScope({ school }),
    read: (path, session, signal) => readService<unknown>("reports", path, session, { signal }),
    // B16 audience-scoped board export bridge is served via /api/district-launch/board-exports.
    boardTransportReady: () => true,
  });
}

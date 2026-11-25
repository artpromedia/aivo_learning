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
    // B16 integration stub. Existing role exports support private class or learner datasets;
    // district board-file delivery requires a separate, reviewed audience-scoped capability.
    boardTransportReady: () => false,
  });
}

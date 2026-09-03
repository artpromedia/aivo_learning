import { NextResponse, type NextRequest } from "next/server";
import { selectSchoolForScope } from "@aivo/admin-contracts";
import { getSession } from "@/lib/auth/session";

/** Legacy section → canonical workspace tab. `interventions` has no canonical queue yet; it lands on the overview with the escalations anchor. */
const TAB_FOR_SECTION: Record<string, string> = {
  overview: "overview",
  reviews: "deadlines",
  caseload: "caseload",
  interventions: "overview",
};

/**
 * 308 from any retired `/admin/school/sped/*` URL to the ONE canonical
 * school SPED workspace, preserving the campus (`?school=` when present and
 * durable, else the session's primary / sole assignment), every other query
 * parameter, and the hash. Unauthenticated → `/signin`; no resolvable campus
 * → `/admin` (the role-switched console home) rather than a guessed school.
 */
export async function legacySchoolSpedRedirect(req: NextRequest, section: string): Promise<NextResponse> {
  const session = await getSession();
  const origin = req.nextUrl.origin;
  if (!session) return NextResponse.redirect(new URL("/signin", origin), 308);
  const params = new URLSearchParams(req.nextUrl.searchParams);
  const requested = params.get("school");
  params.delete("school");
  const selection = session.tenantId
    ? selectSchoolForScope({
        requestedSchoolId: requested,
        primarySchoolId: session.schoolId ?? null,
        availableSchoolIds: session.availableSchoolIds ?? null,
        tenantId: session.tenantId,
        allowLegacyTenantAlias: true,
      })
    : null;
  if (!selection?.ok) return NextResponse.redirect(new URL("/admin", origin), 308);
  params.set("tab", TAB_FOR_SECTION[section] ?? "overview");
  const target = new URL(`/admin/school/${encodeURIComponent(selection.schoolId)}/sped?${params.toString()}${req.nextUrl.hash ?? ""}`, origin);
  return NextResponse.redirect(target, 308);
}

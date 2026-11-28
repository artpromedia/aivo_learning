import { NextResponse, type NextRequest } from "next/server";
import { permanentRedirect } from "next/navigation";
import { selectSchoolForScope } from "@aivo/admin-contracts";
import { getSession } from "@/lib/auth/session";

/** Legacy section → canonical workspace tab. `interventions` has no canonical queue yet; it lands on the overview with the escalations anchor. */
const TAB_FOR_SECTION: Record<string, string> = {
  overview: "overview",
  reviews: "deadlines",
  caseload: "caseload",
  interventions: "overview",
};

export type LegacySpedSection = keyof typeof TAB_FOR_SECTION;

interface SessionLike {
  tenantId?: string | null;
  schoolId?: string | null;
  availableSchoolIds?: readonly string[] | null;
}

/**
 * The ONE place the retired `/admin/school/sped/*` URLs resolve to: the
 * canonical school SPED workspace `/admin/school/[schoolId]/sped` (design
 * handoff 2026-09, S15; red-team P1-11), carrying the campus (`?school=`
 * when it is one of the session's DURABLE assignments, else the session's
 * primary / sole assignment), every other query parameter, and the section
 * as `?tab=`. Unauthenticated → `/signin`; no resolvable campus → `/admin`
 * (the role-switched console home) rather than a guessed school. Pure:
 * no fetches, no product data.
 */
export function resolveLegacySchoolSpedTarget(
  session: SessionLike | null,
  section: string,
  searchParams: URLSearchParams | Record<string, string | string[] | undefined>,
): string {
  if (!session) return "/signin";
  const params = searchParams instanceof URLSearchParams ? new URLSearchParams(searchParams) : new URLSearchParams();
  if (!(searchParams instanceof URLSearchParams)) {
    for (const [k, v] of Object.entries(searchParams)) {
      if (Array.isArray(v)) for (const x of v) params.append(k, x);
      else if (typeof v === "string") params.set(k, v);
    }
  }
  const requested = params.get("school");
  params.delete("school");
  const selection = session.tenantId
    ? selectSchoolForScope({
        requestedSchoolId: requested,
        primarySchoolId: session.schoolId ?? null,
        availableSchoolIds: session.availableSchoolIds ? [...session.availableSchoolIds] : null,
        tenantId: session.tenantId,
        allowLegacyTenantAlias: true,
      })
    : null;
  if (!selection?.ok) return "/admin";
  if (section === "interventions") params.set("section", "interventions");
  params.set("tab", TAB_FOR_SECTION[section] ?? "overview");
  return `/admin/school/${encodeURIComponent(selection.schoolId)}/sped?${params.toString()}`;
}

/**
 * Route-handler form: a 308 to the resolved target, preserving the request
 * hash as well (a browser keeps the fragment across a redirect whose
 * Location has none; this makes it explicit for non-browser clients).
 */
export async function legacySchoolSpedRedirect(req: NextRequest, section: string): Promise<NextResponse> {
  const session = await getSession();
  const target = resolveLegacySchoolSpedTarget(session, section, req.nextUrl.searchParams);
  const url = new URL(target, req.nextUrl.origin);
  if (target.startsWith("/admin/school/")) url.hash = req.nextUrl.hash ?? "";
  return NextResponse.redirect(url, 308);
}

/**
 * Page form (the retired URLs are `page.tsx` files so the admin nav
 * registry, the destination audits and the shell keep a real route behind
 * every href): resolves the session, then issues Next's permanent redirect
 * (HTTP 308). Never renders product data.
 */
export async function legacySchoolSpedPageRedirect(section: string, searchParams: Record<string, string | string[] | undefined>): Promise<never> {
  const session = await getSession();
  permanentRedirect(resolveLegacySchoolSpedTarget(session, section, searchParams));
}

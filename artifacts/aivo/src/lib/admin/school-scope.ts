/**
 * ONE campus resolution for every school-console page (school-scope
 * canonicalization, docs/school-scope-canonicalization.md).
 *
 * Every page under /admin/school/** used to pass `session?.tenantId` as the
 * school id ("the school IS a tenant"), and only staff/page.tsx honoured
 * `?school=`. This helper replaces both patterns with the canonical
 * resolution shared with the dashboard (`selectSchoolForScope` from
 * @aivo/admin-contracts):
 *
 *   - the campus comes from the session's VERIFIED school claims
 *     (`schoolId` primary + `availableSchoolIds` durable-assignment set);
 *   - `?school=` is a preference that must be a member of that set — an
 *     unlisted id FAILS CLOSED (denial returned, `schoolId: null`), it is
 *     never silently swapped for another campus;
 *   - sessions that predate school claims (legacy single-school tenants)
 *     fall back to the tenant id as an EXPLICIT alias the services resolve
 *     through the `school_tenant_aliases` mapping.
 *
 * The services re-verify everything against the durable assignments — this
 * resolution decides what the page ASKS FOR, never what is granted.
 */
import { getSession, type SessionData } from "@/lib/auth/session";
import { selectSchoolForScope, type ScopeDenial, type SchoolIdSource } from "@aivo/admin-contracts";

export interface SchoolPageScope {
  session: SessionData | null;
  /** The verified organization (tenants.id); null when unauthenticated. */
  tenantId: string | null;
  /** The resolved campus for this request; null when resolution failed closed. */
  schoolId: string | null;
  /** Durable in-tenant assignment set from the session claims. */
  availableSchoolIds: readonly string[];
  /** How the campus was chosen; null when denied. */
  schoolIdSource: SchoolIdSource | null;
  /** The typed refusal when a requested campus failed validation. */
  denial: ScopeDenial | null;
}

type SearchParamsInput =
  | Promise<Record<string, string | string[] | undefined>>
  | Record<string, string | string[] | undefined>
  | undefined;

function firstValue(v: string | string[] | undefined): string | null {
  if (Array.isArray(v)) return v[0] ?? null;
  return v ?? null;
}

/**
 * Resolve the campus a school-console page serves. Accepts the page's
 * `searchParams` (Next 15 promise or plain object) so `?school=` applies
 * consistently across every school route.
 */
export async function resolveSchoolPageScope(
  searchParams?: SearchParamsInput,
): Promise<SchoolPageScope> {
  const session = await getSession();
  const tenantId = session?.tenantId ?? null;
  if (!session || !tenantId) {
    return {
      session,
      tenantId,
      schoolId: null,
      availableSchoolIds: [],
      schoolIdSource: null,
      denial: null,
    };
  }
  const params = searchParams ? await searchParams : undefined;
  const requested = firstValue(params?.school);

  const selection = selectSchoolForScope({
    requestedSchoolId: requested,
    primarySchoolId: session.schoolId ?? null,
    availableSchoolIds: session.availableSchoolIds ?? null,
    tenantId,
    allowLegacyTenantAlias: true,
  });
  if (!selection.ok) {
    return {
      session,
      tenantId,
      schoolId: null,
      availableSchoolIds: session.availableSchoolIds ?? [],
      schoolIdSource: null,
      denial: selection,
    };
  }
  return {
    session,
    tenantId,
    schoolId: selection.schoolId,
    availableSchoolIds: session.availableSchoolIds ?? [],
    schoolIdSource: selection.source,
    denial: null,
  };
}

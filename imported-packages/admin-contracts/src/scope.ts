/**
 * Canonical tenant / school scope contract (WS-SCOPE-1, school-scope
 * canonicalization). See docs/school-scope-canonicalization.md.
 *
 * SOURCE-OF-TRUTH INVARIANTS — every admin surface and service implements
 * THESE, never a local variant:
 *
 *   - `tenantId` identifies the CUSTOMER ORGANIZATION (`tenants.id`).
 *   - `schoolId` identifies a SCHOOL RECORD (`schools.id`).
 *   - A school belongs to a tenant through `schools.tenant_id`.
 *   - `availableSchoolIds` comes from durable `school_admin_assignments`
 *     rows (identity-svc token mint) — NEVER from client input.
 *   - `selectedSchoolId` must be a member of `availableSchoolIds`.
 *   - A district admin may address a school only when that school belongs
 *     to the district tenant.
 *   - tenantId and schoolId are NEVER assumed equal. Legacy single-school
 *     deployments (tenants.type = B2B_SCHOOL, where the tenant id was
 *     historically used AS the school id) are bridged by the explicit
 *     `school_tenant_aliases` mapping — an id that resolves through the
 *     mapping is a documented alias, not an equality assumption.
 *
 * This module is PURE (types + selection semantics) so both browsers and
 * services consume one meaning. The DB-backed resolver that enforces the
 * durable-assignment and school-in-tenant invariants server-side lives in
 * `@aivo/db` (`resolveSchoolAccessContext`); it fails closed and answers
 * with the structured codes below.
 */

// ---------------------------------------------------------------------------
// Structured authorization errors
// ---------------------------------------------------------------------------

/**
 * The complete denial vocabulary for school-scope resolution. Routes answer
 * with `{ error: <code> }` so clients can render a precise state instead of
 * parsing prose; telemetry counts denials by code without learner data.
 */
export const SCOPE_ERROR_CODES = [
  /** A school-scoped role acted without any resolvable campus. */
  "school_not_selected",
  /** The actor holds no ACTIVE durable assignment to the requested school. */
  "school_not_assigned",
  /** The school exists but belongs to a different tenant than the actor's. */
  "school_not_in_tenant",
  /** The actor's assignment to this school was revoked (soft-deleted). */
  "assignment_revoked",
  /** Malformed scope: unknown role, missing tenant claim, unresolvable id. */
  "invalid_scope",
] as const;

export type ScopeErrorCode = (typeof SCOPE_ERROR_CODES)[number];

export function isScopeErrorCode(value: string | null | undefined): value is ScopeErrorCode {
  return typeof value === "string" && (SCOPE_ERROR_CODES as readonly string[]).includes(value);
}

/** A failed scope resolution. Fail-closed: no partial scope ever escapes. */
export interface ScopeDenial {
  ok: false;
  code: ScopeErrorCode;
  /** HTTP status an API layer should answer with. */
  status: 400 | 401 | 403;
  /** Customer-safe explanation — never learner data, never internal ids. */
  message: string;
}

export function scopeDenial(code: ScopeErrorCode, message: string, status?: 400 | 401 | 403): ScopeDenial {
  const defaultStatus: Record<ScopeErrorCode, 400 | 401 | 403> = {
    school_not_selected: 400,
    school_not_assigned: 403,
    school_not_in_tenant: 403,
    assignment_revoked: 403,
    invalid_scope: 403,
  };
  return { ok: false, code, status: status ?? defaultStatus[code], message };
}

// ---------------------------------------------------------------------------
// The normalized actor scope
// ---------------------------------------------------------------------------

/** How the resolved campus id was chosen — attribution for telemetry/tests. */
export type SchoolIdSource =
  /** The client's selected campus, validated against availableSchoolIds. */
  | "selected"
  /** The token's primary `schoolId` claim (users.school_id). */
  | "primary"
  /** The single entry of a one-school assignment set. */
  | "sole_assignment"
  /**
   * Legacy single-school deployment: the session carries no school claims,
   * so the tenant id is forwarded AS AN ALIAS for the tenant's sole campus.
   * The server maps it through `school_tenant_aliases` / the B2B_SCHOOL
   * tenant record — the id is a mapping key here, never proof of equality.
   */
  | "legacy_tenant_alias";

/**
 * The normalized, verified scope an admin actor operates in. Produced by
 * ONE resolver per surface (apps/web `resolveCustomerAdmin`, services
 * `resolveSchoolAccessContext`) from authenticated claims + durable
 * assignments — never assembled ad hoc from request input.
 */
export interface AdminActorScope {
  /** Customer organization (tenants.id). */
  tenantId: string;
  /**
   * Selected campus (schools.id — or a legacy tenant alias when
   * `schoolIdSource === "legacy_tenant_alias"`). Null for organization-wide
   * scope (district admin with no campus selected).
   */
  schoolId: string | null;
  /** Durable in-tenant assignment set for school-scoped roles. */
  availableSchoolIds: readonly string[];
  schoolIdSource: SchoolIdSource | null;
  /** Platform operator attribution when this scope is impersonated. */
  impersonatorId: string | null;
}

// ---------------------------------------------------------------------------
// Pure campus-selection semantics (shared by web + services)
// ---------------------------------------------------------------------------

export interface SelectSchoolInput {
  /** Client-requested campus (`?school=` / body). A PREFERENCE, never authority. */
  requestedSchoolId?: string | null;
  /** The token's primary school claim. */
  primarySchoolId?: string | null;
  /** Durable assignment set from the verified token / assignments table. */
  availableSchoolIds?: readonly string[] | null;
  /**
   * The actor's tenant id, used ONLY for the legacy single-school alias
   * when the session carries no school claims at all.
   */
  tenantId: string;
  /**
   * Permit the legacy tenant-alias fallback (single-school deployments
   * whose sessions predate school claims). Callers that require canonical
   * ids (e.g. new multi-campus surfaces) pass false and fail closed.
   */
  allowLegacyTenantAlias?: boolean;
}

export type SelectSchoolResult =
  | { ok: true; schoolId: string; source: SchoolIdSource }
  | ScopeDenial;

/**
 * Deterministic campus selection, fail-closed:
 *
 *  1. An explicit request must be a member of the durable assignment set —
 *     an unlisted id is `school_not_assigned`, NEVER silently replaced.
 *  2. No request → the primary claim, when it is a member of the set.
 *  3. No primary → a sole assignment selects itself.
 *  4. Nothing durable at all → the legacy tenant alias when permitted,
 *     otherwise `school_not_selected`.
 *
 * A primary claim that is NOT in the durable set is stale (assignment
 * revoked after mint) and is refused rather than honoured.
 */
export function selectSchoolForScope(input: SelectSchoolInput): SelectSchoolResult {
  const available = (input.availableSchoolIds ?? []).filter(Boolean);
  const requested = input.requestedSchoolId?.trim() || null;
  const primary = input.primarySchoolId?.trim() || null;

  if (requested) {
    if (available.includes(requested)) {
      return { ok: true, schoolId: requested, source: "selected" };
    }
    // Legacy sessions carry no assignment set; a request equal to the only
    // id the session can name (its primary) is honoured, anything else is a
    // cross-scope attempt and fails closed.
    if (available.length === 0 && primary && requested === primary) {
      return { ok: true, schoolId: requested, source: "primary" };
    }
    if (
      available.length === 0 &&
      !primary &&
      input.allowLegacyTenantAlias &&
      requested === input.tenantId
    ) {
      return { ok: true, schoolId: requested, source: "legacy_tenant_alias" };
    }
    return scopeDenial(
      "school_not_assigned",
      "The selected school is not in your assignment set.",
    );
  }

  if (primary && (available.length === 0 || available.includes(primary))) {
    return { ok: true, schoolId: primary, source: "primary" };
  }
  if (primary && available.length > 0 && !available.includes(primary)) {
    return scopeDenial(
      "assignment_revoked",
      "Your primary school assignment is no longer active.",
    );
  }
  if (available.length === 1) {
    return { ok: true, schoolId: available[0], source: "sole_assignment" };
  }
  if (available.length > 1) {
    // Multi-campus with no defaulting signal: the caller must select.
    return scopeDenial(
      "school_not_selected",
      "Select a campus to continue.",
      400,
    );
  }
  if (input.allowLegacyTenantAlias && input.tenantId) {
    return { ok: true, schoolId: input.tenantId, source: "legacy_tenant_alias" };
  }
  return scopeDenial("school_not_selected", "No school is selected for this session.", 400);
}

/**
 * School-scoped role assignments (ADMIN-SCOPE-001 / sections 5 + 7 of
 * docs/admin-review) — now a re-export.
 *
 * The implementation moved to `@aivo/db` (`src/school-scope.ts`) as part of
 * school-scope canonicalization so identity-svc and admin-svc authorize
 * against ONE resolver instead of parallel copies
 * (docs/school-scope-canonicalization.md). The durable
 * `school_admin_assignments` table remains the authoritative source for the
 * FULL set of schools a school-scoped admin may act on; the legacy
 * `users.school_id` pin remains the wire-compat "primary". Both sources are
 * merged and de-duplicated, always tenant-filtered.
 */
export {
  loadSchoolAssignments,
  hasSchoolAssignment,
  hasRevokedSchoolAssignment,
  assignSchoolAdmin,
  removeSchoolAdminAssignment,
  type SchoolAssignment,
} from "@aivo/db";

/**
 * Clever Secure Sync (v3.0) + SCIM connector mapping (PROMPT 3). Ports the legacy
 * connectors/clever mapping: normalize a Clever `users` object and a SCIM 2.0 user into AIVO
 * roster/person records. Pure + unit-tested.
 */
import type { RosterRecord } from "./oneroster";

/** Map a Clever v3.0 user object → RosterRecord. */
export function mapCleverUser(u: Record<string, unknown>): RosterRecord {
  const name = (u.name ?? {}) as { first?: string; last?: string };
  const roles = (u.roles ?? {}) as Record<string, unknown>;
  const role: RosterRecord["role"] = roles.student ? "student" : roles.teacher ? "teacher" : roles.staff ? "administrator" : roles.contact ? "guardian" : "student";
  const grade = (roles.student as { grade?: string } | undefined)?.grade ?? (u.grade as string | undefined) ?? "";
  return {
    externalId: String(u.id ?? ""),
    firstName: String(name.first ?? ""),
    lastName: String(name.last ?? ""),
    role,
    grade: String(grade),
    email: String(u.email ?? ""),
    orgIds: Array.isArray(u.schools) ? u.schools.map(String) : (u.school ? [String(u.school)] : []),
    status: u.deleted ? "tobedeleted" : "active",
  };
}

/** Map a SCIM 2.0 User → RosterRecord (Azure AD / Okta provisioning, ClassLink). */
export function mapScimUser(u: Record<string, unknown>): RosterRecord {
  const name = (u.name ?? {}) as { givenName?: string; familyName?: string };
  const emails = Array.isArray(u.emails) ? (u.emails as { value?: string; primary?: boolean }[]) : [];
  const primaryEmail = emails.find((e) => e.primary)?.value ?? emails[0]?.value ?? String(u.userName ?? "");
  const scimRole = (Array.isArray(u.roles) && (u.roles[0] as { value?: string })?.value) || "student";
  return {
    externalId: String(u.externalId ?? u.id ?? ""),
    firstName: String(name.givenName ?? ""),
    lastName: String(name.familyName ?? ""),
    role: scimRole === "teacher" ? "teacher" : scimRole === "administrator" ? "administrator" : "student",
    grade: "",
    email: primaryEmail,
    orgIds: [],
    status: u.active === false ? "tobedeleted" : "active",
  };
}

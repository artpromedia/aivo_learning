/**
 * OneRoster 1.2 rostering — normalization logic ported from the legacy integration-svc connectors
 * (oneroster/rest + clever role mapping). Pure mapping: a provider roster payload → internal
 * records, with role mapping and section→class+enrollments unpacking. Spec-shaped (REST + CSV
 * bindings share this normalizer); not a certified conformance suite.
 */
export type InternalRole = "DISTRICT_ADMIN" | "SCHOOL_ADMIN" | "TEACHER" | "LEARNER" | "CAREGIVER";

/** OneRoster `role` / Clever role → AIVO role. */
export function mapRole(role: string): InternalRole {
  switch (role.toLowerCase()) {
    case "administrator": case "district_admin": return "DISTRICT_ADMIN";
    case "aide": case "proctor": case "school_admin": case "principal": return "SCHOOL_ADMIN";
    case "teacher": case "instructor": return "TEACHER";
    case "student": return "LEARNER";
    case "guardian": case "parent": case "relative": case "contact": return "CAREGIVER";
    default: return "LEARNER";
  }
}

export interface OneRosterUser { sourcedId: string; role: string; givenName: string; familyName: string; email?: string; orgSourcedIds?: string[]; }
export interface OneRosterOrg { sourcedId: string; name: string; type: string; }
export interface OneRosterClass { sourcedId: string; title: string; courseSourcedId?: string; orgSourcedId?: string; }
export interface OneRosterEnrollment { sourcedId: string; userSourcedId: string; classSourcedId: string; role: string; }

export interface NormalizedRoster {
  orgs: { externalId: string; name: string; type: string }[];
  people: { externalId: string; role: InternalRole; firstName: string; lastName: string; email: string; orgIds: string[] }[];
  classes: { externalId: string; title: string; orgId: string }[];
  enrollments: { externalId: string; personExternalId: string; classExternalId: string; role: InternalRole }[];
  counts: { orgs: number; people: number; classes: number; enrollments: number };
}

export function normalizeOneRoster(input: {
  orgs?: OneRosterOrg[]; users?: OneRosterUser[]; classes?: OneRosterClass[]; enrollments?: OneRosterEnrollment[];
}): NormalizedRoster {
  const orgs = (input.orgs ?? []).map((o) => ({ externalId: o.sourcedId, name: o.name, type: o.type }));
  const people = (input.users ?? []).map((u) => ({
    externalId: u.sourcedId, role: mapRole(u.role), firstName: u.givenName, lastName: u.familyName,
    email: u.email ?? "", orgIds: u.orgSourcedIds ?? [],
  }));
  const classes = (input.classes ?? []).map((c) => ({ externalId: c.sourcedId, title: c.title, orgId: c.orgSourcedId ?? "" }));
  const enrollments = (input.enrollments ?? []).map((e) => ({
    externalId: e.sourcedId, personExternalId: e.userSourcedId, classExternalId: e.classSourcedId, role: mapRole(e.role),
  }));
  return { orgs, people, classes, enrollments, counts: { orgs: orgs.length, people: people.length, classes: classes.length, enrollments: enrollments.length } };
}

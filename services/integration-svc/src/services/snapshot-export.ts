/**
 * Canonical RosterSnapshot → NormalizedRosterExport converter.
 *
 * The Google Classroom and Clever connectors already have battle-tested
 * extractors that return the canonical `RosterSnapshot`
 * (src/types/canonical.ts); the durable SIS importer
 * (`enqueueSisImportJob`) instead consumes the flatter
 * `NormalizedRosterExport` shape. This module is the inverse of the
 * importer's internal `toCanonical` mapping: it projects a snapshot down to
 * schools / teachers / students / classes / enrollments so BOTH snapshot
 * providers feed the same canonical import path the /api/sis/import-export
 * route uses, without rewriting their extractors.
 *
 * Lossy by design: the SIS import shape has no slot for terms, courses,
 * demographics, or non-teacher/non-student roles (admins, aides,
 * guardians), so those are dropped here — they still reach the
 * mapping-review staging table via the sync handlers' existing writes.
 */
import type { RosterSnapshot } from "../types/canonical.js";
import type {
  NormalizedRosterExport,
  SisEnrollment,
  SisStudent,
  SisTeacher,
} from "./sis-provider-interface.js";

/** Project a canonical roster snapshot onto the SIS import-export shape. */
export function snapshotToNormalizedExport(snap: RosterSnapshot): NormalizedRosterExport {
  const schools = snap.orgs
    .filter((o) => o.type === "school")
    .map((o) => ({ externalId: o.sourcedId, name: o.name }));

  const teachers: SisTeacher[] = [];
  const students: SisStudent[] = [];
  for (const user of snap.users) {
    if (user.primaryRole === "teacher") {
      teachers.push({
        externalId: user.sourcedId,
        givenName: user.givenName,
        familyName: user.familyName,
        email: user.email || undefined,
        schoolExternalIds: user.orgSourcedIds ?? [],
      });
    } else if (user.primaryRole === "student") {
      students.push({
        externalId: user.sourcedId,
        givenName: user.givenName,
        familyName: user.familyName,
        schoolExternalId: user.orgSourcedIds?.[0] ?? "",
        grade: user.grades?.[0],
      });
    }
    // Other primary roles have no slot in the SIS import shape — skip.
  }

  // Teacher assignment lives on enrollments in the snapshot; regroup per class.
  const teacherIdsByClass = new Map<string, string[]>();
  const enrollments: SisEnrollment[] = [];
  for (const e of snap.enrollments) {
    if (e.role === "teacher") {
      const list = teacherIdsByClass.get(e.classSourcedId) ?? [];
      if (!list.includes(e.userSourcedId)) list.push(e.userSourcedId);
      teacherIdsByClass.set(e.classSourcedId, list);
    } else if (e.role === "student") {
      enrollments.push({
        classExternalId: e.classSourcedId,
        studentExternalId: e.userSourcedId,
      });
    }
  }

  const classes = snap.classes.map((c) => ({
    externalId: c.sourcedId,
    name: c.title,
    schoolExternalId: c.schoolSourcedId,
    teacherExternalIds: teacherIdsByClass.get(c.sourcedId) ?? [],
  }));

  return { schools, teachers, students, classes, enrollments };
}

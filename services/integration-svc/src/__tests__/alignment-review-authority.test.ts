/**
 * R04 (2026-09-17 recheck): reviewAlignment checked role + tenant but never
 * the reviewer's CLASS relationship — a teacher supplying another class's
 * alignment ID within the same district reached the mutation path. Edited
 * curriculum references were also written unvalidated.
 *
 * These cases pin the service-level fix: a class-scoped reviewer may only
 * touch alignments whose course maps to a class they teach (out of scope
 * reads as not-found), and an edit must reference a real version in the
 * tenant, a unit of THAT version, and objectives of THAT unit.
 */
import { describe, it, expect } from "vitest";
import {
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  externalClassworkItems,
  externalContentAlignments,
  externalCourseMappings,
} from "@aivo/db";
import { AlignmentEditValidationError, reviewAlignment } from "../instructional/alignment.js";
import { createPredicateDb } from "./helpers/predicate-db.js";

const TENANT = "tenant-1";
const MY_CLASS = "class-mine";
const OTHER_CLASS = "class-theirs";

const ALIGNMENT_COLUMNS = {
  id: "id",
  tenantId: "tenant_id",
  classworkItemId: "classwork_item_id",
  reviewStatus: "review_status",
  curriculumVersionId: "curriculum_version_id",
  unitId: "unit_id",
  objectiveIds: "objective_ids",
  standardIds: "standard_ids",
  subject: "subject",
  statusEvents: "status_events",
};
const ITEM_COLUMNS = { id: "id", externalCourseId: "external_course_id" };
const MAPPING_COLUMNS = {
  id: "id",
  externalCourseId: "external_course_id",
  aivoClassId: "aivo_class_id",
  mappingStatus: "mapping_status",
};
const VERSION_COLUMNS = { id: "id", tenantId: "tenant_id" };
const UNIT_COLUMNS = { id: "id", versionId: "version_id" };
const OBJECTIVE_COLUMNS = { id: "id", unitId: "unit_id" };

function alignmentRow(id: string, itemId: string) {
  return {
    id,
    tenantId: TENANT,
    classworkItemId: itemId,
    reviewStatus: "PENDING",
    curriculumVersionId: null,
    unitId: null,
    objectiveIds: [],
    standardIds: [],
    subject: null,
    statusEvents: [],
  };
}

function makeDb(opts?: {
  versions?: Record<string, unknown>[];
  units?: Record<string, unknown>[];
  objectives?: Record<string, unknown>[];
}) {
  return createPredicateDb([
    {
      table: externalContentAlignments,
      columnMap: ALIGNMENT_COLUMNS,
      rows: [alignmentRow("align-mine", "item-mine"), alignmentRow("align-theirs", "item-theirs")],
    },
    {
      table: externalClassworkItems,
      columnMap: ITEM_COLUMNS,
      rows: [
        { id: "item-mine", externalCourseId: "course-mine" },
        { id: "item-theirs", externalCourseId: "course-theirs" },
      ],
    },
    {
      table: externalCourseMappings,
      columnMap: MAPPING_COLUMNS,
      rows: [
        { id: "map-1", externalCourseId: "course-mine", aivoClassId: MY_CLASS, mappingStatus: "CONFIRMED" },
        { id: "map-2", externalCourseId: "course-theirs", aivoClassId: OTHER_CLASS, mappingStatus: "CONFIRMED" },
      ],
    },
    { table: curriculumVersions, columnMap: VERSION_COLUMNS, rows: opts?.versions ?? [] },
    { table: curriculumVersionUnits, columnMap: UNIT_COLUMNS, rows: opts?.units ?? [] },
    { table: curriculumUnitObjectives, columnMap: OBJECTIVE_COLUMNS, rows: opts?.objectives ?? [] },
  ]);
}

const reviewer = { reviewerId: "teacher-1" };

describe("reviewAlignment class-scoped authority (R04)", () => {
  it("a teacher CANNOT review another class's alignment in the same tenant", async () => {
    const db = makeDb();
    const result = await reviewAlignment(db, TENANT, "align-theirs", {
      action: "approve",
      ...reviewer,
      authorizedClassIds: [MY_CLASS],
    });
    // Out of scope reads as not-found — no existence leak, no mutation.
    expect(result).toBeNull();
  });

  it("a teacher CAN review their own class's alignment", async () => {
    const db = makeDb();
    const result = await reviewAlignment(db, TENANT, "align-mine", {
      action: "approve",
      ...reviewer,
      authorizedClassIds: [MY_CLASS],
    });
    expect(result).not.toBeNull();
    expect((result as any).reviewStatus).toBe("APPROVED");
  });

  it("pin/unpin is class-scoped too — hidden buttons are not authorization", async () => {
    const db = makeDb();
    const result = await reviewAlignment(db, TENANT, "align-theirs", {
      action: "pin",
      ...reviewer,
      authorizedClassIds: [MY_CLASS],
    });
    expect(result).toBeNull();
  });

  it("an unscoped (admin) caller still reviews tenant-wide", async () => {
    const db = makeDb();
    const result = await reviewAlignment(db, TENANT, "align-theirs", {
      action: "approve",
      ...reviewer,
    });
    expect(result).not.toBeNull();
  });
});

describe("reviewAlignment edit reference validation (R04)", () => {
  it("refuses an edit referencing a version outside the tenant", async () => {
    const db = makeDb({ versions: [{ id: "ver-1", tenantId: "tenant-OTHER" }] });
    await expect(
      reviewAlignment(db, TENANT, "align-mine", {
        action: "edit",
        ...reviewer,
        authorizedClassIds: [MY_CLASS],
        edit: { curriculumVersionId: "ver-1" },
      }),
    ).rejects.toThrow(AlignmentEditValidationError);
  });

  it("refuses a unit that does not belong to the referenced version", async () => {
    const db = makeDb({
      versions: [{ id: "ver-1", tenantId: TENANT }],
      units: [{ id: "unit-1", versionId: "ver-OTHER" }],
    });
    await expect(
      reviewAlignment(db, TENANT, "align-mine", {
        action: "edit",
        ...reviewer,
        authorizedClassIds: [MY_CLASS],
        edit: { curriculumVersionId: "ver-1", unitId: "unit-1" },
      }),
    ).rejects.toThrow(/unit does not belong/);
  });

  it("refuses objectives that do not belong to the unit", async () => {
    const db = makeDb({
      versions: [{ id: "ver-1", tenantId: TENANT }],
      units: [{ id: "unit-1", versionId: "ver-1" }],
      objectives: [{ id: "obj-1", unitId: "unit-1" }],
    });
    await expect(
      reviewAlignment(db, TENANT, "align-mine", {
        action: "edit",
        ...reviewer,
        authorizedClassIds: [MY_CLASS],
        edit: { curriculumVersionId: "ver-1", unitId: "unit-1", objectiveIds: ["obj-1", "obj-FOREIGN"] },
      }),
    ).rejects.toThrow(/objectives do not belong/);
  });

  it("accepts a fully consistent edit", async () => {
    const db = makeDb({
      versions: [{ id: "ver-1", tenantId: TENANT }],
      units: [{ id: "unit-1", versionId: "ver-1" }],
      objectives: [{ id: "obj-1", unitId: "unit-1" }],
    });
    const result = await reviewAlignment(db, TENANT, "align-mine", {
      action: "edit",
      ...reviewer,
      authorizedClassIds: [MY_CLASS],
      edit: { curriculumVersionId: "ver-1", unitId: "unit-1", objectiveIds: ["obj-1"] },
    });
    expect(result).not.toBeNull();
    expect((result as any).reviewStatus).toBe("EDITED");
    expect((result as any).curriculumVersionId).toBe("ver-1");
  });
});

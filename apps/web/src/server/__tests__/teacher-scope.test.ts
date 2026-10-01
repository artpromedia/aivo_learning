import { describe, it, expect, beforeAll } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { assertCanReadLearner, teacherCanAccessLearner } from "../core/scope";

const alvarez: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("teacherCanAccessLearner (learner_teachers scoping)", () => {
  it("allows a teacher to access a learner in their ACCEPTED caseload", async () => {
    expect(await teacherCanAccessLearner(db, alvarez, "liam")).toBe(true);
    expect(await teacherCanAccessLearner(db, alvarez, "zoe")).toBe(true);
  });

  it("denies a learner not linked to this teacher", async () => {
    // eli/noah are unassigned in the seed — not in Ms. Alvarez's class.
    expect(await teacherCanAccessLearner(db, alvarez, "eli")).toBe(false);
    expect(await teacherCanAccessLearner(db, alvarez, "ghost")).toBe(false);
  });

  it("denies a different teacher with no links", async () => {
    const other: Actor = { id: "ppl-other", role: "teacher", tenantId: T };
    expect(await teacherCanAccessLearner(db, other, "liam")).toBe(false);
  });

  it("keeps learner reads tenant-scoped while relationship checks find cross-tenant links", async () => {
    const crossTenant: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: "tenant-other" };
    expect(await teacherCanAccessLearner(db, crossTenant, "liam")).toBe(true);
    expect(await assertCanReadLearner(db, crossTenant, "liam")).toBe(false);
  });

  it("denies non-teacher roles (this guard is teacher-only)", async () => {
    const asParent: Actor = { id: "ppl-alvarez", role: "parent", tenantId: T };
    expect(await teacherCanAccessLearner(db, asParent, "liam")).toBe(false);
  });
});

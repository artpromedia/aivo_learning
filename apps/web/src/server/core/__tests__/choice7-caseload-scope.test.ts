import { describe, expect, it } from "vitest";
import { assertCanReadLearner, readableLearnerIds } from "../scope";
import { iepProfiles, iepServices, learners, spedTeamMemberships } from "../../db/schema";
import type { Actor } from "../rbac";

type TableRow = Record<string, unknown>;

function makeStubDb(data: {
  learners: TableRow[];
  teamMemberships: TableRow[];
  serviceLinks: TableRow[];
}) {
  return {
    select: () => ({
      from: (table: unknown) => {
        if (table === learners) {
          return {
            where: () => Promise.resolve(data.learners),
          };
        }
        if (table === spedTeamMemberships) {
          return {
            where: () => Promise.resolve(data.teamMemberships),
          };
        }
        if (table === iepServices) {
          return {
            innerJoin: (_joined: unknown) => ({
              where: () => Promise.resolve(data.serviceLinks),
            }),
          };
        }
        if (table === iepProfiles) {
          return {
            where: () => Promise.resolve([]),
          };
        }
        return { where: () => Promise.resolve([]) };
      },
    }),
  } as any;
}

const CASE_MANAGER: Actor = {
  id: "cm-1",
  role: "case_manager",
  tenantId: "tenant-1",
};

const COUNSELOR: Actor = {
  id: "counselor-1",
  role: "counselor",
  tenantId: "tenant-1",
};

describe("7.5.1 — Case manager & counselor caseload scoping via sped_team_memberships", () => {
  it("admits a case_manager with an active, unexpired sped_team_memberships row and NO iep_services line", async () => {
    const future = new Date(Date.now() + 7 * 86_400_000);
    const db = makeStubDb({
      learners: [{ id: "learner-a", tenantId: "tenant-1", schoolId: "school-a" }],
      teamMemberships: [
        { id: "tm-1", learnerId: "learner-a", role: "case_manager", state: "active", expiresAt: future },
      ],
      serviceLinks: [],
    });

    expect(await assertCanReadLearner(db, CASE_MANAGER, "learner-a")).toBe(true);
    const ids = await readableLearnerIds(db, CASE_MANAGER);
    expect(ids?.has("learner-a")).toBe(true);
  });

  it("refuses an expired sped_team_memberships row in both assertCanReadLearner and readableLearnerIds", async () => {
    const past = new Date(Date.now() - 60_000);
    const db = makeStubDb({
      learners: [{ id: "learner-expired", tenantId: "tenant-1", schoolId: "school-a" }],
      teamMemberships: [
        { id: "tm-expired", learnerId: "learner-expired", role: "case_manager", state: "active", expiresAt: past },
      ],
      serviceLinks: [],
    });

    expect(await assertCanReadLearner(db, CASE_MANAGER, "learner-expired")).toBe(false);
    const ids = await readableLearnerIds(db, CASE_MANAGER);
    expect(ids?.has("learner-expired")).toBe(false);
  });

  it("refuses another school's learner when the case_manager has neither an active membership nor a service line", async () => {
    const db = makeStubDb({
      learners: [{ id: "learner-other-school", tenantId: "tenant-1", schoolId: "school-b" }],
      teamMemberships: [],
      serviceLinks: [],
    });

    expect(await assertCanReadLearner(db, CASE_MANAGER, "learner-other-school")).toBe(false);
    const ids = await readableLearnerIds(db, CASE_MANAGER);
    expect(ids?.has("learner-other-school")).toBe(false);
  });

  it("admits a counselor with an active team_member membership and refuses family-role rows", async () => {
    const db = makeStubDb({
      learners: [{ id: "learner-c", tenantId: "tenant-1", schoolId: "school-a" }],
      teamMemberships: [
        { id: "tm-c", learnerId: "learner-c", role: "team_member", state: "active", expiresAt: null },
      ],
      serviceLinks: [],
    });
    expect(await assertCanReadLearner(db, COUNSELOR, "learner-c")).toBe(true);

    const familyRoleDb = makeStubDb({
      learners: [{ id: "learner-c", tenantId: "tenant-1", schoolId: "school-a" }],
      teamMemberships: [
        { id: "tm-fam", learnerId: "learner-c", role: "parent", state: "active", expiresAt: null },
      ],
      serviceLinks: [],
    });
    expect(await assertCanReadLearner(familyRoleDb, COUNSELOR, "learner-c")).toBe(false);
  });
});

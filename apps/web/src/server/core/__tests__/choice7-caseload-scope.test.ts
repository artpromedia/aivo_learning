/**
 * D15 choice 7: a case manager reads the learners iep-svc lists on their
 * caseload (GET /api/iep/case-manager/caseload), plus any IEP service line
 * they deliver. The web database holds no sped_team_memberships, so the
 * caseload is asked of iep-svc; a failure there never widens access.
 * Therapists, counselors and teachers keep today's rules.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const caseload = vi.hoisted(() => ({ fetch: vi.fn<(actor: unknown) => Promise<Set<string>>>() }));
vi.mock("../../services/iep/canonical-caseload", () => ({
  fetchCaseloadLearnerIds: (actor: unknown) => caseload.fetch(actor),
}));

import { assertCanReadLearner, readableLearnerIds } from "../scope";
import { iepProfiles, iepServices, learners } from "../../db/schema";
import type { Actor } from "../rbac";

type TableRow = Record<string, unknown>;

function makeStubDb(data: { learners: TableRow[]; serviceLinks: TableRow[] }) {
  return {
    select: () => ({
      from: (table: unknown) => {
        if (table === learners) return { where: () => Promise.resolve(data.learners) };
        if (table === iepServices) {
          return { innerJoin: () => ({ where: () => Promise.resolve(data.serviceLinks) }) };
        }
        if (table === iepProfiles) return { where: () => Promise.resolve([]) };
        return { where: () => Promise.resolve([]) };
      },
    }),
  } as never;
}

const actor = (role: Actor["role"], id = `${role}-1`): Actor => ({ id, role, tenantId: "tenant-1" });
const learnerRow = (id: string) => ({ id, tenantId: "tenant-1", schoolId: "school-a", guardianIds: [] });

beforeEach(() => {
  caseload.fetch.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("case manager caseload (choice 7)", () => {
  it("admits a learner iep-svc lists on the case manager's caseload, with no service line", async () => {
    caseload.fetch.mockResolvedValue(new Set(["learner-a"]));
    const db = makeStubDb({ learners: [learnerRow("learner-a")], serviceLinks: [] });
    expect(await assertCanReadLearner(db, actor("case_manager"), "learner-a")).toBe(true);
    expect((await readableLearnerIds(db, actor("case_manager")))?.has("learner-a")).toBe(true);
  });

  it("refuses a learner not on the caseload and with no service line", async () => {
    caseload.fetch.mockResolvedValue(new Set(["learner-a"]));
    const db = makeStubDb({ learners: [learnerRow("learner-b")], serviceLinks: [] });
    expect(await assertCanReadLearner(db, actor("case_manager"), "learner-b")).toBe(false);
    expect((await readableLearnerIds(db, actor("case_manager")))?.has("learner-b")).toBe(false);
  });

  it("refuses a learner the web database does not hold in the actor's tenant, even if iep-svc lists it", async () => {
    caseload.fetch.mockResolvedValue(new Set(["learner-elsewhere"]));
    const db = makeStubDb({ learners: [], serviceLinks: [] });
    expect(await assertCanReadLearner(db, actor("case_manager"), "learner-elsewhere")).toBe(false);
  });

  it("falls back to service lines only when iep-svc is down (never wider)", async () => {
    caseload.fetch.mockRejectedValue(new TypeError("fetch failed"));
    const withLine = makeStubDb({ learners: [learnerRow("learner-s")], serviceLinks: [{ id: "svc-1", learnerId: "learner-s" }] });
    expect(await assertCanReadLearner(withLine, actor("case_manager"), "learner-s")).toBe(true);
    const withoutLine = makeStubDb({ learners: [learnerRow("learner-a")], serviceLinks: [] });
    expect(await assertCanReadLearner(withoutLine, actor("case_manager"), "learner-a")).toBe(false);
    expect([...((await readableLearnerIds(withoutLine, actor("case_manager"))) ?? [])]).toEqual([]);
  });
});

describe("today's sessions are unchanged", () => {
  it("never asks iep-svc for a therapist or counselor; their service lines decide", async () => {
    for (const role of ["therapist", "counselor"] as const) {
      const withLine = makeStubDb({ learners: [learnerRow("learner-s")], serviceLinks: [{ id: "svc-1", learnerId: "learner-s" }] });
      expect(await assertCanReadLearner(withLine, actor(role), "learner-s")).toBe(true);
      const withoutLine = makeStubDb({ learners: [learnerRow("learner-s")], serviceLinks: [] });
      expect(await assertCanReadLearner(withoutLine, actor(role), "learner-s")).toBe(false);
      expect([...((await readableLearnerIds(withoutLine, actor(role))) ?? [])]).toEqual([]);
    }
    expect(caseload.fetch).not.toHaveBeenCalled();
  });

  it("never asks iep-svc for a teacher", async () => {
    const db = makeStubDb({ learners: [learnerRow("learner-t")], serviceLinks: [] });
    await assertCanReadLearner(db, actor("teacher"), "learner-t").catch(() => false);
    expect(caseload.fetch).not.toHaveBeenCalled();
  });
});

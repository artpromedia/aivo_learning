import { getCompleteRoleTaskFeed } from "@mobile/lib/roleTaskPagination";
import { api } from "@mobile/shared";

const makeTask = (id: string) => ({
  id,
  kind: "shared_assignment_today" as const,
  learnerId: "learner-1",
  learnerName: "Learner",
  subjectId: `assignment-${id}`,
  subjectType: null,
  dueAt: null,
  observedAt: "2026-10-01T00:00:00Z",
  source: "test",
  labelKey: "caregiver.home.assignmentToday",
  actions: [{ id: "open_assignment" as const, href: "", native: { screen: "assignments" as const }, primary: true }],
});

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      getRoleTasks: jest.fn(),
    },
  };
});

describe("mobile role-task continuation pagination", () => {
  it("sets the exact total after a 51-task two-page continuation", async () => {
    const getRoleTasks = api.getRoleTasks as jest.Mock;
    getRoleTasks
      .mockResolvedValueOnce({
        status: "success",
        data: {
          tasks: Array.from({ length: 50 }, (_, index) => makeTask(String(index + 1))),
          coverage: [{
            kind: "shared_assignment_today",
            verdict: "available",
            totalCount: null,
            complete: false,
            nextCursor: "page-2",
          }],
          role: "caregiver",
          viewerUserId: "caregiver-1",
          generatedAt: "2026-10-01T00:00:00Z",
        },
      })
      .mockResolvedValueOnce({
        status: "success",
        data: {
          tasks: [makeTask("51")],
          coverage: [{
            kind: "shared_assignment_today",
            verdict: "available",
            totalCount: null,
            complete: false,
            nextCursor: null,
          }],
          role: "caregiver",
          viewerUserId: "caregiver-1",
          generatedAt: "2026-10-01T00:00:00Z",
        },
      });

    const result = await getCompleteRoleTaskFeed("caregiver", "learner-1");
    expect(result.status).toBe("success");
    if (result.status !== "success" || !result.data) return;
    expect(result.data.tasks).toHaveLength(51);
    expect(result.data.coverage[0]).toMatchObject({ complete: true, nextCursor: null, totalCount: 51 });
  });
});

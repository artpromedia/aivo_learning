import { beforeEach, describe, expect, it, vi } from "vitest";

const serviceMocks = vi.hoisted(() => ({
  learningRead: vi.fn(),
  learningWrite: vi.fn(),
  familyWrite: vi.fn(),
  newIdempotencyKey: vi.fn(() => "intent-1"),
}));

vi.mock("./transport", () => serviceMocks);

import {
  createProject,
  listProjectTemplates,
  resolveArtifactConflict,
  revisionConflictDetails,
  saveArtifactRevision,
  sharePortfolioEntry,
  submitProjectReflection,
} from "./projects";

beforeEach(() => {
  vi.clearAllMocks();
  serviceMocks.newIdempotencyKey.mockReturnValue("intent-1");
});

describe("project service client", () => {
  it("reads the backend capability matrix and forwards real template metadata", async () => {
    serviceMocks.learningRead.mockResolvedValue({
      status: "success",
      data: {
        templates: [{
          key: "plant-study",
          title: "Plant study",
          drivingQuestion: "How do plants grow?",
          reviewStatus: "draft_pending_review",
          subjectKeys: ["science"],
          responseMethods: ["writing", "photo_of_physical_work"],
          milestones: [{ title: "Observe", objectiveRef: "science.observe", estimatedMinutes: 15 }],
          objectiveRefs: [{ ref: "science.observe", label: "Observe", subjectKey: "science" }],
        }],
      },
    });

    await expect(listProjectTemplates("learner-1")).resolves.toMatchObject({
      status: "success",
      data: {
        templates: [{
          templateId: "plant-study",
          responseMethods: ["writing", "photo_of_physical_work"],
          milestones: [{ title: "Observe", objectiveRef: "science.observe", estimatedMinutes: 15 }],
          objectiveRefs: [{ ref: "science.observe", label: "Observe", subjectKey: "science" }],
        }],
      },
    });
    expect(serviceMocks.learningRead).toHaveBeenCalledWith("/api/learning/projects/capabilities");
  });

  it("reuses the project creation intent key on retry and sends the template contract fields", async () => {
    const input = {
      learnerId: "learner-1",
      templateId: "plant-study",
      objectiveRefs: ["science.observe"],
      question: "How do plants grow?",
      subjectKeys: ["science"],
      responseMethods: ["writing", "photo_of_physical_work"] as Array<"writing" | "photo_of_physical_work">,
      milestones: [{ title: "Observe", objectiveRef: "science.observe", estimatedMinutes: 15 }],
    };
    serviceMocks.learningWrite
      .mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Offline" } })
      .mockResolvedValueOnce({
        status: "success",
        data: {
          project: {
            id: "project-1",
            learnerId: "learner-1",
            title: input.question,
            drivingQuestion: input.question,
            status: "active",
            version: 1,
            updatedAt: "2025-01-01T00:00:00.000Z",
          },
          milestones: [],
        },
      });

    await createProject(input);
    await createProject(input);

    expect(serviceMocks.learningWrite.mock.calls[0]).toEqual(serviceMocks.learningWrite.mock.calls[1]);
    expect(serviceMocks.learningWrite).toHaveBeenLastCalledWith(
      "/api/learning/learners/learner-1/projects",
      "POST",
      expect.objectContaining({
        clientRequestId: "intent-1",
        templateKey: "plant-study",
        objectiveRefs: ["science.observe"],
        subjectKeys: ["science"],
        responseMethods: ["writing", "photo_of_physical_work"],
        milestones: input.milestones,
      }),
    );
  });

  it("sends both conflict revision IDs, expected version, and reconciled content", async () => {
    const content = { kind: "text" as const, text: "Joined work" };
    serviceMocks.learningWrite.mockResolvedValue({
      status: "success",
      data: { revision: { id: "revision-joined", createdAt: "2025-01-03", content: { blocks: [{ type: "text", text: "Joined work" }] } } },
    });

    await resolveArtifactConflict("project-1", "artifact-1", {
      keepRevisionId: "revision-head",
      discardRevisionId: "revision-preserved",
      expectedVersion: 7,
      content,
    });

    expect(serviceMocks.learningWrite).toHaveBeenCalledWith(
      "/api/learning/artifacts/artifact-1/reconcile",
      "POST",
      expect.objectContaining({
        clientRevisionId: "intent-1",
        keepRevisionIds: ["revision-head", "revision-preserved"],
        expectedVersion: 7,
        content: { blocks: [{ id: "text", type: "text", text: "Joined work" }] },
      }),
    );
  });

  it("extracts the server's preserved and head revisions from nested conflict details", () => {
    expect(revisionConflictDetails({
      status: "error",
      error: {
        code: "revision_conflict",
        message: "Conflict",
        details: {
          body: {
            error: {
              details: {
                head: { id: "head", createdAt: "2025-01-02", content: { blocks: [{ type: "text", text: "Theirs" }] } },
                preserved: { id: "preserved", createdAt: "2025-01-01", content: { blocks: [{ type: "text", text: "Mine" }] } },
                artifact: { version: 7 },
              },
            },
          },
        },
      },
    })).toMatchObject({
      head: { revisionId: "head", content: { kind: "text", text: "Theirs" } },
      preserved: { revisionId: "preserved", content: { kind: "text", text: "Mine" } },
      expectedVersion: 7,
    });
  });

  it("uses the family reflection contract and portfolio share idempotency key", async () => {
    serviceMocks.familyWrite.mockResolvedValue({ status: "success", data: {} });
    serviceMocks.learningWrite.mockResolvedValue({ status: "success", data: {
      share: { id: "share-1", revisionId: "revision-1", audience: "guardians", createdAt: "2025-01-01" },
      members: [{ displayName: "My grown-up", relationship: "guardian" }],
      copyNotice: "Downloaded copies remain with recipients.",
    } });

    await submitProjectReflection("project-1", { skipped: true });
    await sharePortfolioEntry("entry-1", "guardians");

    expect(serviceMocks.familyWrite).toHaveBeenCalledWith("/api/family/learner/voice/reflections", "POST", {
      clientRequestId: "intent-1",
      projectId: "project-1",
      skipped: true,
      responses: {},
    });
    expect(serviceMocks.learningWrite).toHaveBeenCalledWith(
      "/api/learning/portfolio/entries/entry-1/shares",
      "POST",
      { clientRequestId: "intent-1", audience: "guardians" },
    );
  });
});

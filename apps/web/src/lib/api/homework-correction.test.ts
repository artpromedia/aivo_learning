import { afterEach, describe, expect, it, vi } from "vitest";

const { viaServiceWrite } = vi.hoisted(() => ({ viaServiceWrite: vi.fn() }));
vi.mock("./wire/transport", () => ({ viaServiceWrite }));

import { correctHomeworkAssignment } from "./homework-correction";

afterEach(() => vi.clearAllMocks());

describe("correctHomeworkAssignment", () => {
  it("posts the correction with the learner, expected version and idempotency key", async () => {
    viaServiceWrite.mockResolvedValue({
      status: "success",
      data: {
        assignmentId: "hw-9",
        version: 4,
        subject: "science",
        tutorSlug: "spark",
        intakeId: "intake-4",
        recognition: { problemCount: 2 },
        provenance: { uploadId: "upload-1" },
      },
    });

    const result = await correctHomeworkAssignment(
      "hw-9",
      { learnerId: "learner-1", expectedVersion: 3, subject: "science" },
      "request-key",
    );

    expect(viaServiceWrite).toHaveBeenCalledWith(
      "tutor",
      "/api/tutors/homework/hw-9/correction",
      {
        method: "POST",
        body: { learnerId: "learner-1", expectedVersion: 3, subject: "science" },
        headers: { "Idempotency-Key": "request-key" },
      },
      expect.any(Function),
      expect.any(Function),
    );
    expect(result).toMatchObject({
      status: "success",
      data: { assignmentId: "hw-9", version: 4, subject: "science", tutorSlug: "spark", intakeId: "intake-4" },
    });
  });

  it("preserves the stale-version error and current version", async () => {
    viaServiceWrite.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", details: { error: "stale_version", currentVersion: 8 } },
    });

    const result = await correctHomeworkAssignment("hw-9", {
      learnerId: "learner-1", expectedVersion: 7, subject: "science",
    }, "key");

    expect(result).toMatchObject({
      status: "error",
      error: { code: "stale_version", details: { currentVersion: 8 } },
    });
  });

  it("preserves only supported subjects from the typed 422 response", async () => {
    viaServiceWrite.mockResolvedValue({
      status: "error",
      error: {
        code: "SVC_422",
        details: { error: "subject_not_supported_for_upload", supportedSubjects: ["math", 3, "science"] },
      },
    });

    const result = await correctHomeworkAssignment("hw-9", {
      learnerId: "learner-1", expectedVersion: 0, subject: "history",
    }, "key");

    expect(result).toMatchObject({
      status: "error",
      error: { code: "subject_not_supported_for_upload", details: { supportedSubjects: ["math", "science"] } },
    });
  });

  it("treats a missing or non-allowlisted route as unavailable", async () => {
    viaServiceWrite.mockResolvedValue({
      status: "error",
      error: { code: "SVC_404", message: "Not found" },
    });

    const result = await correctHomeworkAssignment("hw-9", {
      learnerId: "learner-1", expectedVersion: 0, subject: "science",
    }, "key");

    expect(result).toMatchObject({ status: "error", error: { code: "unavailable" } });
  });

  it("keeps forbidden and not-found contract errors distinct", async () => {
    viaServiceWrite.mockResolvedValueOnce({
      status: "error",
      error: { code: "SVC_403" },
    }).mockResolvedValueOnce({
      status: "error",
      error: { code: "SVC_404", details: { error: "not_found" } },
    });

    const forbidden = await correctHomeworkAssignment("hw-9", {
      learnerId: "learner-1", expectedVersion: 0, subject: "science",
    }, "key");
    const notFound = await correctHomeworkAssignment("missing", {
      learnerId: "learner-1", expectedVersion: 0, subject: "science",
    }, "key");

    expect(forbidden).toMatchObject({ status: "error", error: { code: "forbidden" } });
    expect(notFound).toMatchObject({ status: "error", error: { code: "not_found" } });
  });
});

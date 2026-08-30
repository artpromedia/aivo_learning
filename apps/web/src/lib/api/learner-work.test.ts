/**
 * The merged work feed's composition rules (design handoff D10, board 4b).
 *
 * What this locks:
 *  1. THE DUAL-STATUS RULE SURVIVES THE MERGE. A row's sourceStatus is the
 *     wire's value and nothing else: null stays null, so the renderer can
 *     offer the classroom outlink instead of a chip that would be a guess;
 *  2. NO FABRICATED DUE DATES. Only synced classwork carries one. AIVO
 *     homework and quiz rows carry null, because nothing in either pipeline
 *     has a deadline to report;
 *  3. TAB MEMBERSHIP COMES FROM REAL STATUS. The server applies the tab for
 *     classwork; homework and quizzes are placed by their own status fields,
 *     and a status that means "not the learner's to act on" (PROCESSING,
 *     FAILED, unknown) produces no row at all;
 *  4. A SOURCE THAT IS OFF OR DOWN NEVER BLANKS THE FEED. Classroom sync
 *     switched off is reported as not_connected with the rest of the list
 *     intact; only an everything-failed read is an error.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Result } from "@/lib/contracts/types";

const getLearnerClasswork = vi.fn();
vi.mock("./classroom-sync", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./classroom-sync")>();
  return { ...actual, getLearnerClasswork: (...a: unknown[]) => getLearnerClasswork(...a) };
});

const listHomework = vi.fn();
const listQuizzesForLearner = vi.fn();
vi.mock("./index", () => ({
  listHomework: (...a: unknown[]) => listHomework(...a),
  listQuizzesForLearner: (...a: unknown[]) => listQuizzesForLearner(...a),
}));

import { classworkTabFor, getLearnerWork, homeworkProgress } from "./learner-work";

const ok = <T,>(data: T): Result<T> => ({ status: "success", data });
const err = (code: string): Result<never> => ({ status: "error", error: { code, message: code } });

/** One synced entry, with the two knobs the dual-status rule turns on. */
function entry(over: Partial<{ id: string; sourceStatus: string | null; dueAt: string | null }> = {}) {
  return {
    id: over.id ?? "e1",
    sourceType: "classwork",
    priorityReason: null,
    state: "ACTIVE",
    dueAt: over.dueAt === undefined ? "2026-09-04T23:59:00.000Z" : over.dueAt,
    item: {
      id: over.id ?? "e1",
      itemKind: "ASSIGNMENT",
      title: "Reading response ch. 4",
      dueAt: null,
      maxPoints: 10,
      alternateUrl: "https://classroom.example/e1",
      deletedAt: null,
    },
    course: { id: "c1", name: "Ms. Rivera · ELA", provider: "google_classroom", alternateUrl: null },
    sourceStatus: over.sourceStatus === undefined ? "TURNED_IN" : over.sourceStatus,
    practiceStatus: "COMPLETE" as const,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  getLearnerClasswork.mockResolvedValue(ok([]));
  listHomework.mockResolvedValue(ok([]));
  listQuizzesForLearner.mockResolvedValue(ok([]));
});

describe("tab mapping", () => {
  it("maps the board's four filters onto integration-svc's own vocabulary", () => {
    expect(classworkTabFor("today")).toBe("today");
    expect(classworkTabFor("upcoming")).toBe("upcoming");
    expect(classworkTabFor("needs-a-look")).toBe("needs-attention");
    expect(classworkTabFor("done")).toBe("completed");
  });

  it("reads a homework status as progress, and refuses to guess at the rest", () => {
    expect(homeworkProgress("READY")).toBe("ready");
    expect(homeworkProgress("IN_PROGRESS")).toBe("started");
    expect(homeworkProgress("COMPLETED")).toBe("done");
    expect(homeworkProgress("PROCESSING")).toBeNull();
    expect(homeworkProgress("FAILED")).toBeNull();
    expect(homeworkProgress(undefined)).toBeNull();
  });
});

describe("the dual-status rule", () => {
  it("passes a granted submission status straight through", async () => {
    getLearnerClasswork.mockResolvedValue(ok([entry({ sourceStatus: "TURNED_IN" })]));
    const res = await getLearnerWork("L1", "today");
    expect(res.status).toBe("success");
    const row = res.data!.rows[0];
    expect(row.sourceStatus).toBe("TURNED_IN");
    // The practice status is a separate field, never merged into the source.
    expect(row.practiceStatus).toBe("COMPLETE");
  });

  it("keeps a null submission status NULL, and keeps the outlink to check at the source", async () => {
    getLearnerClasswork.mockResolvedValue(ok([entry({ sourceStatus: null })]));
    const res = await getLearnerWork("L1", "today");
    const row = res.data!.rows[0];
    // No submission scope means no status. Nothing invents one.
    expect(row.sourceStatus).toBeNull();
    expect(row.alternateUrl).toBe("https://classroom.example/e1");
    expect(row.practiceStatus).toBe("COMPLETE");
  });
});

describe("due dates", () => {
  it("carries the server's deadline on classwork and none anywhere else", async () => {
    getLearnerClasswork.mockResolvedValue(ok([entry({ dueAt: "2026-09-04T23:59:00.000Z" })]));
    listHomework.mockResolvedValue(
      ok([{ id: "hw1", subject: "math", status: "READY", problemCount: 5, createdAt: "2026-09-01T00:00:00Z" }]),
    );
    listQuizzesForLearner.mockResolvedValue(
      ok([{ id: "q1", title: "States of matter", subject: "science", questionCount: 10, submitted: false }]),
    );

    const rows = (await getLearnerWork("L1", "today")).data!.rows;
    expect(rows.find((r) => r.source === "classwork")!.dueAt).toBe("2026-09-04T23:59:00.000Z");
    expect(rows.find((r) => r.source === "aivo_homework")!.dueAt).toBeNull();
    expect(rows.find((r) => r.source === "quiz")!.dueAt).toBeNull();
    // Dated work leads; undated work keeps its own service's order.
    expect(rows[0].source).toBe("classwork");
  });
});

describe("tab membership from real status", () => {
  it("puts open homework in today, started homework also in needs-a-look, finished in done", async () => {
    listHomework.mockResolvedValue(
      ok([
        { id: "ready", subject: "math", status: "READY", problemCount: 3, createdAt: "" },
        { id: "wip", subject: "ela", status: "IN_PROGRESS", problemCount: 3, createdAt: "" },
        { id: "done", subject: "science", status: "COMPLETED", problemCount: 3, createdAt: "" },
        { id: "ocr", subject: "math", status: "PROCESSING", problemCount: 0, createdAt: "" },
      ]),
    );
    const keys = async (tab: Parameters<typeof getLearnerWork>[1]) =>
      (await getLearnerWork("L1", tab)).data!.rows.map((r) => r.key);

    expect(await keys("today")).toEqual(["homework-ready", "homework-wip"]);
    expect(await keys("needs-a-look")).toEqual(["homework-wip"]);
    expect(await keys("done")).toEqual(["homework-done"]);
    // A worksheet still being read is not work the learner can act on.
    expect(await keys("upcoming")).toEqual([]);
  });

  it("splits quizzes by the only real state the server reports", async () => {
    listQuizzesForLearner.mockResolvedValue(
      ok([
        { id: "new", title: "States of matter", questionCount: 10, submitted: false },
        { id: "old", title: "Fractions check-in", questionCount: 8, submitted: true },
      ]),
    );
    expect((await getLearnerWork("L1", "today")).data!.rows.map((r) => r.key)).toEqual(["quiz-new"]);
    expect((await getLearnerWork("L1", "done")).data!.rows.map((r) => r.key)).toEqual(["quiz-old"]);
  });
});

describe("per-source honesty", () => {
  it("reports classroom sync switched off without hiding the rest of the feed", async () => {
    getLearnerClasswork.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", message: "feature_disabled", details: { error: "feature_disabled" } },
    });
    listHomework.mockResolvedValue(
      ok([{ id: "hw1", subject: "math", status: "READY", problemCount: 5, createdAt: "" }]),
    );
    const res = await getLearnerWork("L1", "today");
    expect(res.status).toBe("success");
    expect(res.data!.sources.classwork).toBe("not_connected");
    expect(res.data!.rows.map((r) => r.key)).toEqual(["homework-hw1"]);
  });

  it("reports one unreachable source and keeps the others", async () => {
    listHomework.mockResolvedValue(err("SERVICE_UNREACHABLE"));
    getLearnerClasswork.mockResolvedValue(ok([entry()]));
    const res = await getLearnerWork("L1", "today");
    expect(res.data!.sources).toEqual({ classwork: "ok", homework: "unavailable", quizzes: "ok" });
    expect(res.data!.rows).toHaveLength(1);
  });

  it("fails honestly when nothing at all could be read", async () => {
    getLearnerClasswork.mockResolvedValue(err("SERVICE_UNREACHABLE"));
    listHomework.mockResolvedValue(err("SERVICE_UNREACHABLE"));
    listQuizzesForLearner.mockResolvedValue(err("SERVICE_UNREACHABLE"));
    const res = await getLearnerWork("L1", "today");
    // An empty list here would read as "you have nothing to do", which is a
    // lie the learner cannot check.
    expect(res.status).toBe("error");
  });
});

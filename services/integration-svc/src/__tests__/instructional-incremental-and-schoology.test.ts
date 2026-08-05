/**
 * Classroom Sync — limitation-fix coverage:
 *   1. Google incremental deltas (orderBy=updateTime desc + cursor
 *      early-stop, complete=false so deltas never tombstone);
 *   2. Schoology topic sync via the course folder tree (bounded walk,
 *      assignment→folder association, folder materials);
 *   3. Schoology read-only submission mirror (revision reduction, cursor
 *      walk across grade items, unreadable items skipped);
 *   4. Canvas course-wide submission listing (students/submissions).
 */
import { describe, expect, it } from "vitest";
import { googleClassroomInstructional } from "../instructional/google-classroom.js";
import {
  reduceSchoologyRevisions,
  schoologyInstructional,
  walkSchoologyFolders,
} from "../instructional/schoology.js";
import { canvasInstructional } from "../instructional/canvas.js";
import type { ConnectorContext } from "../instructional/contract.js";

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function ctxWith(handler: (url: string) => Response | Promise<Response>, config: Record<string, unknown> = {}): ConnectorContext {
  return {
    tenantId: "t1",
    connectionId: "c1",
    credentials: { accessToken: "tok" },
    config,
    fetchImpl: (async (url: string) => handler(String(url))) as unknown as typeof fetch,
  };
}

describe("Google incremental deltas", () => {
  const OLD = "2026-08-01T00:00:00.000Z";
  const CUTOFF = "2026-08-03T00:00:00.000Z";
  const NEW = "2026-08-05T00:00:00.000Z";

  it("orders by updateTime, stops at the cursor, and returns complete=false", async () => {
    const calls: string[] = [];
    const ctx = ctxWith((url) => {
      calls.push(url);
      if (url.includes("/topics")) return jsonResponse(200, { topic: [] });
      if (url.includes("/courseWorkMaterials")) return jsonResponse(200, { courseWorkMaterial: [] });
      if (url.includes("/courseWork")) {
        // One page: a fresh item, then an already-seen one — plus a
        // nextPageToken that must NOT be followed once the tail is old.
        return jsonResponse(200, {
          courseWork: [
            { id: "new-1", title: "Fresh", workType: "ASSIGNMENT", state: "PUBLISHED", updateTime: NEW },
            { id: "old-1", title: "Seen", workType: "ASSIGNMENT", state: "PUBLISHED", updateTime: OLD },
          ],
          nextPageToken: "page-2-should-not-be-fetched",
        });
      }
      return jsonResponse(404, {});
    });

    const delta = await googleClassroomInstructional.pullCourseDelta(ctx, "course-9", {
      updatedAfter: CUTOFF,
    });
    expect(delta.complete).toBe(false);
    expect(delta.classwork.map((c) => c.externalId)).toEqual(["new-1"]);
    const courseWorkCalls = calls.filter((u) => u.includes("/courseWork?") || u.endsWith("/courseWork"));
    expect(courseWorkCalls).toHaveLength(1);
    expect(courseWorkCalls[0]).toContain("orderBy=updateTime");
    // The high-water mark moves forward and stays parseable.
    expect(Date.parse(delta.nextCursor.updatedAfter!)).toBeGreaterThan(Date.parse(CUTOFF));
  });

  it("keeps items without updateTime in an incremental pull (never drops silently)", async () => {
    const ctx = ctxWith((url) => {
      if (url.includes("/topics")) return jsonResponse(200, { topic: [] });
      if (url.includes("/courseWorkMaterials")) return jsonResponse(200, { courseWorkMaterial: [] });
      if (url.includes("/courseWork")) {
        return jsonResponse(200, {
          courseWork: [{ id: "no-ts", title: "No timestamp", workType: "ASSIGNMENT", state: "PUBLISHED" }],
        });
      }
      return jsonResponse(404, {});
    });
    const delta = await googleClassroomInstructional.pullCourseDelta(ctx, "course-9", { updatedAfter: CUTOFF });
    expect(delta.classwork.map((c) => c.externalId)).toEqual(["no-ts"]);
  });

  it("without a cursor pulls the full set with complete=true (tombstone truth)", async () => {
    const ctx = ctxWith((url) => {
      if (url.includes("/topics")) return jsonResponse(200, { topic: [] });
      if (url.includes("/courseWorkMaterials")) return jsonResponse(200, { courseWorkMaterial: [] });
      if (url.includes("/courseWork")) {
        expect(url).not.toContain("orderBy");
        return jsonResponse(200, {
          courseWork: [{ id: "a", title: "A", workType: "ASSIGNMENT", state: "PUBLISHED", updateTime: OLD }],
        });
      }
      return jsonResponse(404, {});
    });
    const delta = await googleClassroomInstructional.pullCourseDelta(ctx, "course-9");
    expect(delta.complete).toBe(true);
    expect(delta.classwork).toHaveLength(1);
  });
});

describe("Schoology folder topics", () => {
  const handler = (url: string) => {
    if (url.endsWith("/sections/sec-1")) return jsonResponse(200, { id: "sec-1", course_id: 900 });
    if (url.includes("/courses/900/folder/0")) {
      return jsonResponse(200, {
        "folder-item": [
          { id: 10, title: "Unit 1 — Fractions", type: "folder" },
          { id: 5001, title: "Worksheet", type: "assignment" },
          { id: 7001, title: "Reading packet", type: "document", body: "<p>Read pages 4–9</p>" },
        ],
      });
    }
    if (url.includes("/courses/900/folder/10")) {
      return jsonResponse(200, {
        "folder-item": [{ id: 5002, title: "Quiz", type: "assignment" }],
      });
    }
    if (url.includes("/sections/sec-1/assignments")) {
      return jsonResponse(200, {
        assignment: [
          { id: 5001, title: "Worksheet", due: "2026-08-10 23:59:00", max_points: "10" },
          { id: 5002, title: "Quiz", due: "", max_points: "20" },
        ],
      });
    }
    return jsonResponse(404, {});
  };

  it("walks the course folder tree into topics + associations + materials", async () => {
    const walked = await walkSchoologyFolders(ctxWith(handler), "900");
    expect(walked.topics.map((t) => t.externalId)).toEqual(["10"]);
    expect(walked.assignmentFolder.get("5002")).toBe("10");
    expect(walked.assignmentFolder.has("5001")).toBe(false); // root-level: no topic
    expect(walked.materials).toHaveLength(1);
  });

  it("pullCourseDelta carries folder topics and tags assignments with them", async () => {
    const delta = await schoologyInstructional.pullCourseDelta(ctxWith(handler), "sec-1");
    expect(delta.topics.map((t) => t.externalId)).toEqual(["10"]);
    const quiz = delta.classwork.find((c) => c.externalId === "5002");
    expect(quiz?.topicExternalId).toBe("10");
    const material = delta.classwork.find((c) => c.externalId === "material-7001");
    expect(material?.itemKind).toBe("MATERIAL");
    expect(material?.description).toContain("Read pages");
    expect(material?.alternateUrl).toContain("app.schoology.com/course/sec-1/materials");
  });

  it("denied folder reads degrade to assignments-only, never a failed course", async () => {
    const denied = (url: string) => {
      if (url.endsWith("/sections/sec-1")) return jsonResponse(403, "forbidden");
      if (url.includes("/sections/sec-1/assignments")) {
        return jsonResponse(200, { assignment: [{ id: 1, title: "A" }] });
      }
      return jsonResponse(404, {});
    };
    const delta = await schoologyInstructional.pullCourseDelta(ctxWith(denied), "sec-1");
    expect(delta.topics).toEqual([]);
    expect(delta.classwork).toHaveLength(1);
  });
});

describe("Schoology submission mirror", () => {
  it("reduces revisions to the latest per learner with honest states", () => {
    const submissions = reduceSchoologyRevisions(
      [
        { revision_id: 1, uid: 77, created: 1000, draft: "1" },
        { revision_id: 2, uid: 77, created: 2000, draft: "0", late: "1" },
        { revision_id: 1, uid: 88, created: 1500, draft: "0", late: "0" },
      ],
      "5001",
    );
    const byLearner = new Map(submissions.map((s) => [s.learnerExternalId, s]));
    expect(byLearner.get("77")?.sourceState).toBe("TURNED_IN");
    expect(byLearner.get("77")?.late).toBe(true);
    expect(byLearner.get("77")?.submittedAt).toBe(new Date(2000 * 1000).toISOString());
    expect(byLearner.get("88")?.late).toBe(false);
    expect(byLearner.get("77")?.classworkExternalId).toBe("5001");
  });

  it("walks grade items via the cursor and skips unreadable ones", async () => {
    const handler = (url: string) => {
      if (url.includes("/sections/sec-1/assignments")) {
        return jsonResponse(200, { assignment: [{ id: 5001 }, { id: 5002 }] });
      }
      if (url.includes("/submissions/5001/")) return jsonResponse(403, "insufficient scope");
      if (url.includes("/submissions/5002/")) {
        return jsonResponse(200, { revision: [{ revision_id: 1, uid: 9, created: 1700, draft: "0" }] });
      }
      return jsonResponse(404, {});
    };
    const ctx = ctxWith(handler);
    const page1 = await schoologyInstructional.listLearnerSubmissions!(ctx, { externalCourseId: "sec-1" });
    expect(page1.submissions).toEqual([]); // 5001 unreadable → skipped, not failed
    expect(page1.nextCursor).toBe("1:0");
    const page2 = await schoologyInstructional.listLearnerSubmissions!(ctx, {
      externalCourseId: "sec-1",
      cursor: page1.nextCursor,
    });
    expect(page2.submissions.map((s) => s.learnerExternalId)).toEqual(["9"]);
    expect(page2.nextCursor).toBeUndefined();
  });
});

describe("Canvas course-wide submissions", () => {
  it("lists across assignments via students/submissions and keeps assignment identity", async () => {
    const ctx = ctxWith(
      (url) => {
        expect(url).toContain("/students/submissions");
        expect(url).toContain("student_ids%5B%5D=all");
        return jsonResponse(200, [
          { id: 1, assignment_id: 42, user_id: 7, workflow_state: "submitted", submitted_at: "2026-08-04T10:00:00Z" },
          { id: 2, user_id: 8, workflow_state: "unsubmitted" }, // no assignment_id → dropped
        ]);
      },
      { canvasUrl: "https://district.instructure.com" },
    );
    const page = await canvasInstructional.listLearnerSubmissions!(ctx, { externalCourseId: "31" });
    expect(page.submissions).toHaveLength(1);
    expect(page.submissions[0].classworkExternalId).toBe("assignment-42");
    expect(page.submissions[0].sourceState).toBe("TURNED_IN");
  });
});

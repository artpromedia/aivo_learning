/**
 * R08/R09 (2026-09-17 recheck): companion session creation.
 *
 *   R09 — source eligibility is enforced at the session-creation boundary:
 *   withdrawn/unpublished items, tombstoned courses, future availability
 *   windows and explicitly rejected/ignored alignments cannot become a
 *   companion session via a bookmark or a direct call.
 *
 *   R08 — detectedSubject persists the alignment's VALIDATED subject
 *   (uppercased enum), never topic text, so the tutor start cannot route
 *   another subject's work (or its entitlement check) to the Math tutor.
 */
import { afterEach, describe, expect, it } from "vitest";
import {
  externalClassworkItems,
  externalLearnerAssignments,
  homeworkAssignments,
  homeworkSessions,
  learners,
} from "@aivo/db";
import { buildApp } from "../../server.js";
import { clearHomeworkSessionsForTest } from "../homework-sessions.js";
// These suites stub the database, so the plan cannot be resolved: they
// exercise the routes with the Homework Helper gate open. The gate itself
// is covered by homework-helper-gate.test.ts.
import { permissiveHomeworkHelperGate } from "../../lib/homework-helper.js";

const learnerId = "11111111-1111-1111-1111-111111111111";
const parentId = "33333333-3333-3333-3333-333333333333";
const tenantId = "00000000-0000-0000-0000-000000000001";
const ITEM_ID = "22222222-2222-2222-2222-222222222222";

interface SourceFixture {
  assignment?: Record<string, unknown> | null;
  item?: Record<string, unknown>;
  course?: Record<string, unknown>;
  alignment?: Record<string, unknown> | null;
}

/**
 * Table-dispatching stub for the companion-create flow. Inserts into
 * homework_assignments are captured so detectedSubject can be asserted.
 */
function makeDb(fixture: SourceFixture) {
  const inserts: Array<{ table: unknown; values: Record<string, unknown> }> = [];
  const item = {
    id: ITEM_ID,
    provider: "google_classroom",
    connectionId: "conn-1",
    externalId: "gc-item-1",
    externalCourseId: "course-1",
    title: "Weekly reading response",
    description: "1. Read pages 12-14 of the story.\n\n2. Write two sentences about the main character.",
    itemKind: "ASSIGNMENT",
    sourceState: "PUBLISHED",
    deletedAt: null,
    availableAt: null,
    dueAt: null,
    sourceUpdatedAt: null,
    contentFingerprint: null,
    alternateUrl: null,
    ...fixture.item,
  };
  const course = {
    id: "course-1",
    externalId: "gc-course-1",
    name: "ELA Period 2",
    deletedAt: null,
    ...fixture.course,
  };
  const alignment =
    fixture.alignment === null
      ? null
      : {
          id: "align-1",
          reviewStatus: "APPROVED",
          subject: "ela",
          curriculumVersionId: "ver-1",
          unitId: "unit-1",
          objectiveIds: ["obj-1"],
          standardIds: [],
          ...fixture.alignment,
        };
  const assignment =
    fixture.assignment === null
      ? null
      : { classworkItemId: ITEM_ID, learnerId, deletedAt: null, dueAt: null, ...fixture.assignment };

  return {
    inserts,
    select() {
      let table: unknown;
      const q: any = {
        from(t: unknown) {
          table = t;
          return q;
        },
        innerJoin: () => q,
        leftJoin: () => q,
        where: () => q,
        orderBy: () => q,
        limit: async () => {
          if (table === learners) return [{ id: learnerId, userId: "u", parentId, tenantId }];
          if (table === externalLearnerAssignments) return assignment ? [assignment] : [];
          if (table === externalClassworkItems) return [{ item, course, alignment }];
          return [];
        },
        then: (res: any, rej: any) => Promise.resolve([]).then(res, rej),
      };
      return q;
    },
    insert(t: unknown) {
      return {
        values(values: Record<string, unknown>) {
          inserts.push({ table: t, values });
          return { returning: async () => [{ id: `row-${inserts.length}` }] };
        },
      };
    },
    update() {
      return {
        set() {
          return {
            where() {
              return { returning: async () => [{ id: "row" }] };
            },
          };
        },
      };
    },
  } as any;
}

async function createCompanion(db: any) {
  const app = await buildApp({ skipAuth: true, homeworkHelperGate: permissiveHomeworkHelperGate, db });
  app.addHook("onRequest", async (req) => {
    (req as any).enterpriseContext = {
      actorId: parentId,
      actorRole: "parent",
      tenant: { tenantId, role: "parent" },
      sourceService: "test",
    };
  });
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/homework-sessions",
    payload: { learnerId, subject: "ela", sourceItemId: ITEM_ID },
  });
  await app.close();
  return res;
}

afterEach(() => {
  clearHomeworkSessionsForTest();
});

describe("companion source eligibility (R09)", () => {
  // D04: these items WERE the learner's assignment — the source withdrew or
  // excluded them. That is 422 source_unavailable (a calm "not your fault"
  // state client-side), never a 404 that reads like it was never theirs.
  it("refuses a withdrawn (tombstoned) item", async () => {
    const res = await createCompanion(makeDb({ item: { deletedAt: new Date() } }));
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe("source_unavailable");
  });

  it("refuses an item whose source deleted it", async () => {
    const res = await createCompanion(makeDb({ item: { sourceState: "DELETED" } }));
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe("source_unavailable");
  });

  it("refuses a draft (unpublished) item", async () => {
    const res = await createCompanion(makeDb({ item: { sourceState: "DRAFT" } }));
    expect(res.statusCode).toBe(422);
  });

  it("refuses a tombstoned course", async () => {
    const res = await createCompanion(makeDb({ course: { deletedAt: new Date() } }));
    expect(res.statusCode).toBe(422);
  });

  it("refuses a future-dated availability window at request time", async () => {
    const res = await createCompanion(
      makeDb({ item: { availableAt: new Date(Date.now() + 3600_000) } }),
    );
    expect(res.statusCode).toBe(422);
  });

  it("an explicitly REJECTED alignment cannot fall through to supplemental practice", async () => {
    const res = await createCompanion(makeDb({ alignment: { reviewStatus: "REJECTED" } }));
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe("source_unavailable");
  });

  it("an IGNORED alignment is an exclusion too", async () => {
    const res = await createCompanion(makeDb({ alignment: { reviewStatus: "IGNORED" } }));
    expect(res.statusCode).toBe(422);
  });

  it("a live assignment on a published item creates the companion", async () => {
    const res = await createCompanion(makeDb({}));
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.sourceContext.mode).toBe("authoritative");
    expect(body.sourceContext.subject).toBe("ela");
  });

  it("a PENDING alignment stays practicable as supplemental (not excluded)", async () => {
    const res = await createCompanion(makeDb({ alignment: { reviewStatus: "PENDING" } }));
    expect(res.statusCode).toBe(201);
    expect(res.json().sourceContext.mode).toBe("supplemental");
  });
});

describe("companion subject persistence (R08)", () => {
  it("persists the alignment's validated subject as detectedSubject — never topic text", async () => {
    const db = makeDb({});
    const res = await createCompanion(db);
    expect(res.statusCode).toBe(201);
    const assignmentInsert = db.inserts.find((i: any) => i.table === homeworkAssignments);
    expect(assignmentInsert).toBeDefined();
    expect(assignmentInsert!.values.detectedSubject).toBe("ELA");
    // The session row is created against the assignment.
    expect(db.inserts.some((i: any) => i.table === homeworkSessions)).toBe(true);
  });

  it("no alignment subject → detectedSubject stays honestly null", async () => {
    const db = makeDb({ alignment: { subject: null, reviewStatus: "PENDING" } });
    const res = await createCompanion(db);
    expect(res.statusCode).toBe(201);
    const assignmentInsert = db.inserts.find((i: any) => i.table === homeworkAssignments);
    expect(assignmentInsert!.values.detectedSubject).toBeNull();
  });
});


/**
 * HW-1 step 3: companion rows must be readable by every homework reader.
 * The two predicates below are the readers' field orders, copied verbatim:
 *   web  apps/web/src/components/learner/HomeworkSessionClient.tsx problemText()
 *   tutor-svc  src/routes/homework.ts normalizeHomeworkProblem()
 * Before HW-1 the rows were {id, prompt}, which neither reads, so the
 * learner saw "couldn't read any problems".
 */
const webProblemText = (p: any): string =>
  typeof p === "string" ? p : p.adapted || p.problem_text || p.original || p.text || "";
const tutorSvcProblemText = (p: any): string =>
  String(p.adapted || p.original || p.problem_text || p.text || p.prompt || "").trim();

describe("companion rows reach the problem list (HW-1 step 3)", () => {
  it("every stored and served row has the text every reader looks for", async () => {
    const db = makeDb({});
    const res = await createCompanion(db);
    expect(res.statusCode).toBe(201);
    const assignmentInsert = db.inserts.find((i: any) => i.table === homeworkAssignments);
    const stored = assignmentInsert!.values.adaptedProblems as any[];
    expect(stored.length).toBeGreaterThan(0);
    expect(webProblemText(stored[0])).toContain("Read pages 12-14");
    stored.forEach((row, index) => {
      expect(webProblemText(row).length).toBeGreaterThanOrEqual(3);
      expect(webProblemText(row)).toBe(row.prompt);
      expect(tutorSvcProblemText(row)).toBe(row.prompt);
      expect(row.number).toBe(index + 1);
      // Backwards compatibility: the legacy fields stay.
      expect(typeof row.id).toBe("string");
    });
    // The web list filters rows by problemText(): none may be dropped.
    expect(stored.filter((row) => webProblemText(row)).length).toBe(stored.length);
    // The session response carries the same readable rows.
    const served = res.json().problems as any[];
    expect(served.every((row) => webProblemText(row) || row.prompt)).toBe(true);
  });
});

describe("companion preparation requires a real artifact (B09)", () => {
  it("the created session carries REAL extracted problems, persisted and served", async () => {
    const db = makeDb({});
    const res = await createCompanion(db);
    expect(res.statusCode).toBe(201);
    const body = res.json();
    // The session the learner opens has actual problems from the item's text.
    expect(body.problems.length).toBeGreaterThan(0);
    expect(body.problems[0].prompt).toContain("Read pages 12-14");
    expect(body.problems[0].subject).toBe("ela");
    // And the durable assignment row records the same nonempty artifact —
    // the audited defect persisted empty extracted/adapted arrays.
    const assignmentInsert = db.inserts.find((i: any) => i.table === homeworkAssignments);
    expect((assignmentInsert!.values.extractedProblems as unknown[]).length).toBeGreaterThan(0);
    expect((assignmentInsert!.values.adaptedProblems as unknown[]).length).toBeGreaterThan(0);
  });

  it("an item with no extractable text is a specific recoverable state, not an empty workspace", async () => {
    const db = makeDb({ item: { description: null, alternateUrl: "https://classroom.google.com/x" } });
    const res = await createCompanion(db);
    expect(res.statusCode).toBe(422);
    const body = res.json();
    expect(body.error).toBe("preparation_unavailable");
    expect(body.reason).toBe("no_extractable_content");
    expect(body.alternateUrl).toBe("https://classroom.google.com/x");
    // Nothing half-created: no assignment/session rows were persisted.
    expect(db.inserts.length).toBe(0);
  });

  it("a repeat launch resumes the open companion session instead of creating a second one", async () => {
    const db = makeDb({});
    // The open-session probe finds an existing session for this source item.
    const openSession = {
      id: "sess-open-1",
      learnerId,
      tenantId,
      subject: "ela",
      stepState: { currentStep: "warmup", history: [] },
      events: [],
      problems: [{ id: "prob-1", prompt: "Existing problem" }],
      sourceContext: { itemId: ITEM_ID },
    };
    const origSelect = db.select.bind(db);
    db.select = (...args: unknown[]) => {
      const q = origSelect(...args);
      const origFrom = q.from.bind(q);
      q.from = (t: unknown) => {
        const chained = origFrom(t);
        if (t === homeworkSessions) {
          chained.limit = async () => [{ runtimeState: openSession }];
        }
        return chained;
      };
      return q;
    };
    const res = await createCompanion(db);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.resumed).toBe(true);
    expect(body.id).toBe("sess-open-1");
    // No second assignment/session identity was created.
    expect(db.inserts.some((i: any) => i.table === homeworkAssignments)).toBe(false);
  });
});

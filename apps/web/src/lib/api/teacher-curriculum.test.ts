/**
 * Teacher curriculum contract client (CONTRACT.md §1–§3, §6): what goes on
 * the wire, and that absent/unknown fields never adapt to a success value.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getCurriculumApplicationStatus,
  getObjectiveSource,
  getTeacherCurriculumDetail,
  parseVersionDetail,
  publishCurriculumRevision,
  revisionConflictOf,
  saveCurriculumContent,
  validateCurriculumRevision,
} from "./teacher-curriculum";

const REV = { id: "rev-7", number: 7, hash: "h7", savedAt: "2026-11-10T10:00:00.000Z" };
const VERSION = { id: "v1", title: "Grade 4 math", subject: "math", status: "NEEDS_REVIEW", versionNumber: 2 };
const UNIT = {
  id: "u1", termNumber: 1, orderIndex: 0, title: "Word problems", durationWeeks: 2, topics: [], vocabulary: [],
  pacingStart: null, pacingEnd: null, confidence: 0.9,
  objectives: [{ id: "o1", orderIndex: 0, text: "Solve multi-step problems", requirement: "required", cognitiveLevel: null, confidence: null, standards: [] }],
};

const fetchMock = vi.fn();
const respond = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { url: String(url), method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined };
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("version detail", () => {
  it("leaves every contract addition unset when the backend does not send it", () => {
    const detail = parseVersionDetail({ version: VERSION, units: [UNIT] });
    expect(detail?.revision).toBeNull();
    expect(detail?.validatedRevision).toBeNull();
    expect(detail?.source).toBeNull();
    expect(detail?.lineage).toBeNull();
    expect(detail?.readOnly).toBe(false);
    const objective = detail!.units[0].objectives[0];
    expect(objective.sourceAnchor).toBeUndefined();
    expect(objective.catalogueStatus).toBeUndefined();
    expect(objective.skillMatchStatus).toBeUndefined();
    expect(objective.teacherConstraints).toBeUndefined();
  });

  it("reads revision, source, anchors, statuses, constraints and lineage", async () => {
    fetchMock.mockResolvedValue(respond(200, {
      version: { ...VERSION, status: "PUBLISHED" },
      revision: REV,
      validatedRevision: 7,
      readOnly: true,
      source: { documentId: "d1", fileName: "plan.pdf", extraction: { status: "partial", origin: "ocr", coverage: { unitsRead: 3, unitsTotal: 5, unit: "page" }, omitted: [{ label: "Page 4", reason: "unreadable scan" }] } },
      lineage: { supersedesVersionId: "v0", supersededByVersionId: null, publishedAt: "2026-11-01T00:00:00Z", effectiveFrom: "2026-11-03", effectiveTo: null,
        assignments: [{ id: "a1", scopeType: "CLASSROOM", scopeId: "c1", scopeName: "4B", status: "ACTIVE", effectiveFrom: "2026-11-03", effectiveTo: null }] },
      units: [{ ...UNIT, termLabel: "Term 1", startDate: "2026-09-01", endDate: null,
        objectives: [{ ...UNIT.objectives[0], sourceAnchor: { label: "p.3 §2", page: 3, locator: "§2" }, catalogueStatus: "valid", skillMatchStatus: "needs_review", teacherConstraints: ["Use a number line", " "] }] }],
    }));
    const r = await getTeacherCurriculumDetail("v1");
    expect(lastCall().url).toContain("/api/bff/family/api/teacher/curriculum/versions/v1");
    expect(r.data?.revision).toEqual(REV);
    expect(r.data?.readOnly).toBe(true);
    expect(r.data?.source?.extraction.coverage).toEqual({ unitsRead: 3, unitsTotal: 5, unit: "page" });
    expect(r.data?.lineage?.assignments[0].scopeName).toBe("4B");
    const objective = r.data!.units[0].objectives[0];
    expect(objective.sourceAnchor).toEqual({ label: "p.3 §2", page: 3, locator: "§2" });
    expect(objective.catalogueStatus).toBe("valid");
    expect(objective.skillMatchStatus).toBe("needs_review");
    expect(objective.teacherConstraints).toEqual(["Use a number line"]);
    expect(r.data!.units[0].termLabel).toBe("Term 1");
  });
});

describe("save content", () => {
  it("PUTs title and units with expectedRevision and adapts the returned revision", async () => {
    fetchMock.mockResolvedValue(respond(200, { ok: true, revision: { ...REV, id: "rev-8", number: 8 }, validatedRevision: null, version: VERSION, units: [UNIT], standardsReopened: 1 }));
    const r = await saveCurriculumContent("v1", { expectedRevision: 7, title: "T", units: [] });
    const call = lastCall();
    expect(call.method).toBe("PUT");
    expect(call.url).toContain("/versions/v1/content");
    expect(call.body).toEqual({ expectedRevision: 7, title: "T", units: [] });
    expect(r.data?.revision.number).toBe(8);
    expect(r.data?.validatedRevision).toBeNull();
    expect(r.data?.units).toHaveLength(1);
  });

  it("does not acknowledge a 200 that names no revision", async () => {
    fetchMock.mockResolvedValue(respond(200, { ok: true, version: VERSION, units: [UNIT] }));
    const r = await saveCurriculumContent("v1", { expectedRevision: 7, units: [] });
    expect(r.status).toBe("success");
    expect(r.data).toBeNull();
  });

  it("surfaces a 409 revision_conflict with the stored content and diff", async () => {
    fetchMock.mockResolvedValue(respond(409, {
      error: "This draft was changed on another device.", code: "revision_conflict",
      currentRevision: { ...REV, id: "rev-9", number: 9 },
      diff: [{ path: "title", label: "Title", mine: "Mine", theirs: "Theirs" }],
      validatedRevision: 9,
      version: { ...VERSION, title: "Theirs" }, units: [UNIT],
    }));
    const r = await saveCurriculumContent("v1", { expectedRevision: 7, units: [] });
    const conflict = revisionConflictOf(r);
    expect(conflict?.currentRevision.number).toBe(9);
    expect(conflict?.message).toBe("This draft was changed on another device.");
    expect(conflict?.diff).toEqual([{ path: "title", label: "Title", mine: "Mine", theirs: "Theirs" }]);
    expect(conflict?.stored?.version.title).toBe("Theirs");
    expect(conflict?.stored?.validatedRevision).toBe(9);
  });

  it("does not treat other 409s as a revision conflict", async () => {
    fetchMock.mockResolvedValue(respond(409, { error: "A PUBLISHED version is immutable — publish a new version instead." }));
    const r = await saveCurriculumContent("v1", { expectedRevision: 7, units: [] });
    expect(r.status).toBe("error");
    expect(revisionConflictOf(r)).toBeNull();
  });
});

describe("validate and publish", () => {
  it("validates the given revision", async () => {
    fetchMock.mockResolvedValue(respond(200, { validated: 3, valid: 2, invalid: 1, catalogueAvailable: true, revision: REV, validatedRevision: 7 }));
    const r = await validateCurriculumRevision("v1", 7);
    expect(lastCall().body).toEqual({ expectedRevision: 7 });
    expect(r.data).toMatchObject({ valid: 2, invalid: 1, validatedRevision: 7 });
  });

  it("always sends expectedRevision on publish", async () => {
    fetchMock.mockResolvedValue(respond(200, { published: true, versionId: "v1", status: "SCHEDULED_ASSIGNMENTS", assignmentIds: ["a1"], effectiveFrom: "2026-12-01" }));
    const r = await publishCurriculumRevision("v1", { expectedRevision: 7, classroomId: "c1" });
    expect(lastCall().body).toEqual({ expectedRevision: 7, classroomId: "c1" });
    expect(r.data).toEqual({ versionId: "v1", status: "SCHEDULED_ASSIGNMENTS", assignmentIds: ["a1"], effectiveFrom: "2026-12-01" });
  });

  it("leaves an unnamed publish status empty instead of ACTIVE", async () => {
    fetchMock.mockResolvedValue(respond(200, { published: true, assignmentIds: [] }));
    const r = await publishCurriculumRevision("v1", { expectedRevision: 7 });
    expect(r.data?.status).toBe("");
  });
});

describe("objective source", () => {
  it("returns the excerpt as plain text, capped at 2000 characters", async () => {
    fetchMock.mockResolvedValue(respond(200, { anchor: { label: "p.3", page: 3, locator: null }, excerpt: "x".repeat(2500), source: null }));
    const r = await getObjectiveSource("v1", "o1");
    expect(lastCall().url).toContain("/versions/v1/objectives/o1/source");
    expect(r.kind).toBe("found");
    if (r.kind === "found") expect(r.value.excerpt).toHaveLength(2000);
  });

  it("tells a recorded 'no anchor' apart from any other 404", async () => {
    fetchMock.mockResolvedValue(respond(404, { code: "no_source_anchor" }));
    expect(await getObjectiveSource("v1", "o1")).toEqual({ kind: "no_anchor" });
    fetchMock.mockResolvedValue(respond(404, { error: "unreadable", code: "source_text_unavailable", anchor: { label: "p.3" } }));
    expect(await getObjectiveSource("v1", "o1")).toEqual({ kind: "text_unavailable" });
    fetchMock.mockResolvedValue(respond(404, { error: "Version not found" }));
    expect(await getObjectiveSource("v1", "o1")).toEqual({ kind: "error", ref: "AIVO-SVC-404" });
  });
});

describe("application status", () => {
  it("keeps an unrecognised pacing status as sent and fills nothing in", async () => {
    fetchMock.mockResolvedValue(respond(200, { versionId: "v1", pacing: { status: "reconciling", receiptId: null, appliedAt: null }, scopes: [{ scopeType: "CLASSROOM", scopeId: "c1", status: "pending", receiptId: null }] }));
    const r = await getCurriculumApplicationStatus("v1");
    expect(r.data?.pacing.status).toBe("reconciling");
    expect(r.data?.scopes[0].status).toBe("pending");
  });

  it("adapts a body without pacing to null rather than 'applied'", async () => {
    fetchMock.mockResolvedValue(respond(200, { versionId: "v1" }));
    const r = await getCurriculumApplicationStatus("v1");
    expect(r.data).toBeNull();
  });
});

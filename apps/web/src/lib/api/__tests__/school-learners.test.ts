import { describe, expect, it, vi, beforeEach } from "vitest";
import { listSchoolLearners, readSchoolLearnerPlan, EMPTY_LEARNER_QUERY } from "../school-learners";

vi.mock("@/lib/api", () => ({ fetchSchoolLearnerPage: vi.fn(), getLearnerPlan: vi.fn() }));
import { fetchSchoolLearnerPage, getLearnerPlan } from "@/lib/api";

const mocked = vi.mocked(fetchSchoolLearnerPage);
beforeEach(() => {
  mocked.mockReset();
  vi.mocked(getLearnerPlan).mockReset();
});

/** DISTINCT ids: a campus is never a tenant (school-scope canonicalization). */
const CAMPUS = "bbbb0000-1111-4222-8333-00000000c3d4";

const WIRE_ROWS = [
  { id: "MG-03996", userId: "u1", name: "Imani B.", gradeLevel: "4", schoolId: CAMPUS, enrollment: null, baseline: "complete" },
  { id: "MG-04123", userId: "u2", name: "Jonas W.", gradeLevel: "2", schoolId: CAMPUS, enrollment: null, baseline: "notStarted" },
];

function wirePage(over: Partial<Record<string, unknown>> = {}) {
  return {
    status: "success" as const,
    data: {
      rows: WIRE_ROWS,
      total: 2,
      asOf: "2026-08-26T00:00:00.000Z",
      nextCursor: null,
      prevCursor: null,
      serverSearched: true,
      missingSources: ["enrollment"],
      hiddenColumns: [],
      ...over,
    },
  };
}

describe("listSchoolLearners (client directory adapter over contract C-1)", () => {
  it("reports the failed dependency instead of an empty page", async () => {
    mocked.mockResolvedValue({ status: "error" } as never);
    const read = await listSchoolLearners(CAMPUS, EMPTY_LEARNER_QUERY);
    // The defect being prevented: a failed read rendering as "no learners".
    expect(read.status).toBe("unavailable");
    if (read.status === "unavailable") expect(read.dependency).toContain("/api/school/learners");
  });

  it("passes search, sort, view and pageSize to the SERVER and reports serverSearched", async () => {
    mocked.mockResolvedValue(wirePage({ rows: [WIRE_ROWS[0]], total: 1 }) as never);
    const read = await listSchoolLearners(CAMPUS, {
      ...EMPTY_LEARNER_QUERY,
      search: "imani",
      view: "needsBaseline",
      sort: { key: "gradeLevel", dir: "desc" },
    });
    expect(mocked).toHaveBeenCalledWith(CAMPUS, {
      q: "imani",
      limit: 50,
      cursor: undefined,
      sort: "gradeLevel",
      dir: "desc",
      view: "needsBaseline",
    });
    if (read.status !== "success") throw new Error("expected success");
    // The narrowing ran in SQL — the UI never claims a browser search was
    // authoritative.
    expect(read.data.serverSearched).toBe(true);
    expect(read.data.rows.map((r) => r.id)).toEqual(["MG-03996"]);
  });

  it("serves baseline truthfully and never invents enrollment", async () => {
    mocked.mockResolvedValue(wirePage() as never);
    const read = await listSchoolLearners(CAMPUS, EMPTY_LEARNER_QUERY);
    if (read.status !== "success") throw new Error("expected success");
    expect(read.data.rows[0].baseline).toBe("complete");
    expect(read.data.rows[1].baseline).toBe("notStarted");
    for (const row of read.data.rows) expect(row.enrollment).toBeNull();
    expect(read.data.missingSources).toContain("enrollment");
  });

  it("retains a directory seat refusal without treating the offered tier as assigned coverage", async () => {
    mocked.mockResolvedValue(wirePage({ rows: [{ ...WIRE_ROWS[0], seat: { assigned: false, planId: "enterprise" } }] }) as never);
    const read = await listSchoolLearners(CAMPUS, EMPTY_LEARNER_QUERY);
    if (read.status !== "success") throw new Error("expected success");
    expect(read.data.rows[0].seat).toEqual({ assigned: false, planId: null });
  });

  it("encodes page N as the offset cursor the C-1 endpoint understands", async () => {
    mocked.mockResolvedValue(wirePage({ total: 500 }) as never);
    await listSchoolLearners(CAMPUS, { ...EMPTY_LEARNER_QUERY, page: 3 });
    const call = mocked.mock.calls[0][1];
    expect(call.cursor).toBeDefined();
    const decoded = JSON.parse(
      Buffer.from(String(call.cursor).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"),
    );
    // Page 3 at pageSize 50 starts at offset 100.
    expect(decoded).toEqual({ o: 100 });
  });

  it("clamps an out-of-range page to the real last page with one bounded re-read", async () => {
    // Page 99 answers empty with a 120-row total; the adapter re-reads the
    // real last page instead of rendering nothing.
    mocked
      .mockResolvedValueOnce(wirePage({ rows: [], total: 120 }) as never)
      .mockResolvedValueOnce(wirePage({ rows: WIRE_ROWS, total: 120 }) as never);
    const read = await listSchoolLearners(CAMPUS, { ...EMPTY_LEARNER_QUERY, page: 99 });
    if (read.status !== "success") throw new Error("expected success");
    expect(read.data.page).toBe(3); // ceil(120 / 50)
    expect(read.data.pageCount).toBe(3);
    expect(read.data.rows).toHaveLength(2);
    expect(mocked).toHaveBeenCalledTimes(2);
  });

  it("computes pageCount from the server total", async () => {
    mocked.mockResolvedValue(wirePage({ total: 10_000 }) as never);
    const read = await listSchoolLearners(CAMPUS, EMPTY_LEARNER_QUERY);
    if (read.status !== "success") throw new Error("expected success");
    expect(read.data.total).toBe(10_000);
    expect(read.data.pageCount).toBe(200);
  });
});

describe("school directory plan read", () => {
  const row = { ...WIRE_ROWS[0], baseline: "complete" as const };
  const signal = new AbortController().signal;

  it("uses the real learner's assigned contract and preserves a contracted Premium tier", async () => {
    vi.mocked(getLearnerPlan).mockResolvedValue({
      status: "success",
      data: { learnerId: row.id, source: "assignment", planId: "premium", sponsorshipType: "enterprise", sponsor: { contractId: "contract-1" } },
    } as never);
    expect(await readSchoolLearnerPlan(row, signal)).toEqual({ planId: "premium", seatAssigned: true });
    expect(getLearnerPlan).toHaveBeenCalledWith(row.id, { requireBillingService: true, signal });
  });

  it("warns for a confirmed lack of coverage and keeps an unavailable read unknown", async () => {
    vi.mocked(getLearnerPlan)
      .mockResolvedValueOnce({ status: "success", data: { learnerId: row.id, source: "none", planId: "free", sponsorshipType: "free" } } as never)
      .mockResolvedValueOnce({ status: "error" })
      .mockResolvedValueOnce({ status: "success", data: { learnerId: "someone-else", planId: "enterprise" } } as never);
    expect(await readSchoolLearnerPlan(row, signal)).toEqual({ planId: "free", seatAssigned: false });
    expect(await readSchoolLearnerPlan(row, signal)).toBeNull();
    expect(await readSchoolLearnerPlan(row, signal)).toBeNull();
  });
});

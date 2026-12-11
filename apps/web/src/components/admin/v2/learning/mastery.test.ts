import { describe, it, expect, vi, beforeEach } from "vitest";
import { projectMastery } from "./mastery";
import { readMastery } from "./readMastery";
import { learningCopy } from "./labels";

const deps = vi.hoisted(() => ({
  session: vi.fn(),
  scope: vi.fn(),
  read: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getSession: deps.session }));
vi.mock("@/lib/admin/school-scope", () => ({
  resolveSchoolPageScope: deps.scope,
}));
vi.mock("@/lib/admin-dashboard/sources/server", () => ({
  readService: deps.read,
}));

const district = { tenantId: "org", schoolId: null };
const school = { tenantId: "org", schoolId: "campus" };
const generatedAt = "2026-04-04T10:00:00Z";
const row = {
  ...school,
  day: "2026-04-04",
  subjectKey: "all",
  generatedAt,
  freshness: "fresh",
  learnersTotal: 60,
  independentMastery: 32,
  supportedMastery: 0,
  suppressedCells: [],
};
const response = {
  tenantId: "org",
  smallCellThreshold: 10,
  generatedAt,
  freshness: "fresh",
  rows: [row],
};
const names = { schools: [{ id: "campus", name: "North" }] };
describe("Mastery read projection", () => {
  it("uses the latest all-subject counts only, preserving an observed zero", () => {
    const view = projectMastery(
      district,
      {
        ...response,
        rows: [
          row,
          { ...row, schoolId: null },
          { ...row, subjectKey: "other" },
          { ...row, day: "2026-04-03" },
        ],
      },
      names,
    );
    expect(view).toEqual({
      state: "ready",
      generatedAt,
      partial: false,
      delayed: false,
      rows: [
        { label: "North", independent: 32, supported: 0 },
        { label: null, independent: 32, supported: 0 },
      ],
    });
  });
  it("never exposes unlabelled campus identifiers when the directory failed", () => {
    const result = projectMastery(district, {
      ...response,
      rows: [row, { ...row, schoolId: null }],
    });
    expect(result).toMatchObject({
      partial: true,
      rows: [{ label: null, independent: 32, supported: 0 }],
    });
    expect(JSON.stringify(result)).not.toContain("campus");
  });
  it("withholds suppressed cells even if the service accidentally includes numbers", () => {
    expect(
      projectMastery(school, {
        ...response,
        rows: [{ ...row, suppressedCells: ["independentMastery"] }],
      }),
    ).toMatchObject({ rows: [{ independent: "suppressed", supported: 0 }] });
    expect(
      projectMastery(school, {
        ...response,
        rows: [{ ...row, learnersTotal: 9 }],
      }),
    ).toMatchObject({
      rows: [{ independent: "suppressed", supported: "suppressed" }],
    });
  });
  it.each([null, -2, undefined, 1.2, "0", 61])(
    "does not coerce malformed counts (%s) to zero",
    (bad) => {
      expect(
        projectMastery(school, {
          ...response,
          freshness: "delayed",
          rows: [{ ...row, supportedMastery: bad }],
        }),
      ).toMatchObject({
        partial: true,
        delayed: true,
        rows: [{ independent: 32, supported: "unavailable" }],
      });
    },
  );
  it("distinguishes an empty snapshot from a missing or incomplete snapshot", () => {
    expect(
      projectMastery(school, {
        ...response,
        generatedAt: null,
        freshness: "unavailable",
        rows: [],
      }),
    ).toEqual({ state: "empty" });
    for (const body of [
      null,
      {},
      { ...response, rows: [] },
      { ...response, rows: [row, row] },
      { ...response, rows: [{ ...row, freshness: "incomplete" }] },
    ])
      expect(projectMastery(school, body)).toEqual({ state: "unavailable" });
  });
  it.each([
    { ...response, tenantId: "other" },
    { ...response, rows: [{ ...row, tenantId: "other" }] },
    { ...response, rows: [{ ...row, schoolId: null }] },
    { ...response, rows: [{ ...row, schoolId: "B" }] },
  ])("denies foreign or broader scope", (body) => {
    expect(projectMastery(school, body)).toEqual({
      state: "permission_limited",
    });
  });
  it.each("en es fr de pt ar hi zh ja ko".split(" "))(
    "includes localized states and definitions in %s",
    (locale) => {
      const labels = learningCopy(locale);
      expect(Object.keys(labels)).toEqual(Object.keys(learningCopy("en")));
      expect(
        Object.values(labels).every((value) => value.trim().length > 0),
      ).toBe(true);
      if (locale !== "en")
        expect(labels.explain).not.toEqual(learningCopy("en").explain);
    },
  );
});
describe("Learning authorization", () => {
  beforeEach(() => vi.resetAllMocks());
  it.each(["teacher", "sped_lead", "platform_admin", "parent", "learner"])(
    "prevents reads for %s",
    async (role) => {
      expect(await readMastery(role)).toEqual({ state: "permission_limited" });
      expect(deps.read).not.toHaveBeenCalled();
    },
  );
  it("rejects role mismatches and out-of-scope campus requests before transport", async () => {
    deps.session.mockResolvedValue({ role: "school_admin", tenantId: "org" });
    deps.scope.mockResolvedValue({
      session: { role: "school_admin", tenantId: "org" },
      schoolId: null,
      denial: { reason: "unassigned" },
    });
    expect(await readMastery("district_admin")).toEqual({
      state: "permission_limited",
    });
    expect(await readMastery("school_admin", "other")).toEqual({
      state: "permission_limited",
    });
    expect(deps.read).not.toHaveBeenCalled();
  });
  it("passes one verified campus to the owner, never opens district directory", async () => {
    const session = { role: "school_admin", tenantId: "org" };
    deps.scope.mockResolvedValue({ session, schoolId: "campus", denial: null });
    deps.read.mockResolvedValue({ kind: "ok", body: response });
    expect(await readMastery("school_admin", "campus")).toMatchObject({
      state: "ready",
    });
    expect(deps.read).toHaveBeenCalledTimes(1);
    expect(deps.read).toHaveBeenCalledWith(
      "admin",
      "/api/admin-svc/district/current/adaptive-daily?days=30&schoolId=campus",
      session,
    );
  });
  it.each(["unavailable", "permission_limited", "not_configured"])(
    "preserves owner state %s",
    async (state) => {
      deps.session.mockResolvedValue({
        role: "district_admin",
        tenantId: "org",
      });
      deps.read.mockResolvedValue({ kind: "failed", state });
      expect(await readMastery("district_admin")).toEqual({ state });
    },
  );
});

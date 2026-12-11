import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionData } from "@/lib/auth/session";
import { readDirectory, staffScope } from "./read-directory";

const service = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-dashboard/sources/server", () => ({ readService: service }));

const user = {
  tenantId: "organization",
  userId: "principal",
  role: "school_admin",
  schoolId: "first",
  availableSchoolIds: ["first", "second"],
} satisfies SessionData;
const district = {
  tenantId: "organization",
  userId: "admin",
  role: "district_admin",
} satisfies SessionData;
const page = { search: "", cursor: null, page: 1 };
const readAt = "2026-12-01T10:00:00Z";
const campus = {
  school: { id: "second" },
  rows: [],
  total: 0,
  offset: 0,
  serverSearched: true,
  readAt,
  state: "empty",
  nextCursor: null,
  prevCursor: null,
};
const schoolScope = staffScope(user, user.role, "second")!;
const districtScope = staffScope(district, district.role)!;
const staff = { name: "Example", email: null, lastLoginAt: null, id: "member", mfaEnrolled: true };

describe("People staff reads", () => {
  beforeEach(() => {
    service.mockReset();
  });
  it("requires a staff role and the canonical grant, including explicit revocation", () => {
    expect(staffScope(user, user.role, "outside")).toBeNull();
    expect(staffScope(user, "district_admin")).toBeNull();
    expect(staffScope({ ...user, permissions: [] }, user.role)).toBeNull();
    expect(staffScope({ ...user, permissions: ["*"] }, user.role)).toBeNull();
    expect(
      staffScope({ ...user, role: "sped_lead", permissions: ["staff:read"] }, "sped_lead"),
    ).toBeNull();
    expect(staffScope({ ...user, role: "platform_admin" }, "platform_admin")).toBeNull();
    expect(staffScope({ ...district, tenantId: undefined }, district.role)).toBeNull();
    expect(staffScope(district, district.role)).toBeTruthy();
  });
  it("rechecks tenant, actor, campus, impersonation and grant on every page", async () => {
    for (const change of [
      { userId: "other" },
      { tenantId: "other" },
      { availableSchoolIds: ["first"] },
      { impSessionId: "changed" },
      { permissions: [] },
    ]) {
      await expect(readDirectory({ ...user, ...change }, schoolScope, page)).resolves.toEqual({
        state: "permission_limited",
      });
    }
    expect(service).not.toHaveBeenCalled();
  });
  it("requests a bounded page from the assigned campus and strips unneeded fields", async () => {
    service.mockResolvedValue({
      kind: "ok",
      body: {
        ...campus,
        state: "ready",
        total: 1,
        rows: [{ ...staff, deactivatedAt: null }],
        pendingInvites: [{ email: "private@example.invalid" }],
      },
    });
    const response = await readDirectory(user, schoolScope, { ...page, search: "A&B" });
    expect(service).toHaveBeenCalledWith(
      "identity",
      "/api/school/teachers?schoolId=second&limit=25&q=A%26B",
      user,
    );
    expect(response).toEqual({
      state: "ready",
      readAt,
      total: 1,
      pageCount: 1,
      next: null,
      previous: null,
      rows: [{ name: "Example", email: null, lastLoginAt: null, id: "member", active: true }],
    });
  });
  it("keeps school cursor paging within the server-confirmed range", async () => {
    const body = {
      ...campus,
      state: "ready",
      total: 26,
      offset: 25,
      prevCursor: "before",
      rows: [{ ...staff, deactivatedAt: readAt }],
    };
    const next = { search: "", cursor: "after", page: 2 };
    service.mockResolvedValue({ kind: "ok", body });
    expect(await readDirectory(user, schoolScope, next)).toMatchObject({
      state: "ready",
      pageCount: 2,
      previous: { page: 1, cursor: null },
      next: null,
      rows: [{ active: false }],
    });
    expect(service).toHaveBeenCalledWith(
      "identity",
      "/api/school/teachers?schoolId=second&limit=25&cursor=after",
      user,
    );
    service.mockResolvedValue({ kind: "ok", body: { ...body, offset: 0 } });
    expect(await readDirectory(user, schoolScope, next)).toEqual({ state: "unavailable" });
  });
  it("rejects a response for another school", async () => {
    service.mockResolvedValue({ kind: "ok", body: { ...campus, school: { id: "first" } } });
    expect(await readDirectory(user, schoolScope, page)).toEqual({ state: "permission_limited" });
  });
  it("does not treat a failed, truncated or missing list as a zero", async () => {
    for (const state of ["unavailable", "permission_limited", "not_configured"]) {
      service.mockResolvedValue({ kind: "failed", state });
      expect(await readDirectory(user, schoolScope, page)).toEqual({ state });
    }
    for (const body of [
      null,
      {},
      { ...campus, total: 3, state: "ready" },
      { ...campus, rows: undefined },
      { ...campus, readAt: "invalid" },
    ]) {
      service.mockResolvedValue({ kind: "ok", body });
      expect(await readDirectory(user, schoolScope, page)).toEqual({ state: "unavailable" });
    }
    service.mockResolvedValue({ kind: "ok", body: campus });
    expect(await readDirectory(user, schoolScope, page)).toMatchObject({ state: "empty", total: 0 });
  });
  it("rejects injected scope and invalid pagination before a service call", async () => {
    for (const input of [
      { ...page, campus: "first" },
      { ...page, page: -1 },
      { ...page, cursor: "bad&school=first" },
      { ...page, search: "x".repeat(121) },
    ]) {
      expect(await readDirectory(user, schoolScope, input)).toEqual({ state: "unavailable" });
    }
    expect(service).not.toHaveBeenCalled();
  });
  it("honors district search and service totals without requesting school data", async () => {
    service.mockResolvedValue({
      kind: "ok",
      body: {
        state: "ready",
        readAt,
        page: 2,
        pageSize: 25,
        total: 26,
        staff: [staff],
        status: "active",
      },
    });
    expect(
      await readDirectory(district, districtScope, { ...page, page: 2, search: "X Y" }),
    ).toMatchObject({
      state: "ready",
      total: 26,
      pageCount: 2,
      next: null,
      previous: { ...page, search: "X Y" },
    });
    expect(service).toHaveBeenCalledWith(
      "identity",
      "/api/district/staff?page=2&pageSize=25&search=X+Y",
      district,
    );
  });
});

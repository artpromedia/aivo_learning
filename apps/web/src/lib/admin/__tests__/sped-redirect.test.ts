/**
 * Legacy `/admin/school/sped/*` → canonical `/admin/school/[schoolId]/sped`
 * 308 redirects (design handoff 2026-09, S15; red-team P1-11): the campus
 * comes from the verified session (a durable `?school=` wins), every other
 * filter and the hash survive, sections map to canonical tabs, and an
 * unresolvable campus lands on /admin — never a guessed school.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const getSession = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSession: (...a: unknown[]) => getSession(...a) }));

import { legacySchoolSpedRedirect, resolveLegacySchoolSpedTarget } from "../sped-redirect";

const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const T = "33333333-3333-4333-8333-333333333333";

beforeEach(() => getSession.mockReset());

describe("legacySchoolSpedRedirect", () => {
  it("308s to the canonical workspace for the session's primary campus, mapping the section to a tab and keeping filters + hash", async () => {
    getSession.mockResolvedValue({ userId: "u", role: "sped_lead", tenantId: T, schoolId: S1, availableSchoolIds: [S1, S2] });
    const req = new NextRequest(`https://app.test/admin/school/sped/reviews?due=30d&sort=date#row-9`);
    const res = await legacySchoolSpedRedirect(req, "reviews");
    expect(res.status).toBe(308);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe(`/admin/school/${S1}/sped`);
    expect(loc.searchParams.get("tab")).toBe("deadlines");
    expect(loc.searchParams.get("due")).toBe("30d");
    expect(loc.searchParams.get("sort")).toBe("date");
    expect(loc.hash).toBe("#row-9");
  });

  it("honours a requested ?school= only when it is one of the session's durable assignments", async () => {
    getSession.mockResolvedValue({ userId: "u", role: "school_admin", tenantId: T, schoolId: S1, availableSchoolIds: [S1, S2] });
    const ok = await legacySchoolSpedRedirect(new NextRequest(`https://app.test/admin/school/sped/caseload?school=${S2}`), "caseload");
    expect(new URL(ok.headers.get("location")!).pathname).toBe(`/admin/school/${S2}/sped`);
    expect(new URL(ok.headers.get("location")!).searchParams.get("tab")).toBe("caseload");

    const foreign = await legacySchoolSpedRedirect(new NextRequest(`https://app.test/admin/school/sped?school=44444444-4444-4444-8444-444444444444`), "overview");
    expect(foreign.status).toBe(308);
    expect(new URL(foreign.headers.get("location")!).pathname).toBe("/admin");
  });

  it("sends an unauthenticated visitor to /signin", async () => {
    getSession.mockResolvedValue(null);
    const res = await legacySchoolSpedRedirect(new NextRequest("https://app.test/admin/school/sped"), "overview");
    expect(res.status).toBe(308);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/signin");
  });
});

describe("resolveLegacySchoolSpedTarget (the page form's pure resolver)", () => {
  it("resolves the same target the handler redirects to, from App Router searchParams", () => {
    const session = { userId: "u", role: "sped_lead", tenantId: T, schoolId: S1, availableSchoolIds: [S1, S2] };
    const target = resolveLegacySchoolSpedTarget(session, "caseload", { due: "30d", school: S2, tags: ["a", "b"] });
    const url = new URL(target, "https://app.test");
    expect(url.pathname).toBe(`/admin/school/${S2}/sped`);
    expect(url.searchParams.get("tab")).toBe("caseload");
    expect(url.searchParams.get("due")).toBe("30d");
    expect(url.searchParams.getAll("tags")).toEqual(["a", "b"]);
    expect(url.searchParams.has("school")).toBe(false);
  });

  it("never guesses a campus: unauthenticated → /signin, no durable assignment → /admin", () => {
    expect(resolveLegacySchoolSpedTarget(null, "overview", {})).toBe("/signin");
    // A requested campus outside the session's durable assignments never resolves.
    expect(resolveLegacySchoolSpedTarget({ tenantId: T, schoolId: S1, availableSchoolIds: [S1] }, "overview", { school: S2 })).toBe("/admin");
  });
});

/**
 * `/staff/school` + `/staff/district` — the two W4 role-home routes shipped
 * as TESTED REDIRECT aliases onto the canonical admin console destinations
 * (route-migration-map.md Phase 7 addendum; same pattern as /learner/home).
 *
 *   /staff/school   → /admin/school/{schoolId}/sped   (schoolId claim first,
 *                     then the SCHOOL_ADMIN/SPED_LEAD tenant-is-school
 *                     convention; /admin when neither; /signin signed out)
 *   /staff/district → /admin/district/sped            (unconditional)
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import type { SessionData } from "@/lib/auth/session";

class RedirectSignal extends Error {
  constructor(public readonly target: string) {
    super(`redirect:${target}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (target: string): never => {
    throw new RedirectSignal(target);
  },
}));

const getSession = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  getSession: (...a: unknown[]) => getSession(...a),
}));

import { GET as schoolGET } from "../route";
import { GET as districtGET } from "../../district/route";

async function target(fn: () => Promise<never> | never): Promise<string> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof RedirectSignal) return e.target;
    throw e;
  }
  throw new Error("handler returned without redirecting");
}

beforeEach(() => {
  getSession.mockReset();
});

describe("/staff/school redirect alias", () => {
  it("uses the identity token's schoolId claim first", async () => {
    getSession.mockResolvedValue({ userId: "u1", role: "sped_lead", schoolId: "sch-42", tenantId: "tenant-1" } as SessionData);
    expect(await target(schoolGET)).toBe("/admin/school/sch-42/sped");
  });

  it("falls back to the tenant-is-school convention for school-scoped admins", async () => {
    getSession.mockResolvedValue({ userId: "u1", role: "school_admin", tenantId: "tenant-demo" } as SessionData);
    expect(await target(schoolGET)).toBe("/admin/school/tenant-demo/sped");
  });

  it("lands on the role-switched console home when no school can be resolved — never guesses a school", async () => {
    getSession.mockResolvedValue({ userId: "u1", role: "sped_lead" } as SessionData);
    expect(await target(schoolGET)).toBe("/admin");
  });

  it("sends the signed-out to /signin", async () => {
    getSession.mockResolvedValue(null);
    expect(await target(schoolGET)).toBe("/signin");
  });
});

describe("/staff/district redirect alias", () => {
  it("redirects to the canonical district SPED command center", async () => {
    expect(await target(districtGET as unknown as () => never)).toBe("/admin/district/sped");
  });
});

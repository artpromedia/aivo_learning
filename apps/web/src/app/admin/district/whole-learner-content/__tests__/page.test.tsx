import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

const notFound = vi.hoisted(() => vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }));
vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@/components/admin/whole-learner/WholeLearnerPolicyAdmin", () => ({ WholeLearnerPolicyAdmin: () => null }));

import WholeLearnerContentPage from "../page";
import { coreMiddleware } from "@/middleware";
import { NAV, adminNavGroups } from "@/components/shell/nav-config";
import { WHOLE_LEARNER_POLICY_API_SHIPPED } from "@/lib/api/whole-learner-policy-shipped";

const ROUTE = "/admin/district/whole-learner-content";

describe("whole-learner district console before SEC-4 ships", () => {
  it("is not shipped yet", () => {
    expect(WHOLE_LEARNER_POLICY_API_SHIPPED).toBe(false);
  });

  it("the route 404s", () => {
    expect(() => WholeLearnerContentPage()).toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  it("the district admin menu has no entry for it", () => {
    expect(Object.values(NAV).flat().map((item) => item.href)).not.toContain(ROUTE);
    const grouped = adminNavGroups("district_admin").flatMap((group) => group.items.map((item) => item.href));
    expect(grouped).not.toContain(ROUTE);
  });

  it.each([ROUTE, `${ROUTE}/history`, `/es${ROUTE}`])("middleware answers %s with a real 404 status", (pathname) => {
    const response = coreMiddleware(new NextRequest(`http://localhost${pathname}`));
    expect(response.status).toBe(404);
  });

  it("middleware leaves neighbouring district routes alone", () => {
    const response = coreMiddleware(new NextRequest("http://localhost/admin/district/corrections"));
    expect(response.status).not.toBe(404);
  });
});

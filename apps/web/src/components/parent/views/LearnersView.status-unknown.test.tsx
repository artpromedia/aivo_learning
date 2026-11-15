// @vitest-environment jsdom
/**
 * D12 (owner accepted the recommended default on 2026-11-15): a learner whose
 * setup no service answered for has status `unknown`, and the roster screens
 * render no status badge for it — never "Assessment needed", "Active
 * learning" or "Inactive". Known statuses keep their badge.
 */
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Learner } from "@/lib/contracts/types";
import { adaptLearners } from "@/lib/api/wire/family";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

let roster: Learner[] = [];
vi.mock("../ParentLearnerContext", () => ({
  useParentLearners: () => ({
    status: "success",
    learners: roster,
    activeLearner: roster[0],
    activeLearnerId: roster[0]?.id,
    setActiveLearnerId: () => {},
    reload: () => {},
  }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }), usePathname: () => "/parent/learners" }));

import { LearnersView } from "./LearnersView";

const learner = (over: Partial<Learner>): Learner => ({
  id: "l-1", firstName: "Maya", lastName: "Okoro", age: 9, gradeBand: "3-5", functioningLevel: 2,
  status: "active", streakDays: 0, hasIep: false, guardianIds: ["parent-1"],
  ...over,
});

let view: IntlRender | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("D12: roster status unknown", () => {
  it("LearnersView renders no badge for an unknown status", async () => {
    roster = [learner({ id: "l-unknown", status: "unknown" })];
    view = await renderWithIntl(<LearnersView />);
    expect(view.container.querySelector('[data-testid="learner-status-badge"]')).toBeNull();
    const text = view.container.textContent ?? "";
    expect(text).not.toMatch(/Assessment needed|Active learning/i);
    expect(view.intlErrors).toEqual([]);
  });

  it("LearnersView keeps the badge for known statuses", async () => {
    roster = [learner({ id: "l-active", status: "active" }), learner({ id: "l-setup", status: "setup_needed" })];
    view = await renderWithIntl(<LearnersView />);
    expect(view.container.querySelectorAll('[data-testid="learner-status-badge"]')).toHaveLength(2);
  });

  it("the client roster mapper says unknown, never active, for a feed that carries no status", () => {
    const [l] = adaptLearners({ activities: [], learners: [{ id: "f-1", name: "Noor Hill" }] }, "parent-1");
    expect(l.status).toBe("unknown");
  });
});

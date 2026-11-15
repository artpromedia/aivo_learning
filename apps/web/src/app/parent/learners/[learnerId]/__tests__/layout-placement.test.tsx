// @vitest-environment jsdom
/**
 * The learner profile header says an unknown age or grade as unknown.
 *
 * The header printed `learner.age` and `learner.gradeBand` through
 * "Age {age} · Grade {grade} · …" whatever they held, so a learner with no
 * date of birth on file (the family-svc detail read answers `age: 0`) read
 * "Age 0". It is one of the five parent surfaces that now ask
 * lib/family/learner-placement-text for the wording when either value is not
 * known, and the only one that composes the streak after it.
 *
 * Rendered through the real server component with the real English catalog;
 * the session, the access decision and the client tab bar are stubbed.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTranslator } from "next-intl";
import type { Learner } from "@/lib/contracts/types";
import enMessages from "../../../../../../messages/en.json";

let learner: Learner | null = null;
let allowed = true;

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: enMessages as never, namespace: namespace as never }),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => ({ id: "parent-1", tenantId: "tenant-1" }) }));
const accessCalls: unknown[][] = [];
vi.mock("@/server/services/family/access", () => ({
  resolveParentLearnerAccess: async (...args: unknown[]) => {
    accessCalls.push(args);
    return { allowed, learner };
  },
}));
vi.mock("@/components/parent/learner-profile/LearnerTabs", () => ({ LearnerTabs: () => <nav data-testid="tabs" /> }));

import LearnerProfileLayout from "../layout";

const record = (over: Partial<Learner>): Learner => ({
  id: "L1", firstName: "Maya", lastName: "Okoro", age: 9, gradeBand: "3-5", functioningLevel: 1,
  status: "active", streakDays: 4, hasIep: false, guardianIds: ["parent-1"],
  ...over,
});

async function header(): Promise<{ meta: string; html: string }> {
  const html = renderToStaticMarkup(
    await LearnerProfileLayout({ children: <div />, params: Promise.resolve({ learnerId: "L1" }) }),
  );
  const doc = new DOMParser().parseFromString(html, "text/html");
  return { meta: doc.querySelector('[data-testid="learner-profile-meta"]')?.textContent ?? "", html };
}

beforeEach(() => {
  accessCalls.length = 0;
  allowed = true;
  learner = record({});
});

describe("learner profile header: age and grade", () => {
  it("keeps the profile's own sentence when both are known", async () => {
    const { meta } = await header();
    expect(meta).toContain("Age 9 · Grade 3-5 · 4-day streak");
  });

  it("says a missing age as not provided, keeps the grade without doubling its label, and still shows the streak", async () => {
    // The family-svc detail read: no date of birth on file, the grade as "Grade 4".
    learner = record({ age: 0, gradeBand: "Grade 4" });
    const { meta, html } = await header();
    expect(meta).toBe("Age not provided · Grade 4 · 4-day streak");
    expect(html).not.toMatch(/Age 0\b/);
    expect(html).not.toContain("Grade Grade");
  });

  it("says a placement that could not be read as not available, never as an age of 0 or an empty grade", async () => {
    learner = record({ age: 0, gradeBand: "", placementUnavailable: true });
    const { meta, html } = await header();
    expect(meta).toBe("Age and grade not available right now · 4-day streak");
    expect(html).not.toMatch(/Age 0\b/);
  });

  it("does not double the grade label when the read already carries it (C6)", async () => {
    // The family-svc detail read answers the grade as "Grade 4" with a known age.
    learner = record({ age: 9, gradeBand: "Grade 4" });
    const { meta, html } = await header();
    expect(meta).toContain("Age 9 · Grade 4 · 4-day streak");
    expect(html).not.toContain("Grade Grade");
  });

  it("asks for the placement to be read back from identity-svc, so a child-settings save shows at once (C6)", async () => {
    await header();
    expect(accessCalls).toEqual([[expect.objectContaining({ id: "parent-1" }), "L1", { refreshPlacement: true }]]);
  });

  it("states the age alone when there is no grade band", async () => {
    learner = record({ age: 8, gradeBand: "" });
    const { meta } = await header();
    expect(meta).toBe("Age 8 · 4-day streak");
  });

  it("still refuses a learner the actor may not read", async () => {
    allowed = false;
    const { meta, html } = await header();
    expect(meta).toBe("");
    expect(html).not.toContain("Maya");
  });
});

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
import { WEB_LOCALES, messagesFor } from "@/test/render-with-intl";

let learner: Learner | null = null;
let allowed = true;
let intl: { locale: string; messages: unknown } = { locale: "en", messages: enMessages };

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
    createTranslator({ locale: intl.locale, messages: intl.messages as never, namespace: namespace as never }),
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
  intl = { locale: "en", messages: enMessages };
  accessCalls.length = 0;
  allowed = true;
  learner = record({});
});

describe("learner profile header: age and grade", () => {
  it("keeps the profile's own sentence when both are known, with the band worded through the grade vocabulary", async () => {
    const { meta } = await header();
    expect(meta).toContain("Age 9 · Grades 3–5 · 4-day streak");
    expect(meta).not.toContain("3-5");
  });

  it("states the saved grade over the band, so a save inside one band (4 to 5) shows (C6)", async () => {
    learner = record({ age: 10, gradeBand: "3-5", gradeLevel: "Grade 4" });
    expect((await header()).meta).toContain("Age 10 · Grade 4 · 4-day streak");
    learner = record({ age: 10, gradeBand: "3-5", gradeLevel: "Grade 5" });
    expect((await header()).meta).toContain("Age 10 · Grade 5 · 4-day streak");
  });

  it.each([
    ["K", "Kindergarten"],
    ["PreK", "Pre-K"],
    ["PRE_K", "Pre-K"],
  ])("words a saved grade %j as %j without a doubled label", async (gradeLevel, text) => {
    learner = record({ age: 5, gradeBand: gradeLevel, gradeLevel });
    const { meta } = await header();
    expect(meta).toContain(`Age 5 · ${text} · 4-day streak`);
    expect(meta).not.toMatch(/Grade (K|PreK|PRE_K|Pre-K|Kindergarten)\b/);
  });

  it.each(WEB_LOCALES)("words a named grade in %s with the locale's own vocabulary, never a code", async (locale) => {
    const messages = await messagesFor(locale);
    intl = { locale, messages };
    const grade = (messages as unknown as { mobile: { components: { learnerMeta: { grade: Record<string, string> } } } }).mobile
      .components.learnerMeta.grade;
    learner = record({ age: 5, gradeBand: "K-2", gradeLevel: "K" });
    const kMeta = (await header()).meta;
    expect(kMeta).toContain(grade.kindergarten);
    expect(kMeta).toMatch(/5/);
    expect(kMeta).toMatch(/4/);
    learner = record({ age: 9, gradeBand: "3-5" });
    const bandMeta = (await header()).meta;
    expect(bandMeta).toContain(grade.range!.replace("{from}", "3").replace("{to}", "5"));
    expect(bandMeta).not.toContain("3-5");
  });

  it.each(WEB_LOCALES)("names no subject focus in %s: nothing reads the learner's selected subjects yet (C6)", async (locale) => {
    // The sentence ended in a hard-coded "Reading & Math focus" whatever
    // subjects the family chose. It now ends at the streak (age, grade,
    // streak: two separators) until the header reads the selected subjects.
    const messages = await messagesFor(locale);
    intl = { locale, messages };
    const profile = (messages as unknown as { parent: { learnerProfile: Record<string, string> } }).parent.learnerProfile;
    for (const key of ["meta", "metaNamedGrade"]) {
      expect(profile[key]!.split(" · ")).toHaveLength(3);
      expect(profile[key]!.split(" · ")[2]).toContain("{streak}");
    }
    learner = record({ age: 10, gradeBand: "3-5", gradeLevel: "Grade 4" });
    const single = (await header()).meta;
    learner = record({ age: 5, gradeBand: "K-2", gradeLevel: "K" });
    const named = (await header()).meta;
    for (const meta of [single, named]) {
      expect(meta).not.toMatch(/Reading|Math|Lesen|Mathe|Lectura|Matemáticas|lecture|maths|Leitura|Matemática|القراءة|गणित|読解|算数|읽기|수학|阅读|数学/);
    }
    if (locale === "en") {
      expect(single).toBe("Age 10 · Grade 4 · 4-day streak");
      expect(named).toBe("Age 5 · Kindergarten · 4-day streak");
    }
  });

  it("falls back to the band when the saved grade cannot be read", async () => {
    learner = record({ age: 9, gradeBand: "3-5", gradeLevel: "unspecified" });
    expect((await header()).meta).toContain("Age 9 · Grades 3–5 · 4-day streak");
  });

  it("states the saved grade when the age is unknown", async () => {
    learner = record({ age: 0, gradeBand: "3-5", gradeLevel: "Grade 5" });
    expect((await header()).meta).toBe("Age not provided · Grade 5 · 4-day streak");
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

  it("resolves access without a canonical read-back: a render never calls identity-svc (O30)", async () => {
    // Child settings asks the detail route for the read-back right after a save instead.
    await header();
    expect(accessCalls).toEqual([[expect.objectContaining({ id: "parent-1" }), "L1"]]);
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

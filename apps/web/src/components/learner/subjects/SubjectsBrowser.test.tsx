// @vitest-environment jsdom
import * as fs from "node:fs";
import * as path from "node:path";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent } from "@testing-library/react";
import { listTutorShells } from "@aivo/lesson-shell/client";
import { renderWithIntl } from "@/test/render-with-intl";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/learner/stages",
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: any) => React.createElement("a", { href, ...rest }, children),
}));

import { SubjectsBrowser } from "./SubjectsBrowser";
import {
  DEFAULT_ACADEMIC_SUBJECTS,
  DEFAULT_SUPPORT_SUBJECTS,
  OPTIONAL_SUBJECTS,
  topicsForSubject,
} from "./catalogue";

const TUTOR_NAMES = listTutorShells().map((s) => s.name);

describe("P5 SubjectsBrowser (behind AIVO_FEATURE_LEARNER_SUBJECTS_V1)", () => {
  it.each(["en", "ar"] as const)("renders the 6 default subjects + 4 support areas, hides un-enabled optional subjects, and drills subject -> topic -> skill (%s)", async (locale) => {
    const started: Array<{ subject: string; topicId: string; skillId: string; href: string }> = [];
    const rendered = await renderWithIntl(
      <SubjectsBrowser
        learnerId="learner-1"
        onStartSkill={(payload) => started.push(payload)}
      />,
      { locale },
    );

    // 1. All 6 default academic subjects + 4 support areas render
    for (const id of [...DEFAULT_ACADEMIC_SUBJECTS, ...DEFAULT_SUPPORT_SUBJECTS]) {
      expect(rendered.container.querySelector(`[data-testid="subject-tile-${id}"]`), `expected ${id}`).toBeTruthy();
    }

    // 2. Un-enabled optional subjects must NOT render
    for (const id of OPTIONAL_SUBJECTS) {
      expect(rendered.container.querySelector(`[data-testid="subject-tile-${id}"]`), `unexpected optional ${id}`).toBeNull();
    }

    // 3. Stage root + >= 64px interactive targets
    const root = rendered.container.querySelector("[data-learner-stage]");
    expect(root).toBeTruthy();
    for (const el of rendered.container.querySelectorAll("button, a")) {
      const style = (el as HTMLElement).style;
      const minH = Number.parseInt(style.minHeight || "0", 10);
      expect(minH, `target minHeight for ${el.textContent}`).toBeGreaterThanOrEqual(64);
    }

    // 4. Drill into Math -> first topic -> first skill -> Start
    const mathTile = rendered.container.querySelector('[data-testid="subject-tile-math"]') as HTMLButtonElement;
    fireEvent.click(mathTile);

    const topicButtons = rendered.container.querySelectorAll('[data-testid^="subject-topic-"]');
    expect(topicButtons.length).toBeGreaterThan(0);

    fireEvent.click(topicButtons[0] as HTMLButtonElement);
    const startButtons = rendered.container.querySelectorAll('[data-testid^="start-skill-"]');
    expect(startButtons.length).toBeGreaterThan(0);

    fireEvent.click(startButtons[0] as HTMLButtonElement);
    expect(started.length).toBe(1);
    expect(started[0].subject).toBe("math");
    expect(started[0].href).toMatch(/^\/learner\/stage\/nova\?skillId=/);

    // 5. Zero tutor display names and zero intl errors
    const allText = rendered.container.textContent ?? "";
    for (const name of TUTOR_NAMES) {
      expect(allText).not.toMatch(new RegExp(`\\b${name}\\b`));
    }
    expect(rendered.intlErrors).toEqual([]);
  });

  it("renders an optional subject ONLY when explicitly enabled", async () => {
    const rendered = await renderWithIntl(
      <SubjectsBrowser learnerId="learner-1" enabledOptionalSubjects={["coding"]} />,
      { locale: "en" },
    );
    expect(rendered.container.querySelector('[data-testid="subject-tile-coding"]')).toBeTruthy();
    expect(rendered.container.querySelector('[data-testid="subject-tile-art"]')).toBeNull();
    expect(rendered.intlErrors).toEqual([]);
  });

  it("every subject, topic area, and skill entry matches packages/skill-graphs/data/catalogue.generated.json verbatim", () => {
    const rawPath = path.resolve(process.cwd(), "../../packages/skill-graphs/data/catalogue.generated.json");
    const raw = JSON.parse(fs.readFileSync(rawPath, "utf8")) as {
      skills: Array<{ id: string; subject: string; subDomain?: string; label: string }>;
    };
    const byId = new Map(raw.skills.map((s) => [s.id, s]));

    for (const subject of [...DEFAULT_ACADEMIC_SUBJECTS, ...DEFAULT_SUPPORT_SUBJECTS, ...OPTIONAL_SUBJECTS]) {
      const topics = topicsForSubject(subject);
      expect(topics.length, `topics for ${subject}`).toBeGreaterThan(0);
      for (const topic of topics) {
        expect(topic.skills.length).toBeGreaterThan(0);
        for (const skill of topic.skills) {
          const source = byId.get(skill.id);
          expect(source, `skill ${skill.id} exists in catalogue.generated.json`).toBeTruthy();
          expect(source!.subject).toBe(subject);
          expect(source!.subDomain ?? "general").toBe(topic.id);
          expect(source!.label).toBe(skill.label);
        }
      }
    }
  });
});

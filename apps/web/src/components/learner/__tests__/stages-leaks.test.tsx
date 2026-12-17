// @vitest-environment jsdom
/**
 * P5 failing-first test for `/learner/stages` (StagesClient, flag off):
 * With 14 unlocked tutors, 3 ready runs for `nova` titled "Math lesson", and
 * `practice_only` readiness for all 14 tutors:
 * - No CORE / EXPANSION tier pills render
 * - At most ONE `[data-testid^="learner-next-step"]` renders for the page
 * - No duplicate "Made for you today" titles render
 * - No tutor display name from `listTutorShells()` renders
 * - No hard-coded `#RRGGBB` hex literals remain in `StagesClient.tsx`
 */
import * as fs from "node:fs";
import * as path from "node:path";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { waitFor } from "@testing-library/react";
import { listTutorShells } from "@aivo/lesson-shell/client";
import { renderWithIntl } from "@/test/render-with-intl";

const ALL_SHELLS = listTutorShells();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/learner/stages",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: any) => React.createElement("a", { href, ...rest }, children),
}));

vi.mock("@/lib/api/useEffectiveAvailability", () => ({
  useEffectiveAvailability: () => ({ result: { status: "ready", perTutor: {} }, refresh: vi.fn() }),
}));

vi.mock("@/hooks/useLearnerPresentation", async () => {
  const { learnerHomePresentation } = await import("@/components/home/contract");
  return {
    useLearnerPresentation: () => ({
      mode: "standard",
      ageBand: "g35",
      lowStimulation: false,
      density: { hitTarget: 64 },
      resolution: { state: "known", mode: "standard", ageBand: "g35" },
      homePresentation: (opts?: { narrow?: boolean }) =>
        learnerHomePresentation("standard", "g35", { narrow: !!opts?.narrow, sideNavCapable: true }),
    }),
  };
});

vi.mock("@/hooks/useLearnerProfile", () => ({
  useLearnerProfile: () => ({ lowStimulation: false }),
}));

vi.mock("@/components/learner/HelpButton", () => ({
  useHelpModal: () => ({ openHelp: vi.fn() }),
}));

vi.mock("@/lib/api", () => ({
  listTutorsForLearner: vi.fn(async () => ({
    status: "success",
    data: ALL_SHELLS.map((shell, idx) => ({
      id: shell.slug,
      name: shell.name,
      subject: shell.subject,
      emoji: shell.emoji,
      unlocked: true,
      tier: idx < 2 ? "core" : "expansion",
    })),
  })),
  listLessonRuns: vi.fn(async () => ({
    status: "success",
    data: [
      { id: "run-1", tutorId: "nova", subject: "Math", title: "Math lesson", status: "ready", startedAt: null, completedAt: null },
      { id: "run-2", tutorId: "nova", subject: "Math", title: "Math lesson", status: "ready", startedAt: null, completedAt: null },
      { id: "run-3", tutorId: "nova", subject: "Math", title: "Math lesson", status: "ready", startedAt: null, completedAt: null },
    ],
  })),
  getLearnerLevels: vi.fn(async () => ({
    status: "success",
    data: [],
  })),
  getLearner: vi.fn(async () => ({
    status: "success",
    data: { id: "learner-1", firstName: "Maya", grade: "4", gradeBand: "3-5" },
  })),
  getLearnerUsage: vi.fn(async () => ({
    status: "success",
    data: { usageLimited: false, remainingSeconds: null },
  })),
  getLearnerInterests: vi.fn(async () => ({
    status: "success",
    data: { activeInterest: null, interests: [] },
  })),
  updateLearnerInterest: vi.fn(async () => ({ status: "success", data: {} })),
  listInterestCatalog: vi.fn(async () => ({ status: "success", data: [] })),
}));

vi.mock("@/lib/api/lesson-shell", () => ({
  listLessonShellTutors: vi.fn(async () => ({
    status: "success",
    data: { tutors: ALL_SHELLS, homework: null },
  })),
}));

vi.mock("@/lib/api/tutor-readiness", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/tutor-readiness")>();
  return {
    ...actual,
    getTutorReadiness: vi.fn(async () => ({
      status: "ok",
      rows: ALL_SHELLS.map((shell) => ({
        tutorSlug: shell.slug,
        readiness: "practice_only",
        nextLessonTitle: null,
        nextBasis: null,
        readinessV2: {
          status: "practice_only",
          reasons: ["baseline_required"],
          objective: null,
          preparation: null,
        },
      })),
    })),
  };
});

import { StagesClient } from "@/components/learner/StagesClient";

describe("P5 StagesClient leak guards (flag off)", () => {
  it("hides CORE/EXPANSION tiers, deduplicates Made for you, renders at most one LearnerNextStep, and omits tutor names", async () => {
    const rendered = await renderWithIntl(
      <StagesClient learnerId="learner-1" sessionUserId="learner-1" language="en" />,
      { locale: "en" },
    );

    await waitFor(() => {
      expect(rendered.container.querySelector('[data-testid="tutors-card-nova"]')).toBeTruthy();
    });

    const text = rendered.container.textContent ?? "";

    // 1. Zero CORE / EXPANSION tier labels (DOM text is "Core" / "Expansion" before CSS uppercase)
    expect(text).not.toMatch(/\b(core|expansion)\b/i);

    // 2. At most one LearnerNextStep card across the whole page (not 14 repeated cards)
    const nextSteps = rendered.container.querySelectorAll('[data-testid^="learner-next-step"]');
    expect(nextSteps.length).toBeLessThanOrEqual(1);

    // 3. No duplicate "Made for you today" titles
    const madeSection = rendered.container.querySelector('[data-testid="made-for-you"]');
    if (madeSection) {
      const matches = (madeSection.textContent ?? "").match(/Math lesson/g) ?? [];
      expect(matches.length).toBe(1);
    }

    // 4. Zero tutor display names
    for (const shell of ALL_SHELLS) {
      expect(text).not.toMatch(new RegExp(`\\b${shell.name}\\b`));
    }

    expect(rendered.intlErrors).toEqual([]);
  });

  it("StagesClient.tsx source contains zero hard-coded hex colors", () => {
    const filePath = path.resolve(process.cwd(), "src/components/learner/StagesClient.tsx");
    const src = fs.readFileSync(filePath, "utf8");
    const hexMatches = src.match(/#[0-9A-Fa-f]{6}\b/g) ?? [];
    expect(hexMatches).toEqual([]);
  });
});

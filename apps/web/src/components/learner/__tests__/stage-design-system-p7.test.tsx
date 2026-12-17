// @vitest-environment jsdom
/**
 * P7 failing-first tests for `/learner/portfolio`, `/learner/downloads`, and
 * legacy `/learner` (`TodayScreen` / `TodayPlanCard`):
 * - Source grep fails on raw Tailwind palette classes or `#RRGGBB` hex literals
 * - Portfolio and downloads pages mount Stage-native views (not adult `inner-pages.module.css`)
 * - Every button/link in each view has min-height >= 64px via the Stage target variable
 * - Zero axe violations in `en` and `ar`
 */
import * as fs from "node:fs";
import * as path from "node:path";
import * as React from "react";
import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";
import { waitFor } from "@testing-library/react";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const require = createRequire(import.meta.url);
const nextRequire = createRequire(require.resolve("eslint-config-next"));
const a11yRequire = createRequire(nextRequire.resolve("eslint-plugin-jsx-a11y"));
const axe = a11yRequire("axe-core") as {
  run: (element: HTMLElement, options: unknown) => Promise<{ violations: { id: string; nodes: unknown[] }[] }>;
};

const activeRenders: IntlRender[] = [];
afterEach(() => {
  for (const r of activeRenders.splice(0)) r.unmount();
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/learner",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: any) => React.createElement("a", { href, ...rest }, children),
}));

vi.mock("@/lib/api/learning-experience/projects", () => ({
  listPortfolio: vi.fn(async () => ({
    status: "success",
    data: {
      entries: [
        {
          entryId: "entry-1",
          artifactId: "art-1",
          revisionId: "rev-1",
          title: "Bridge design reflection",
          visibility: "private",
          reflection: "I tested two supports.",
          shares: [],
        },
      ],
    },
  })),
  getPortfolioEntryRevision: vi.fn(async () => ({
    status: "success",
    data: {
      revisionId: "rev-1",
      artifactId: "art-1",
      responseMethod: "writing",
      textContent: "Two triangles made the bridge steady.",
      media: [],
      createdAt: "2026-12-10T10:00:00Z",
    },
  })),
  previewPortfolioShare: vi.fn(async () => ({ status: "error", error: { code: "NOT_FOUND", message: "" } })),
  sharePortfolioEntry: vi.fn(async () => ({ status: "error", error: { code: "NOT_FOUND", message: "" } })),
  revokePortfolioShare: vi.fn(async () => ({ status: "error", error: { code: "NOT_FOUND", message: "" } })),
}));

vi.mock("@/lib/api/learning-experience/offline", () => ({
  getOfflineCatalog: vi.fn(async () => ({
    status: "success",
    data: {
      platforms: {
        web: {
          support: "limited",
          reasons: ["browser_storage_may_be_evicted", "no_background_download"],
        },
      },
      packages: [
        {
          packageId: "pkg-1",
          version: "1.0.0",
          title: "Fractions offline pack",
          totalBytes: 204800,
          languages: ["en"],
          accessModes: ["tap"],
          worksOffline: ["practice"],
          notAvailableOffline: ["live_help"],
        },
      ],
    },
  })),
}));

import { ReceiptToastProvider } from "@/components/adaptive/ReceiptToast";
import { TodayScreen } from "@/components/learner/today/TodayScreen";
import { LearnerPortfolioStage } from "@/components/learner/portfolio/LearnerPortfolioStage";
import { LearnerDownloadsStage } from "@/components/learner/downloads/LearnerDownloadsStage";

const RAW_PALETTE_RE = /\b(text|bg|border)-(slate|emerald|amber|violet|red|teal)-\d/g;
const HEX_LITERAL_RE = /#[0-9A-Fa-f]{6}\b/g;

function assertStageTargetsAtLeast64(container: HTMLElement, label: string) {
  const controls = container.querySelectorAll("button, a");
  expect(controls.length, `${label}: expected interactive controls`).toBeGreaterThan(0);
  for (const el of controls) {
    const html = el as HTMLElement;
    const minH = html.style.minHeight || "";
    const minVar = html.style.getPropertyValue("--stage-action-minimum") || "";
    const baseVar = html.style.getPropertyValue("--stage-action-base") || "";
    const numericMinH = Number.parseInt(minH, 10);
    const numericVar = Math.max(Number.parseInt(minVar, 10) || 0, Number.parseInt(baseVar, 10) || 0);
    const usesStageTargetVar = minH.includes("--stage-geometry-target") || numericMinH >= 64 || numericVar >= 64;
    expect(usesStageTargetVar, `${label}: control "${html.textContent?.trim()}" must be >= 64px (got minHeight="${minH}", base="${baseVar}")`).toBe(true);
  }
}

describe("P7 Stage design system (portfolio, downloads, legacy home)", () => {
  it("portfolio/page.tsx and downloads/page.tsx wire Stage-native learner components without adult inner-pages shell", () => {
    const portfolioPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/learner/(app)/portfolio/page.tsx"),
      "utf8",
    );
    const downloadsPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/learner/(app)/downloads/page.tsx"),
      "utf8",
    );
    expect(portfolioPage).toContain("LearnerPortfolioStage");
    expect(portfolioPage).not.toContain("inner-pages.module.css");
    expect(downloadsPage).toContain("LearnerDownloadsStage");
    expect(downloadsPage).not.toContain("inner-pages.module.css");
  });

  it("owned P7 files contain zero raw Tailwind palette classes and zero hex literals", () => {
    const ownedFiles = [
      "src/components/learner/today/TodayScreen.tsx",
      "src/components/learner/today/TodayPlanCard.tsx",
      "src/components/learner/portfolio/LearnerPortfolioStage.tsx",
      "src/components/learner/portfolio/LearnerPortfolioStage.module.css",
      "src/components/learner/downloads/LearnerDownloadsStage.tsx",
      "src/components/learner/downloads/LearnerDownloadsStage.module.css",
    ];
    for (const rel of ownedFiles) {
      const full = path.resolve(process.cwd(), rel);
      expect(fs.existsSync(full), `expected ${rel} to exist`).toBe(true);
      const src = fs.readFileSync(full, "utf8");
      expect(src.match(RAW_PALETTE_RE) ?? [], `${rel}: raw palette classes`).toEqual([]);
      expect(src.match(HEX_LITERAL_RE) ?? [], `${rel}: hex literals`).toEqual([]);
    }
  });

  it.each(["en", "ar"] as const)("LearnerPortfolioStage renders Stage root, >= 64px targets, and zero axe violations (%s)", async (locale) => {
    const rendered = await renderWithIntl(
      <LearnerPortfolioStage learnerId="learner-1" enabled />,
      { locale },
    );
    activeRenders.push(rendered);
    await waitFor(() => {
      expect(rendered.container.querySelector('[data-testid="learner-portfolio"]')).toBeTruthy();
    });
    expect(rendered.container.querySelector("[data-learner-stage]")).toBeTruthy();
    assertStageTargetsAtLeast64(rendered.container, `LearnerPortfolioStage(${locale})`);
    expect(rendered.intlErrors).toEqual([]);
    const axeResult = await axe.run(rendered.container, { rules: { "color-contrast": { enabled: false } } });
    expect(axeResult.violations).toEqual([]);
  });

  it.each(["en", "ar"] as const)("LearnerDownloadsStage renders Stage root, >= 64px targets, and zero axe violations (%s)", async (locale) => {
    const rendered = await renderWithIntl(
      <LearnerDownloadsStage learnerId="learner-1" enabled />,
      { locale },
    );
    activeRenders.push(rendered);
    await waitFor(() => {
      expect(rendered.container.textContent).toContain("Fractions offline pack");
    });
    expect(rendered.container.querySelector("[data-learner-stage]")).toBeTruthy();
    assertStageTargetsAtLeast64(rendered.container, `LearnerDownloadsStage(${locale})`);
    expect(rendered.intlErrors).toEqual([]);
    const axeResult = await axe.run(rendered.container, { rules: { "color-contrast": { enabled: false } } });
    expect(axeResult.violations).toEqual([]);
  });

  it.each(["en", "ar"] as const)("legacy TodayScreen renders Stage root, >= 64px targets, and zero axe violations (%s)", async (locale) => {
    const rendered = await renderWithIntl(
      <ReceiptToastProvider>
        <TodayScreen
          envelope={{
            state: "live",
            data: {
              planId: "plan-p7",
              greetingName: "Maya",
              ageBand: "older",
              estMinutesTotal: 10,
              estMinutesKnownOf: { known: 1, total: 1 },
              sourceState: "full",
              day: "2026-12-17",
              timezone: "UTC",
              workloadSourceState: "complete",
              items: [
                {
                  id: "item-1",
                  kind: "build",
                  subjectKey: "math",
                  tutor: { id: "nova", name: "Nova", emoji: "🔢", color: "#6331C8", tint: "#F5F3FF", subjectLabel: "Math", subjectKey: "math" },
                  titleKey: "buildNext",
                  estMinutes: 10,
                  modes: ["type"],
                  required: false,
                  itemState: "ready",
                  whyThis: {
                    sections: [{ headingKey: "whyNow", bodyKey: "buildWhyNow" }],
                    evidence: [],
                    choices: [],
                    footerKey: "planSafe",
                    ctaLabelKey: "startNow",
                  },
                  href: "/learner/stage/nova",
                },
              ],
              todayNote: null,
            } as any,
          } as any}
          fallbackName="Maya"
          learnerId="learner-1"
          reload={vi.fn()}
        />
      </ReceiptToastProvider>,
      { locale },
    );
    activeRenders.push(rendered);

    expect(rendered.container.querySelector("[data-learner-stage]")).toBeTruthy();
    assertStageTargetsAtLeast64(rendered.container, `TodayScreen(${locale})`);
    expect(rendered.intlErrors).toEqual([]);
    const axeResult = await axe.run(rendered.container, { rules: { "color-contrast": { enabled: false } } });
    expect(axeResult.violations).toEqual([]);
  });
});

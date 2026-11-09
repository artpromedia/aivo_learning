// @vitest-environment jsdom
/**
 * The learner shell's interface-language picker placement.
 *
 * The redesign gated the header's icon-only picker on `!bottomNavVisible` and
 * moved a copy into the avatar menu below 1100px. The bottom bar is not a width
 * signal: safe_unknown (every learner before the profile read lands) gets it at
 * EVERY width, so desktop learners had no picker at all, and a 320px learner on
 * My Learning Setup had none in the header (language-picker.ui.spec.ts, "learner
 * shell + settings"). One icon-only trigger in the header, at every nav
 * placement, hidden only inside a lesson/homework session.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { User } from "@/lib/contracts/types";

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string) => (ns ? `${ns}.${key}` : key),
  useLocale: () => "en",
}));

let pathname = "/learner/setup";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

let wide = false;
vi.mock("@/hooks/useMediaFlag", () => ({ useMediaFlag: () => wide }));

let nav: "side" | "bottom" | "none" = "bottom";
vi.mock("@/hooks/useLearnerPresentation", () => ({
  LearnerPresentationContext: React.createContext(null),
  useLearnerPresentation: () => ({
    learner: { status: "loading" },
    density: { hitTarget: 48 },
    homePresentation: () => ({ nav, showMascot: false }),
  }),
}));

vi.mock("@/lib/learner-analytics", () => ({
  configureLearnerAnalytics: vi.fn(),
  flushLearnerAnalytics: vi.fn(() => Promise.resolve()),
  _resetLearnerAnalytics: vi.fn(),
}));
vi.mock("@/lib/lesson-shell/clientStoreScope", () => ({ activateLessonShellAccount: vi.fn() }));
vi.mock("@/components/learner/LearnerNav", () => ({
  LearnerNav: ({ placement }: { placement: string }) =>
    React.createElement("nav", { "data-testid": `learner-nav-${placement}` }),
}));
vi.mock("@/components/brand/AivoLogo", () => ({ AivoLogo: () => React.createElement("span") }));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({
  LanguageSwitcher: ({ compact }: { compact?: boolean }) =>
    React.createElement("button", {
      type: "button",
      "data-testid": "lp-trigger",
      "data-compact": String(Boolean(compact)),
    }),
}));

import { LearnerAppShell } from "./LearnerAppShell";

const USER: User = {
  id: "u-learner",
  name: "Maya Lopez",
  email: "maya@example.test",
  role: "learner",
  initials: "ML",
  locale: "en",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function render() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      <LearnerAppShell user={USER} workspaceTheme="warm">
        page
      </LearnerAppShell>,
    );
  });
  return container;
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  pathname = "/learner/setup";
  wide = false;
  nav = "bottom";
});

const triggers = (c: HTMLElement) => c.querySelectorAll('[data-testid="lp-trigger"]');

describe("LearnerAppShell interface-language picker", () => {
  it("renders the icon-only trigger in the header on a narrow viewport with the bottom bar", () => {
    const c = render();
    expect(c.querySelector('[data-testid="learner-nav-bottom"]')).not.toBeNull();
    const found = triggers(c);
    expect(found).toHaveLength(1);
    expect(found[0].closest("header")).not.toBeNull();
    expect(found[0].getAttribute("data-compact")).toBe("true");
  });

  it("keeps the trigger when safe_unknown puts the bottom bar on a wide viewport", () => {
    wide = true;
    const c = render();
    expect(c.querySelector('[data-testid="learner-nav-bottom"]')).not.toBeNull();
    expect(triggers(c)).toHaveLength(1);
  });

  it.each(["side", "none"] as const)("renders the trigger with nav placement %s", (placement) => {
    nav = placement;
    wide = placement === "side";
    const c = render();
    expect(triggers(c)).toHaveLength(1);
  });

  it("does not add a second picker inside the avatar menu", () => {
    const c = render();
    const avatar = c.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement;
    act(() => avatar.click());
    expect(c.querySelector('[role="menu"]')).not.toBeNull();
    expect(triggers(c)).toHaveLength(1);
  });

  it("hides the picker during a lesson or homework session", () => {
    pathname = "/es/learner/stage/abc";
    const c = render();
    expect(triggers(c)).toHaveLength(0);
  });
});

// @vitest-environment jsdom
/**
 * The parent shell lists the Focus Center only while Focus is on for the
 * tenant. The registry itself (shared with mobile) is untouched; the web shell
 * filters it from the tenant rollout the parent layout resolves.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { webDestinations } from "@aivo/nav-registry";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/parent/home",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("../useNavBadges", () => ({ useNavBadges: () => () => null }));
vi.mock("@/components/parent/ParentLearnerContext", () => ({
  ParentLearnerProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useParentLearners: () => ({
    activeLearner: { id: "liam", firstName: "Liam" },
    notice: null,
    dismissNotice: () => undefined,
  }),
}));
vi.mock("@/components/parent/ParentTopbar", () => ({ ParentTopbar: () => null }));
vi.mock("@/components/parent/privacy/ThirdPartyAiConsentPrompt", () => ({ ThirdPartyAiConsentPrompt: () => null }));

import { webDestinationVisible } from "../nav-config";
import { ParentShell } from "@/components/parent/ParentShell";
import { FocusRolloutProvider, type FocusRolloutUiState } from "@/components/parent/focus/FocusRolloutContext";
import type { User } from "@/lib/contracts/types";

const user = { id: "p-1", name: "Pat", email: "pat@example.test", role: "parent" } as unknown as User;

function rollout(focusSessions: boolean): FocusRolloutUiState {
  return {
    focusSessions,
    focusSessionV2Protocol: focusSessions,
    focusIosShields: focusSessions,
    focusAndroidPinning: focusSessions,
    focusManagedAndroid: focusSessions,
    checkoutConfigured: true,
  };
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

/** Render the shell and open every overflow (desktop More, tablet/phone More sheet). */
function renderShell(focusSessions: boolean): string[] {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <FocusRolloutProvider value={rollout(focusSessions)}>
        <ParentShell user={user}>
          <p>page</p>
        </ParentShell>
      </FocusRolloutProvider>,
    ),
  );
  for (const button of Array.from(host.querySelectorAll("button"))) {
    if (button.textContent?.includes("nav.more") || button.getAttribute("aria-haspopup") === "dialog") {
      act(() => button.click());
    }
  }
  return Array.from(host.querySelectorAll("a")).map((a) => a.getAttribute("href") ?? "");
}

describe("parent navigation × Focus rollout", () => {
  it("the registry lists the Focus Center for parents (the filter has something to hide)", () => {
    expect(webDestinations("parent").some((d) => d.route === "/parent/focus")).toBe(true);
  });

  it("webDestinationVisible hides only the Focus Center, and only with Focus off", () => {
    const parent = webDestinations("parent");
    expect(parent.filter((d) => webDestinationVisible(d, { focusSessions: true }))).toEqual(parent);
    const off = parent.filter((d) => webDestinationVisible(d, { focusSessions: false }));
    expect(off.map((d) => d.route)).toEqual(parent.map((d) => d.route).filter((r) => r !== "/parent/focus"));
  });

  it("Focus on: the shell links the Focus Center", () => {
    expect(renderShell(true)).toContain("/parent/focus");
  });

  it("Focus off: no shell surface links the Focus Center; the rest of the navigation stays", () => {
    const hrefs = renderShell(false);
    expect(hrefs).not.toContain("/parent/focus");
    expect(hrefs).toContain("/parent/home");
  });
});

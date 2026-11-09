// @vitest-environment jsdom

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

vi.mock("@/components/primitives/Button", () => ({
  Button: ({ children }: { children: React.ReactNode }) => <button>{children}</button>,
}));

import { BreakOverlay } from "./BreakOverlay";

let host: HTMLDivElement | null = null;
let root: Root | null = null;

function render(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe("BreakOverlay redteam D03", () => {
  it("always states progress is retained and shows the return point", () => {
    render(
      <BreakOverlay
        onResume={() => {}}
        onEndSave={() => {}}
        returnPoint={{ stepNumber: 3, totalSteps: 8 }}
        breakSync="confirmed"
      />,
    );
    expect(host!.textContent).toContain("Taking a break won't undo the work you've completed.");
    expect(host!.textContent).toContain("You can return at step 3 of 8.");
    expect(host!.textContent).toContain("Your spot is saved for 7 days. The clock never runs while you rest.");
  });

  it("announces queued and failed events without showing the saved line", () => {
    for (const [sync, expected] of [
      ["queued", "This break will sync when you're back online."],
      ["failed", "We couldn't confirm this break yet."],
    ] as const) {
      render(<BreakOverlay onResume={() => {}} onEndSave={() => {}} breakSync={sync} />);
      expect(host!.querySelector('[role="status"]')?.textContent).toBe(expected);
      expect(host!.textContent).not.toContain("Your spot is saved for 7 days.");
      act(() => root!.unmount());
      host!.remove();
      host = null;
      root = null;
    }
  });

  it("preserves the legacy saved line when sync state is omitted", () => {
    render(<BreakOverlay onResume={() => {}} onEndSave={() => {}} />);
    expect(host!.textContent).toContain("Your spot is saved for 7 days. The clock never runs while you rest.");
  });
});

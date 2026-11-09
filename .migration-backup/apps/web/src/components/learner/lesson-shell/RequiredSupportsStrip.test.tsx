// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LessonSupportsWire } from "@aivo/lesson-shell";

vi.mock("next-intl", () => ({
  useTranslations: (ns: string) => (key: string, v?: Record<string, unknown>) => `${ns}.${key}${v ? JSON.stringify(v) : ""}`,
}));
import { AccessBarrierNotice, RequiredSupportsStrip } from "./RequiredSupportsStrip";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => act(() => root?.unmount()));
async function mount(el: React.ReactElement) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(el));
  return host;
}
const plan = (over: Partial<LessonSupportsWire["supports"][number]>[]): LessonSupportsWire =>
  ({
    requirementsVersion: "support-requirements/1",
    readinessVersion: "support-readiness/1",
    policyVersion: "p/1",
    revision: 3,
    governingProfileStatus: "approved",
    readiness: { status: "ready", reasonCodes: [], recoveryActions: [] },
    compatibleResponseMethods: ["tap"],
    capabilityReportRequested: [],
    unmappedRequiredSupport: false,
    supports: over.map((o, i) => ({
      key: (["read_aloud", "chunking", "captions"] as const)[i]!,
      level: "required",
      label: `Support ${i}`,
      fadeable: false,
      taskValidity: "valid",
      state: "available",
      route: "primary",
      verification: "client_reported",
      equivalent: null,
      ...o,
    })),
  }) as unknown as LessonSupportsWire;

describe("RequiredSupportsStrip", () => {
  it("shows only required, applicable supports and reports them presented with the plan's step", async () => {
    const onReport = vi.fn();
    const el = await mount(
      <RequiredSupportsStrip
        supports={plan([{}, { level: "recommended" }, { taskValidity: "not_applicable" }])}
        stepId="s1"
        onReport={onReport}
        onRetry={() => {}}
      />,
    );
    expect(el.querySelectorAll('[data-testid="required-support"]')).toHaveLength(1);
    expect(el.querySelector('[data-testid="required-supports"]')!.getAttribute("data-revision")).toBe("3");
    expect(onReport).toHaveBeenCalledWith("read_aloud", "presented");
  });

  it("an unavailable support is an actionable state with retry, not a silent default", async () => {
    const onRetry = vi.fn();
    const el = await mount(<RequiredSupportsStrip supports={plan([{ state: "unavailable" }])} stepId="s1" onReport={vi.fn()} onRetry={onRetry} />);
    expect(el.querySelector('[data-status="unavailable"]')).not.toBeNull();
    await act(async () => (el.querySelector('[data-testid="required-supports-retry"]') as HTMLButtonElement).click());
    expect(onRetry).toHaveBeenCalled();
  });

  it("an approved equivalent is shown as the equivalent wording", async () => {
    const el = await mount(
      <RequiredSupportsStrip supports={plan([{ route: "adult_provided", equivalent: "An adult reads it aloud" }])} stepId="s1" onReport={vi.fn()} onRetry={() => {}} />,
    );
    expect(el.textContent).toContain("An adult reads it aloud");
  });

  it("renders nothing when the server sent no plan", async () => {
    const el = await mount(<RequiredSupportsStrip supports={null} stepId="s1" onReport={vi.fn()} onRetry={() => {}} />);
    expect(el.querySelector('[data-testid="required-supports"]')).toBeNull();
  });

  it("the access-barrier notice names the support, never a miss", async () => {
    const el = await mount(<AccessBarrierNotice supportKeys={["read_aloud"]} supports={plan([{}])} />);
    expect(el.textContent).toContain("barrierNamed");
    expect(el.textContent).toContain("Support 0");
  });
});

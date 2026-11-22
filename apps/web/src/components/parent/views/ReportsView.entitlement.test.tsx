// @vitest-environment jsdom
/**
 * Entitlement degradation tests for parent ReportsView:
 *   - When api.listReports fails with entitlement loss (SUBSCRIPTION_REQUIRED,
 *     not_entitled, ENTITLEMENT_REQUIRED, SVC_403, FORBIDDEN), gate ONLY the
 *     affected paid product-report controls with an honest notice while
 *     keeping direct links to district-authorized IEP records
 *     (/family/:learnerId and /family/:learnerId/reports).
 *   - When api.requestReport fails with entitlement loss, gate ONLY the custom
 *     report CTA while keeping loaded reports and district IEP links intact.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

const lookup = (path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
      enMessages as Record<string, unknown>,
    );

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
    const full = ns ? `${ns}.${key}` : key;
    const raw = lookup(full);
    if (typeof raw !== "string") return full;
    return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
  },
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
    <a href={href} {...(rest as object)}>
      {children}
    </a>
  ),
}));

const toast = vi.fn();
vi.mock("@/components/primitives/Toast", () => ({
  useToast: () => ({ toast }),
}));

vi.mock("../ParentLearnerContext", () => ({
  useParentLearners: () => ({
    activeLearner: { id: "learner-42", firstName: "Jordan" },
    learners: [{ id: "learner-42", firstName: "Jordan" }],
  }),
}));

const apiMock = vi.hoisted(() => ({
  listReports: vi.fn(),
  getMasteryMap: vi.fn(),
  getIEPForLearner: vi.fn(),
  listLessonRuns: vi.fn(),
  requestReport: vi.fn(),
}));

vi.mock("@/lib/api", () => apiMock);

import { ReportsView, isEntitlementError } from "./ReportsView";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  toast.mockReset();
  apiMock.listReports.mockReset();
  apiMock.getMasteryMap.mockReset().mockResolvedValue({ status: "error", error: { code: "NOT_FOUND", message: "none" } });
  apiMock.getIEPForLearner.mockReset().mockResolvedValue({ status: "error", error: { code: "NOT_FOUND", message: "none" } });
  apiMock.listLessonRuns.mockReset().mockResolvedValue({ status: "success", data: [] });
  apiMock.requestReport.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function renderView() {
  await act(async () => {
    root.render(<ReportsView />);
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
}

describe("ReportsView — entitlement degradation preserves district-authorized IEP records", () => {
  it("recognizes all required entitlement error codes", () => {
    for (const code of ["SUBSCRIPTION_REQUIRED", "not_entitled", "ENTITLEMENT_REQUIRED", "SVC_403", "FORBIDDEN"]) {
      expect(isEntitlementError({ code })).toBe(true);
    }
    expect(isEntitlementError({ code: "SVC_500" })).toBe(false);
    expect(isEntitlementError(undefined)).toBe(false);
  });

  it("gates paid product reports with an honest notice when listReports fails with SUBSCRIPTION_REQUIRED while keeping direct links to /family/:learnerId and /family/:learnerId/reports", async () => {
    apiMock.listReports.mockResolvedValue({
      status: "error",
      error: { code: "SUBSCRIPTION_REQUIRED", message: "Subscription required" },
    });
    await renderView();

    // Paid product reports notice shown; paid filter controls and custom request button removed.
    expect(container.querySelector('[data-entitlement-notice="reports"]')).toBeTruthy();
    expect(container.querySelector('input[type="search"]')).toBeNull();
    expect(
      Array.from(container.querySelectorAll("button")).find((b) => /Request custom report/i.test(b.textContent ?? "")),
    ).toBeUndefined();

    // Direct links to district-authorized IEP records remain accessible!
    const hrefs = Array.from(container.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/family/learner-42");
    expect(hrefs).toContain("/family/learner-42/reports");
  });

  it("gates only the custom report CTA when requestReport fails with not_entitled, keeping loaded reports and IEP links visible", async () => {
    apiMock.listReports.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "rep-1",
          title: "Monthly Reading Summary",
          type: "progress",
          generatedAt: new Date().toISOString(),
        },
      ],
    });
    apiMock.requestReport.mockResolvedValue({
      status: "error",
      error: { code: "not_entitled", message: "Not entitled" },
    });

    await renderView();
    expect(container.textContent).toContain("Monthly Reading Summary");

    const customBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      /Request custom report/i.test(b.textContent ?? ""),
    )!;
    expect(customBtn).toBeTruthy();
    await act(async () => customBtn.click());

    // Only the custom report CTA is gated; loaded report list and IEP links stay visible.
    expect(container.querySelector('[data-entitlement-notice="custom"]')).toBeTruthy();
    expect(container.textContent).toContain("Monthly Reading Summary");
    const hrefs = Array.from(container.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/family/learner-42");
    expect(hrefs).toContain("/family/learner-42/reports");
  });
});

// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CanonicalLearnerOverview, LearnerImplementationWire } from "@/lib/api/iepCanonical";

const getCanonicalLearnerOverview = vi.fn();
const getLearnerImplementation = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getCanonicalLearnerOverview: (...a: unknown[]) => getCanonicalLearnerOverview(...a),
    getLearnerImplementation: (...a: unknown[]) => getLearnerImplementation(...a),
  };
});

import { NextIntlClientProvider } from "next-intl";
import en from "../../../messages/en.json";
import { LearnerOverviewCanonical } from "./LearnerOverviewCanonical";

const L1 = "11111111-1111-4111-8111-111111111111";

const OVERVIEW: CanonicalLearnerOverview = {
  learnerId: L1,
  plan: {
    id: "p1",
    learnerId: L1,
    lifecycleState: "active",
    activeVersionId: "v2",
    effectiveStart: "2026-03-01",
    effectiveEnd: "2027-03-01",
    annualReviewDue: "2027-03-01",
    reevaluationDue: null,
    rightsTransferredAt: null,
  },
  versions: [
    {
      id: "v2",
      planId: "p1",
      versionNumber: 2,
      state: "active",
      reason: "annual_review",
      effectiveStart: "2026-03-01",
      effectiveEnd: "2027-03-01",
      activatedAt: "2026-03-01T00:00:00Z",
      supersededAt: null,
      amendmentOfVersionId: null,
      contentHash: "h2",
    },
  ],
  renderedVersion: {
    id: "v2",
    versionNumber: 2,
    state: "active",
    reason: "annual_review",
    goals: [],
    servicePrescriptions: [],
  },
  signatureStatus: null,
  consents: [],
  meetings: [],
  openRecommendations: [],
  recentNotices: [],
  assembledAt: "2026-11-21T00:00:00Z",
};

const IMPL: LearnerImplementationWire = {
  learnerId: L1,
  planStatus: "in_force",
  version: { id: "v2", versionNumber: 2, effectiveStart: "2026-03-01", effectiveEnd: "2027-03-01", activatedAt: "2026-03-01T00:00:00Z", contentHash8: "h2000000" },
  scheduledVersion: { id: "v3", versionNumber: 3, effectiveStart: "2099-01-15", effectiveEnd: "2099-12-31", activatedAt: "2026-11-20T00:00:00Z", contentHash8: "h3000000" },
  responsibilities: [],
  goals: [],
  accommodations: [],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getCanonicalLearnerOverview.mockReset();
  getLearnerImplementation.mockReset();
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" messages={en as unknown as React.ComponentProps<typeof NextIntlClientProvider>["messages"]}>
        {el}
      </NextIntlClientProvider>,
    );
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
}
const text = () => container!.textContent ?? "";

describe("LearnerOverviewCanonical", () => {
  it("surfaces planStatus and scheduledVersion alongside the current active version", async () => {
    getCanonicalLearnerOverview.mockResolvedValue({ status: "success", data: OVERVIEW });
    getLearnerImplementation.mockResolvedValue({ status: "success", data: IMPL });
    await render(<LearnerOverviewCanonical learnerId={L1} />);
    expect(text()).toContain("Plan status: In force");
    expect(text()).toContain("CURRENT ACTIVE");
    expect(text()).toContain("Version 2");
    expect(text()).toContain("SCHEDULED");
    expect(text()).toContain("Version 3");
    expect(text()).toContain("2099-01-15");
  });

  it("renders LAPSED chrome when planStatus is lapsed instead of CURRENT ACTIVE", async () => {
    getCanonicalLearnerOverview.mockResolvedValue({ status: "success", data: OVERVIEW });
    getLearnerImplementation.mockResolvedValue({ status: "success", data: { ...IMPL, planStatus: "lapsed", scheduledVersion: null } });
    await render(<LearnerOverviewCanonical learnerId={L1} />);
    expect(text()).toContain("Plan status: Lapsed");
    expect(text()).toContain("LAPSED");
    expect(text()).not.toContain("CURRENT ACTIVE");
  });

  it("handles 403 PermissionDenied, 401 expired session, and 410 retired route distinctly", async () => {
    getLearnerImplementation.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });

    getCanonicalLearnerOverview.mockResolvedValueOnce({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<LearnerOverviewCanonical learnerId={L1} />);
    expect(text()).toMatch(/don't have access to this learner's IEP overview/i);
    if (root) act(() => root!.unmount());

    getCanonicalLearnerOverview.mockResolvedValueOnce({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await render(<LearnerOverviewCanonical learnerId={L1} />);
    expect(text()).toMatch(/session has expired/i);
    if (root) act(() => root!.unmount());

    getCanonicalLearnerOverview.mockResolvedValueOnce({ status: "error", error: { code: "IEP_CANONICAL_RETIRED", message: "Route retired" } });
    await render(<LearnerOverviewCanonical learnerId={L1} />);
    expect(text()).toMatch(/retired/i);
  });
});

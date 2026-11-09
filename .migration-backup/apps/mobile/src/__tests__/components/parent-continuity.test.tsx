import * as React from "react";
import { render, screen } from "@testing-library/react-native";

const mockNavigate = jest.fn();
const mockLink = {
  id: "link-1",
  learnerId: "learner-1",
  linkedTenantId: "school-1",
  status: "active",
  scope: ["progress_summary"],
};
const mockTransition = {
  transition: {
    id: "transition-1",
    kind: "payer_change",
    status: "previewed",
    learnerId: "learner-1",
    sourceTenantId: "family-1",
    destinationTenantId: null,
    destinationSchoolId: null,
    request: { toProviderOwnership: "aivo:household" },
    preview: {
      willLink: [],
      willTransfer: [],
      staysPrivate: [],
      requiresReview: [],
      unavailable: [],
      evidence: { compatible: [], incompatible: [], stale: [] },
      reassessmentRouted: false,
      irreversibleExternal: [],
    },
    previewVersion: 2,
    requiredDecisions: [],
    version: 4,
    requestedBy: "guardian-1",
    requestedByRole: "parent",
    cancelledBy: null,
    cancelReason: null,
    committedAt: null,
    compensatedAt: null,
    compensationReason: null,
    lastError: null,
  },
  receipts: [],
};

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: mockNavigate, role: "parent" }),
  useRouteIntent: (screen: string) => ({
    params: { learnerId: "learner-1", transitionId: "transition-1" },
    query: { kind: screen === "parent-continuity-draft" ? "payer_change" : "" },
  }),
}));

jest.mock("@mobile/useData", () => ({
  useData: (_fetcher: unknown, _deps: unknown[], empty: unknown) => ({
    status: "success",
    data: empty === undefined ? mockTransition : Array.isArray(empty) ? [mockLink] : empty,
    reload: jest.fn(),
  }),
}));

jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ layoutDirection: "ltr" }),
  useTranslations: (namespace: string) => (key: string, values?: Record<string, unknown>) => {
    const suffix = values ? ` ${Object.values(values).join(" ")}` : "";
    return `${namespace}.${key}${suffix}`;
  },
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  const success = (data: unknown) => Promise.resolve({ status: "success", data });
  return {
    ...actual,
    api: {
      ...actual.api,
      listContinuityLinks: jest.fn(() => success([])),
      listContinuityTransitions: jest.fn(() => success({ transitions: [] })),
      createContinuityTransition: jest.fn(() => success(mockTransition)),
      getContinuityTransition: jest.fn(() => success(mockTransition)),
    },
  };
});

import {
  ParentContinuityDetail,
  ParentContinuityDraft,
  ParentContinuityOverview,
} from "@mobile/screens/ParentContinuity";

test("native continuity overview renders active-link and request entry surfaces", async () => {
  render(<ParentContinuityOverview />);
  expect(await screen.findByText("continuity.overview.title")).toBeTruthy();
  expect(await screen.findByText("continuity.kinds.payer_change.title")).toBeTruthy();
});

test("native continuity draft renders the supported household payer request", async () => {
  render(<ParentContinuityDraft />);
  expect(await screen.findByText("continuity.draft.householdTarget")).toBeTruthy();
  expect(await screen.findByText("continuity.actions.createDraft")).toBeTruthy();
});

test("native continuity detail renders the pending-preview state for an empty preview object (no crash)", async () => {
  // useData is mocked to hand back mockTransition itself — a freshly drafted
  // transition is the same shape with an empty preview + previewVersion 0.
  const saved = { status: mockTransition.transition.status, preview: mockTransition.transition.preview, previewVersion: mockTransition.transition.previewVersion };
  Object.assign(mockTransition.transition, { status: "drafted", preview: {}, previewVersion: 0 });
  try {
    render(<ParentContinuityDetail />);
    expect(await screen.findByText("continuity.detail.previewPending")).toBeTruthy();
    expect(screen.queryByText(/previewSections\.shared/)).toBeNull();
    expect(screen.getByText("continuity.actions.preview")).toBeTruthy();
  } finally {
    Object.assign(mockTransition.transition, saved);
  }
});

test("native continuity detail renders the pending-preview state for preview null", async () => {
  const saved = { status: mockTransition.transition.status, preview: mockTransition.transition.preview, previewVersion: mockTransition.transition.previewVersion };
  Object.assign(mockTransition.transition, { status: "drafted", preview: null, previewVersion: 0 });
  try {
    render(<ParentContinuityDetail />);
    expect(await screen.findByText("continuity.detail.previewPending")).toBeTruthy();
  } finally {
    Object.assign(mockTransition.transition, saved);
  }
});

test("native continuity detail renders all four preview sections", async () => {
  render(<ParentContinuityDetail />);
  expect(await screen.findByText("continuity.previewSections.shared")).toBeTruthy();
  expect(screen.getByText("continuity.previewSections.private")).toBeTruthy();
  expect(screen.getByText("continuity.previewSections.review")).toBeTruthy();
  expect(screen.getByText("continuity.previewSections.unavailable")).toBeTruthy();
});

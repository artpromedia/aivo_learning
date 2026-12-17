import * as React from "react";
import { render, waitFor } from "@testing-library/react-native";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "learner",
    scenario: "populated",
    navigate: jest.fn(),
    setScreen: jest.fn(),
    currentUser: { userId: "learner-1", role: "learner", tenantId: "t1" },
  }),
  useSessionUserId: () => "learner-1",
  useLearnerApiId: () => "learner-1",
}));

jest.mock("@mobile/i18n", () => {
  const en = require("../../../../web/messages/en.json");
  const get = (obj: unknown, p: string): unknown =>
    p.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), obj);
  const format = (tpl: string, vars?: Record<string, unknown>) =>
    vars ? tpl.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`)) : tpl;
  return {
    useLocale: () => ({ locale: "en", dir: "ltr", isRTL: false }),
    useTranslations: (ns?: string) => (key: string, vars?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const val = get(en, full);
      return typeof val === "string" ? format(val, vars) : full;
    },
  };
});

jest.mock("@mobile/lib/offline", () => ({
  currentDurableAccount: () => "learner-1",
}));

jest.mock("@mobile/lib/learning-experience/capabilities", () => ({
  useLearningExperienceAvailability: () => true,
}));

jest.mock("@mobile/lib/learning-experience/api", () => ({
  getOfflineCatalog: jest.fn(async () => ({
    ok: true,
    data: {
      packages: [
        {
          packageId: "pkg-1",
          version: "1.0.0",
          title: "Fractions pack",
          totalBytes: 102400,
          languages: ["en"],
          accessModes: ["tap"],
          objectives: [],
          worksOffline: ["practice"],
          notAvailableOffline: [],
        },
      ],
    },
  })),
  listPortfolio: jest.fn(async () => ({ ok: true, data: { entries: [] } })),
  getPortfolio: jest.fn(async () => ({ ok: true, data: { entries: [] } })),
  getSharedPortfolio: jest.fn(async () => ({ ok: true, data: { entries: [] } })),
  getSupportAudiences: jest.fn(async () => ({ ok: true, data: { audiences: [] } })),
  createOfflineGrant: jest.fn(),
  getOfflineManifestKeys: jest.fn(),
  markOfflineGrantReady: jest.fn(),
  contactOfflineGrant: jest.fn(),
  reconcileOfflineGrant: jest.fn(),
  removeOfflineGrant: jest.fn(),
  completeOfflineSession: jest.fn(),
}));

jest.mock("@mobile/lib/learning-experience/persistence", () => ({
  getOrCreateOfflineDeviceId: jest.fn(async () => "dev-1"),
  offlineOperationStore: { list: jest.fn(async () => []) },
  offlinePackageStore: { list: jest.fn(async () => []), get: jest.fn(async () => null) },
}));

jest.mock("@mobile/lib/learning-experience/nativeFileSystem", () => ({
  hashOfflinePackageFile: jest.fn(async () => "hash"),
  nativeOfflinePackageFileSystem: {},
}));

jest.mock("@mobile/lib/learning-experience/manifestSignatureVerifier", () => ({
  productionManifestSignatureVerifier: jest.fn(async () => true),
}));

import { LearnerPortfolio } from "@mobile/screens/LearnerPortfolio";
import { LearnerDownloadsLifecycle } from "@mobile/screens/LearnerDownloads";

function flattenStyle(style: unknown): Record<string, unknown> {
  if (!style) return {};
  if (typeof style === "function") return flattenStyle((style as (state: { pressed: boolean }) => unknown)({ pressed: false }));
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flattenStyle));
  return typeof style === "object" ? (style as Record<string, unknown>) : {};
}

describe("P7 mobile LearnerPortfolio and LearnerDownloads Stage design system", () => {
  test("LearnerPortfolio uses Stage background token", () => {
    const view = render(<LearnerPortfolio />);
    const root = view.getByTestId("learner-portfolio-root");
    const style = flattenStyle(root.props.contentContainerStyle);
    expect(style.backgroundColor).toBe(T.themes.light.background);
  });

  test("LearnerDownloads uses Stage background token and >= 64dp interactive targets", async () => {
    const view = render(<LearnerDownloadsLifecycle verifier={jest.fn(async () => true)} />);
    await waitFor(() => expect(view.queryByTestId("offline-download-pkg-1")).toBeTruthy());

    const root = view.getByTestId("learner-downloads-root");
    const rootStyle = flattenStyle(root.props.contentContainerStyle);
    expect(rootStyle.backgroundColor).toBe(T.themes.light.background);

    const downloadBtn = view.getByTestId("offline-download-pkg-1");
    const btnStyle = flattenStyle(downloadBtn.props.style);
    expect(btnStyle.minHeight).toBeGreaterThanOrEqual(64);
  });
});

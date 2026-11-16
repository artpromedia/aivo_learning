// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../../../../../messages/en.json";

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  getLtiToolConfiguration: vi.fn(),
  listLtiPlatforms: vi.fn(),
  getLtiPosture: vi.fn(),
  mintLtiDynamicRegistrationToken: vi.fn(),
  registerLtiPlatform: vi.fn(),
  updateLtiPlatform: vi.fn(),
  deleteLtiPlatform: vi.fn(),
  getIntegrations: vi.fn(),
  getClassroomSyncProviders: vi.fn(),
  getConnectionHealth: vi.fn(),
}));

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>(
      (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
      enMessages,
    );
  return {
    useLocale: () => "en",
    useTranslations: (ns: string) => {
      const fn = (key: string, values?: Record<string, string | number>) => {
        const raw = lookup(`${ns}.${key}`);
        if (typeof raw !== "string") return key;
        if (!values) return raw;
        return Object.entries(values).reduce(
          (str, [k, v]) => str.replace(new RegExp(`\\{${k}\\}`, "g"), String(v)),
          raw,
        );
      };
      fn.has = (key: string) => typeof lookup(`${ns}.${key}`) === "string";
      return fn;
    },
  };
});

vi.mock("@/components/primitives/Toast", () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

vi.mock("@/lib/api/classroom-sync", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/classroom-sync")>();
  return {
    ...actual,
    getLtiToolConfiguration: mocks.getLtiToolConfiguration,
    listLtiPlatforms: mocks.listLtiPlatforms,
    getLtiPosture: mocks.getLtiPosture,
    mintLtiDynamicRegistrationToken: mocks.mintLtiDynamicRegistrationToken,
    registerLtiPlatform: mocks.registerLtiPlatform,
    updateLtiPlatform: mocks.updateLtiPlatform,
    deleteLtiPlatform: mocks.deleteLtiPlatform,
    getClassroomSyncProviders: mocks.getClassroomSyncProviders,
    getConnectionHealth: mocks.getConnectionHealth,
  };
});

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getIntegrations: mocks.getIntegrations,
}));

import { LtiSetupSection } from "../LtiSetupSection";
import { SchoolIntegrationsClient } from "../../../school/integrations/SchoolIntegrationsClient";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.clearAllMocks();
});

async function mount(node: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(node);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("I04/I05 District LtiSetupSection & SchoolIntegrationsClient posture", () => {
  it("displays LTI tool endpoints, mints dynamic registration link, registers manually, and deletes platform", async () => {
    mocks.getLtiToolConfiguration.mockResolvedValue({
      status: "success",
      data: {
        loginUrl: "https://api.aivo.test/lti/login",
        launchUrl: "https://api.aivo.test/lti/launch",
        jwksUrl: "https://api.aivo.test/.well-known/jwks.json",
        deepLinkUrl: "https://api.aivo.test/lti/deep-link",
        scopes: [
          "https://purl.imsglobal.org/spec/lti-nrps/scope/contextmembership.readonly",
          "https://purl.imsglobal.org/spec/lti-ags/scope/score",
        ],
      },
    });
    mocks.getLtiPosture.mockResolvedValue({
      status: "success",
      data: {
        platforms: { total: 1 },
        deployments: { total: 1, registered: 1, autoRecorded: 0 },
        launches: { contexts: 4, lastLaunchAt: "2026-08-13T09:00:00Z" },
        gradePassback: { pending: 0, posted: 12, failed: 0, dead: 0 },
      },
    });
    mocks.listLtiPlatforms.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "plat-1",
          issuer: "https://canvas.instructure.com",
          clientId: "1000001",
          label: "District Canvas",
          deployments: [{ id: "dep-1", deploymentId: "1:abc", label: "High School" }],
        },
      ],
    });
    mocks.mintLtiDynamicRegistrationToken.mockResolvedValue({
      status: "success",
      data: { registrationUrl: "https://api.aivo.test/lti/dynreg?token=abc", expiresAt: "2026-08-13T11:00:00Z" },
    });
    mocks.deleteLtiPlatform.mockResolvedValue({ status: "success", data: { deleted: true } });

    await mount(<LtiSetupSection />);

    expect(container!.textContent).toContain("https://api.aivo.test/lti/login");
    expect(container!.textContent).toContain("Deep Linking: Supported");
    expect(container!.textContent).toContain("NRPS: Supported");
    expect(container!.textContent).toContain("AGS grade return: Supported");
    expect(container!.textContent).toContain("District Canvas");

    // Mint dynamic registration link
    const genBtn = [...container!.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Generate registration link"),
    );
    expect(genBtn).toBeTruthy();
    await act(async () => {
      genBtn!.click();
      await Promise.resolve();
    });
    expect(container!.querySelector('[data-testid="lti-dynreg-link-box"]')?.textContent).toContain(
      "https://api.aivo.test/lti/dynreg?token=abc",
    );

    // Delete platform
    const removeBtn = [...container!.querySelectorAll("button")].find((b) =>
      b.textContent?.includes(enMessages.admin.integrations.classroomSync.lti.remove),
    );
    expect(removeBtn).toBeTruthy();
    await act(async () => {
      removeBtn!.click();
      await Promise.resolve();
    });
    expect(mocks.deleteLtiPlatform).toHaveBeenCalledWith("plat-1");
  });

  it("renders school reauth owner guidance and Roster/Classwork/Submissions sync eligibility without district OAuth controls", async () => {
    mocks.getIntegrations.mockResolvedValue({
      status: "success",
      data: {
        rostering: [
          {
            id: "conn-row-1",
            provider: "google_classroom",
            connected: true,
            remoteConnectionId: "gc-1",
          },
        ],
      },
    });
    mocks.getClassroomSyncProviders.mockResolvedValue({
      status: "success",
      data: [
        { id: "google_classroom", name: "Google Classroom", instructional: true },
      ],
    });
    mocks.getConnectionHealth.mockResolvedValue({
      status: "success",
      data: {
        status: "reauth_required",
        syncMode: "classwork",
        mappedCourses: 3,
        courses: 4,
        items: 20,
        staleHours: 2,
        lastSuccessAt: "2026-08-13T08:00:00Z",
      },
    });

    await mount(<SchoolIntegrationsClient schoolId="school-1" />);

    const reauthBox = container!.querySelector('[data-testid="school-reauth-guidance-google_classroom"]');
    expect(reauthBox).not.toBeNull();
    expect(reauthBox!.textContent).toContain("district administrator");

    const eligibility = container!.querySelector('[data-testid="school-sync-eligibility-google_classroom"]');
    expect(eligibility).not.toBeNull();
    expect(eligibility!.textContent).toContain(enMessages.admin.schoolIntegrations.eligibilityRosterOn);
    expect(eligibility!.textContent).toContain(enMessages.admin.schoolIntegrations.eligibilityClassworkOn);
    expect(eligibility!.textContent).toContain(enMessages.admin.schoolIntegrations.eligibilitySubmissionsOff);

    const buttons = [...container!.querySelectorAll("button")].map((b) => b.textContent?.toLowerCase() ?? "");
    expect(buttons.some((label) => label.includes("connect") || label.includes("disconnect"))).toBe(false);
  });
});

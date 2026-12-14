/**
 * D15 Phase 0 — S9 (IA-9, IA-10):
 *  - IA-9: IepCreate keeps every entry the server did not save on the device
 *    after a partial canonical save, names which entries still need entering
 *    on the web, and links to the web IEP workspace.
 *  - IA-10: CanonicalIepRoute replaces the "Canonical IEP records are not
 *    enabled for this organization." jargon with a plain message that the plan
 *    opens on the web and a working link to it, across all ten locales.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

const mockOpenBrowser = jest.fn(async () => ({ type: "opened" }));
jest.mock("expo-web-browser", () => ({
  openBrowserAsync: (...args: unknown[]) => mockOpenBrowser(...args),
}));

jest.mock("@mobile/auth", () => ({
  signIn: jest.fn(async () => ({ ok: false })),
  verifyMfa: jest.fn(async () => ({ ok: false })),
  pinLogin: jest.fn(async () => ({ ok: false })),
  signOut: jest.fn(async () => undefined),
  acceptInviteWithPassword: jest.fn(async () => ({ ok: false })),
  setActiveRole: jest.fn(),
  currentActiveRole: jest.fn(() => "teacher"),
  accessTokenExpiresAt: () => null,
  ensureFreshToken: jest.fn(async () => "ok"),
  restoreSession: jest.fn(async () => ({
    userId: "teacher-1",
    role: "teacher",
    tenantId: "tenant-1",
    firstName: "Alma",
    availableRoles: ["teacher"],
  })),
}));

const mockMemStore = new Map<string, string>();
const mockRemoveItem = jest.fn(async (k: string) => {
  mockMemStore.delete(k);
});
const mockSetItem = jest.fn(async (k: string, v: string) => {
  mockMemStore.set(k, v);
});
jest.mock("@mobile/lib/secureStorage", () => ({
  secureKeyValueStore: {
    getItem: jest.fn(async (k: string) => mockMemStore.get(k) ?? null),
    setItem: (...a: [string, string]) => mockSetItem(...a),
    removeItem: (...a: [string]) => mockRemoveItem(...a),
  },
}));

const mockSaveWizardToCanonical = jest.fn();
jest.mock("@mobile/lib/iepCanonicalAuthoring", () => ({
  saveWizardToCanonical: (...a: unknown[]) => mockSaveWizardToCanonical(...a),
  importReviewToCanonical: jest.fn(),
}));

const notEnabled = () =>
  Promise.resolve({
    status: "error",
    error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "not enabled", ref: "AIVO-IEP-CANONICAL-OFF" },
  });

const mockGetCanonicalLearnerOverview = jest.fn(() => notEnabled());
const mockGetCanonicalFamilyOverview = jest.fn(() => notEnabled());
jest.mock("@mobile/lib/api/iepCanonical", () => ({
  getCanonicalLearnerOverview: (id: string) => mockGetCanonicalLearnerOverview(id),
  getCanonicalFamilyOverview: (id: string) => mockGetCanonicalFamilyOverview(id),
  onCanonicalAccessDenied: () => () => {},
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      listAuthorableLearners: jest.fn(async () => ({
        status: "success",
        data: [{ id: "l-1", name: "Ana Reed", initials: "AR", avatarColor: "#7C3AED", grade: "Grade 3", hasActive: false, hasDraft: false }],
      })),
      listIepPeople: jest.fn(async () => ({ status: "success", data: [] })),
      listLearnersForParent: jest.fn(async () => ({
        status: "success",
        data: [{ id: "l-1", firstName: "Ana", lastName: "Reed" }],
      })),
      createIepDraft: jest.fn(async () => ({ status: "success", data: { learnerId: "l-1" } })),
    },
  };
});

import { AppProvider, useApp } from "@mobile/AppContext";
import { IepCreate } from "@mobile/screens/IepCreate";
import { CanonicalIepRoute } from "@mobile/components/mobile-foundation/CanonicalIepRoute";

function WithLearner({ id, name, children }: { id: string; name: string; children: React.ReactNode }) {
  const { detail, setDetail } = useApp();
  React.useEffect(() => {
    setDetail({ kind: "learner", id, title: name });
  }, [id, name, setDetail]);
  return detail ? <>{children}</> : null;
}

beforeEach(() => {
  mockMemStore.clear();
  mockRemoveItem.mockClear();
  mockSetItem.mockClear();
  mockOpenBrowser.mockClear();
  mockSaveWizardToCanonical.mockReset();
  mockGetCanonicalLearnerOverview.mockReset().mockImplementation(() => notEnabled());
  mockGetCanonicalFamilyOverview.mockReset().mockImplementation(() => notEnabled());
});

describe("D15 Phase 0 S9 (IA-9) — IepCreate preserves unsaved entries on device", () => {
  it("keeps unsaved entries on device after a partial canonical save and links to the web IEP", async () => {
    mockSaveWizardToCanonical.mockResolvedValue({
      kind: "saved",
      versionId: "v-1",
      contentHash: "h-1",
      submitted: false,
      notSavedHere: ["services", "eligibility"],
    });

    render(
      <AppProvider>
        <IepCreate />
      </AppProvider>,
    );

    fireEvent.press(await screen.findByTestId("iep-create-learner-l-1"));
    // Advance to services step (step index 4) and add a service entry that canonical save cannot persist.
    fireEvent.press(screen.getByText("Next")); // levels
    fireEvent.press(screen.getByText("Next")); // goals
    fireEvent.press(screen.getByText("Next")); // accom
    fireEvent.press(screen.getByText("Next")); // services
    fireEvent.press(await screen.findByText("Add service"));
    fireEvent.changeText(await screen.findByLabelText("Service"), "Speech therapy");

    // Save draft triggers validation jump to dates step for required primary eligibility.
    fireEvent.press(screen.getByText("Save draft"));
    fireEvent.changeText(await screen.findByLabelText("Primary eligibility"), "Specific learning disability");
    fireEvent.press(screen.getByText("Save draft"));

    expect(await screen.findByTestId("iep-create-canonical-saved")).toBeTruthy();
    expect(screen.getByTestId("iep-create-not-saved-here")).toBeTruthy();

    // Crucial IA-9 invariant: the local draft MUST NOT be wiped when entries were not saved to the server.
    expect(mockRemoveItem).not.toHaveBeenCalledWith("aivo.iep.createDraft");
    const retainedRaw = mockMemStore.get("aivo.iep.createDraft");
    expect(retainedRaw).toBeTruthy();
    const retained = JSON.parse(retainedRaw!) as {
      draft: { learnerId: string; eligibilityPrimary: string; services: Array<{ name: string }> };
      pendingWebEntry?: string[];
    };
    expect(retained.draft.learnerId).toBe("l-1");
    expect(retained.draft.eligibilityPrimary).toBe("Specific learning disability");
    expect(retained.draft.services).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "Speech therapy" })]),
    );
    expect(retained.pendingWebEntry).toEqual(["services", "eligibility"]);

    // Offers a working link to open the learner's IEP on the web to finish entering the remaining items.
    const webBtn = screen.getByTestId("iep-create-open-web");
    fireEvent.press(webBtn);
    await waitFor(() => expect(mockOpenBrowser).toHaveBeenCalledTimes(1));
    expect(String(mockOpenBrowser.mock.calls[0][0])).toContain("/learners/l-1/iep");
  });

  it("clears the local draft when every entry was saved to the canonical record (notSavedHere is empty)", async () => {
    mockSaveWizardToCanonical.mockResolvedValue({
      kind: "saved",
      versionId: "v-1",
      contentHash: "h-1",
      submitted: false,
      notSavedHere: [],
    });

    render(
      <AppProvider>
        <IepCreate />
      </AppProvider>,
    );

    fireEvent.press(await screen.findByTestId("iep-create-learner-l-1"));
    fireEvent.press(screen.getByText("Save draft"));
    fireEvent.changeText(await screen.findByLabelText("Primary eligibility"), "SLD");
    fireEvent.press(screen.getByText("Save draft"));

    expect(await screen.findByTestId("iep-create-canonical-saved")).toBeTruthy();
    expect(mockRemoveItem).toHaveBeenCalledWith("aivo.iep.createDraft");
  });
});

describe("D15 Phase 0 S9 (IA-10) — CanonicalIepRoute plain web message & link in all 10 locales", () => {
  it("family audience on legacy tenant shows plain web message and working link to /parent/learners/:id/iep", async () => {
    render(
      <AppProvider>
        <WithLearner id="l-1" name="Ana Reed">
          <CanonicalIepRoute audience="family" render={() => null} />
        </WithLearner>
      </AppProvider>,
    );

    const btn = await screen.findByTestId("canonical-open-web-iep", {}, { timeout: 1500 });
    expect(screen.queryByText(/Canonical IEP records are not enabled/i)).toBeNull();
    expect(screen.getByText(/opens on the web/i)).toBeTruthy();

    fireEvent.press(btn);
    await waitFor(() => expect(mockOpenBrowser).toHaveBeenCalledTimes(1));
    expect(String(mockOpenBrowser.mock.calls[0][0])).toContain("/parent/learners/l-1/iep");
  });

  it("staff audience on legacy tenant shows plain web message and working link to /learners/:id/iep", async () => {
    render(
      <AppProvider>
        <WithLearner id="l-1" name="Ana Reed">
          <CanonicalIepRoute audience="learner" render={() => null} />
        </WithLearner>
      </AppProvider>,
    );

    const btn = await screen.findByTestId("canonical-open-web-iep", {}, { timeout: 1500 });
    expect(screen.queryByText(/Canonical IEP records are not enabled/i)).toBeNull();
    expect(screen.getByText(/opens on the web/i)).toBeTruthy();

    fireEvent.press(btn);
    await waitFor(() => expect(mockOpenBrowser).toHaveBeenCalledTimes(1));
    const url = String(mockOpenBrowser.mock.calls[0][0]);
    expect(url).toContain("/learners/l-1/iep");
    expect(url).not.toContain("/parent/learners/");
  });

  it("all 10 mobile locales replace canonical jargon with plain web message and provide openPlanOnWeb", () => {
    const messagesDir = path.resolve(__dirname, "../../messages");
    const locales = ["en", "es", "fr", "de", "pt", "ar", "hi", "ja", "ko", "zh"];
    const jargon = /Canonical IEP|canónico|canonique|Kanonische|正規 IEP|规范 IEP|정식 IEP|प्रामाणिक IEP|المعتمدة/i;
    for (const loc of locales) {
      const data = JSON.parse(fs.readFileSync(path.join(messagesDir, `${loc}.json`), "utf8")) as {
        mobileFoundation: { canonicalNotEnabled?: string; openPlanOnWeb?: string };
      };
      expect(typeof data.mobileFoundation.canonicalNotEnabled).toBe("string");
      expect(data.mobileFoundation.canonicalNotEnabled!.trim().length).toBeGreaterThan(8);
      expect(data.mobileFoundation.canonicalNotEnabled).not.toMatch(jargon);
      expect(typeof data.mobileFoundation.openPlanOnWeb).toBe("string");
      expect(data.mobileFoundation.openPlanOnWeb!.trim().length).toBeGreaterThan(2);
    }
  });
});

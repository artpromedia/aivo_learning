// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { URL as NodeURL } from "node:url";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FamilyPage from "../[learnerId]/iep/page";
import ParentPage from "../../parent/learners/[learnerId]/iep/page";

const api = vi.hoisted(() => ({
  user: vi.fn(), cutover: vi.fn(), flags: vi.fn(),
  overview: vi.fn(), consents: vi.fn(), decide: vi.fn(), drafts: vi.fn(),
  living: vi.fn(), team: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getSession: api.user, getCurrentUser: api.user }));
vi.mock("@/server/services/iep/cutover", () => ({ isIepCanonicalEnabledForTenant: api.cutover }));
vi.mock("@/server/services/tenant-flags", () => ({ resolveWebTenantFlags: api.flags }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url); } }));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/api/iepCanonical", async (load) => ({
  ...await load<typeof import("@/lib/api/iepCanonical")>(),
  getCanonicalFamilyOverview: api.overview, listConsents: api.consents,
  decideConsent: api.decide, listFamilyDrafts: api.drafts,
}));
vi.mock("@/lib/api", () => {
  const empty = async () => ({ status: "success", data: [] });
  return {
    getLivingIep: api.living, getIepTeam: api.team,
    listIepVersions: empty, listIepNotifications: empty, listIepComments: empty, listIepRecommendations: empty,
  };
});

const learnerId = "sample-anon";
const guardian = { id: "guardian", role: "parent", tenantId: "district" };
const params = Promise.resolve({ learnerId });
const goal = "Request a turn";
const consent = {
  id: "change", learnerId, planId: "plan", versionId: "v4", kind: "amendment", state: "pending",
  consentText: "Original text for the proposed change.", language: "en",
  requestedAt: "2026-09-01T10:00:00Z",
};
const success = (data: unknown) => ({ status: "success", data });

beforeEach(() => {
  vi.clearAllMocks();
  api.user.mockResolvedValue(guardian);
  api.overview.mockResolvedValue(success({
    learnerId, learnerName: "Sample", planStatus: "in_force",
    version: { id: "v4", versionNumber: 4, effectiveStart: "2026-01-01" },
    goals: [{ id: "goal", statement: goal, domain: "Communication", progress: "Tracking" }],
    meetings: [], notices: [], consentsPending: [],
  }));
  api.consents.mockResolvedValue(success([consent]));
  api.drafts.mockResolvedValue(success({ drafts: [] }));
  api.decide.mockResolvedValue(success({ ...consent, state: "declined" }));
  api.living.mockResolvedValue(success({
    learnerId, learnerName: "Sample", plaafp: [], services: [], meetings: [], accommodations: [],
    goals: [{ id: "goal", domain: "Communication", text: goal }],
    signers: ["other", guardian.id].map(id => ({ id, personId: id, name: "Example", role: "Parent" })),
  }));
  api.team.mockResolvedValue(success({
    currentVersionId: "v4", lifecycleState: "signature_pending",
    approval: { members: [{ personId: guardian.id, name: "Example", active: true, signatureRequired: true }] },
  }));
});
afterEach(cleanup);

async function openPlan(canonical: boolean, enabled: boolean, locale = "en") {
  api.cutover.mockResolvedValue(canonical);
  api.flags.mockResolvedValue({ oneProductIep: enabled, oneProductFamily: !enabled });
  const page = await (canonical ? FamilyPage : ParentPage)({ params });
  const url = new NodeURL(`../../../../messages/${locale}.json`, import.meta.url);
  const messages = JSON.parse(readFileSync(url, "utf8"));
  render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC" onError={error => { throw error; }}>
      {page}
    </NextIntlClientProvider>,
  );
  return messages;
}

describe("IEP presentation on the family's selected plan", () => {
  it("preserves the family projection and the binding of a decision in both presentations", async () => {
    for (const enabled of [false, true]) {
      const messages = await openPlan(true, enabled);
      await screen.findByText(consent.consentText);
      expect(screen.getByText(goal)).toBeTruthy();
      expect(api.overview).toHaveBeenCalledWith(learnerId);
      expect(api.consents).toHaveBeenCalledWith(learnerId);
      expect(api.drafts).toHaveBeenCalledWith(learnerId);
      expect(api.living).not.toHaveBeenCalled();
      expect(api.decide).not.toHaveBeenCalled();
      const heading = screen.getByRole("heading", { name: enabled ? messages.iep.parentReviewCanonical.goalsHeading : "Goals" });
      expect(heading.id).toBe("family-goals-heading");
      expect(screen.getAllByRole("main")).toHaveLength(1);
      fireEvent.click(screen.getByRole("button", { name: messages.familyIep.decide.consent.control.decline }));
      expect(api.decide).toHaveBeenCalledWith(consent.id, "declined");
      await screen.findByText("Earlier consent decisions");
      cleanup();
      vi.clearAllMocks();
    }
  });

  it("retains only the guardian's own signature action and the text size control on the legacy plane", async () => {
    for (const enabled of [false, true]) {
      const messages = await openPlan(false, enabled);
      await screen.findByTestId("sign-own-row-guardian");
      expect(screen.queryByTestId("sign-own-row-other")).toBeNull();
      expect(screen.getByText(goal)).toBeTruthy();
      expect(api.living).toHaveBeenCalledWith(learnerId);
      expect(api.team).toHaveBeenCalledWith(learnerId);
      expect(api.overview).not.toHaveBeenCalled();
      expect(api.consents).not.toHaveBeenCalled();
      expect(api.drafts).not.toHaveBeenCalled();
      fireEvent.click(screen.getByTestId("iep-larger-text-toggle"));
      expect(screen.getByTestId("parent-iep-workspace").getAttribute("data-text-scale")).toBe("large");
      const sections = screen.queryByRole("navigation", { name: messages.staffIep.author.edit.navLabel });
      expect(Boolean(sections)).toBe(enabled);
      cleanup();
    }
  });

  it.each(["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"])(
    "links to existing sections only, using the %s catalogue on both planes", async (locale) => {
      for (const canonical of [true, false]) {
        const messages = await openPlan(canonical, true, locale);
        await screen.findByText(goal);
        const nav = screen.getByRole("navigation", { name: messages.staffIep.author.edit.navLabel });
        expect(nav.lang).toBe(locale);
        const links = within(nav).getAllByRole("link");
        expect(links.map(a => a.getAttribute("href"))).toEqual(canonical
          ? ["#family-consent-heading", "#family-goals-heading", "#family-notices-heading", "#family-meetings-heading"]
          : ["#plan-next-step", "#goals", "#supports", "#services", "#meetings"]);
        for (const link of links) {
          expect(document.querySelector(link.getAttribute("href")!)).toBeTruthy();
          expect(link.textContent?.trim()).toBeTruthy();
        }
        cleanup();
      }
    },
  );

  it("does not read a presentation flag before sign-in, parent admission or the existing cutover redirects", async () => {
    api.user.mockResolvedValue(null);
    for (const page of [FamilyPage, ParentPage]) await expect(page({ params })).rejects.toThrow("/signin");
    api.user.mockResolvedValue({ ...guardian, role: "caregiver" });
    render(await FamilyPage({ params }));
    expect(screen.getByRole("alert").textContent).toContain("parents and guardians");
    expect(api.cutover).not.toHaveBeenCalled();
    api.user.mockResolvedValue(guardian);
    api.cutover.mockResolvedValue(false);
    await expect(FamilyPage({ params })).rejects.toThrow(`/parent/learners/${learnerId}/iep`);
    api.cutover.mockResolvedValue(true);
    await expect(ParentPage({ params })).rejects.toThrow(`/family/${learnerId}/iep`);
    expect(api.flags).not.toHaveBeenCalled();
    await FamilyPage({ params });
    expect(api.flags).toHaveBeenCalledTimes(1);
    expect(api.flags).toHaveBeenCalledWith(guardian.tenantId);
  });

  it("offers no section links or consent text after the family read is refused", async () => {
    api.overview.mockResolvedValue({ status: "error", error: { code: "SVC_403" } });
    await openPlan(true, true);
    await screen.findByText("Access not permitted");
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByText(consent.consentText)).toBeNull();
    expect(api.drafts).not.toHaveBeenCalled();
    expect(screen.getByRole("main")).toBeTruthy();
  });
});

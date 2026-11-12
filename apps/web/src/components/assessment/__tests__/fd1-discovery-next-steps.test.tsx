// @vitest-environment jsdom
/**
 * FD-1 surfaces: the contributor "what happens next" panel, the guardian
 * consent blocker card and the learner "Discovery is ready" card. Each renders
 * only from the canonical readiness projection, in all 10 locales, and passes
 * axe.
 */
import * as React from "react";
import { createRequire } from "node:module";
import { waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BaselineReadiness } from "@/lib/api";
import { renderWithIntl, messagesFor, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";

const getBaselineReadiness = vi.fn();
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getBaselineReadiness: (...args: unknown[]) => getBaselineReadiness(...args),
}));
/** The adult's own obligations (`GET /next-action`). Default: none. */
const noObligations = { status: "success", data: { obligations: [] } };
const getAdultNextAction = vi.fn();
vi.mock("@/lib/api/onboarding-projection", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/onboarding-projection")>()),
  getAdultNextAction: (...args: unknown[]) => getAdultNextAction(...args),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { ContributionNextSteps } = await import("../ContributionNextSteps");
const { GuardianConsentCard } = await import("@/components/parent/readiness/GuardianConsentCard");
const { DiscoveryReadyCard } = await import("@/components/learner/DiscoveryReadyCard");

const require = createRequire(import.meta.url);
const nextRequire = createRequire(require.resolve("eslint-config-next"));
const a11yRequire = createRequire(nextRequire.resolve("eslint-plugin-jsx-a11y"));
const axe = a11yRequire("axe-core") as {
  run: (element: HTMLElement, options: unknown) => Promise<{ violations: { id: string; nodes: unknown[] }[] }>;
};
const axeClean = async (el: HTMLElement) =>
  (await axe.run(el, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations;

const renders: IntlRender[] = [];
beforeEach(() => {
  getAdultNextAction.mockResolvedValue(noObligations);
});
afterEach(() => {
  while (renders.length) renders.pop()?.unmount();
  getBaselineReadiness.mockReset();
  getAdultNextAction.mockReset();
});

function readiness(over: Partial<BaselineReadiness> = {}): BaselineReadiness {
  return {
    learnerId: "l-1",
    requirementSetId: "set-1",
    requirementSetVersion: 1,
    policyHash: "sha256:x",
    canStart: false,
    canFinalize: false,
    status: "waiting_for_required_inputs",
    required: [],
    optional: [],
    blockers: [],
    nextActions: [],
    evaluatedAt: "2026-11-06T00:00:00.000Z",
    readinessVersion: "baseline-readiness-2.0",
    ...over,
  };
}

const teacherRow = {
  requirementId: "req-t",
  evidenceType: "teacher_assessment",
  scope: "member_specific",
  relationshipId: "rel-t",
  member: { id: "t-1", displayName: "T", role: "teacher" },
  relationshipStatus: "accepted",
  assessmentStatus: "submitted_sync_pending",
  syncStatus: "canonical_pending" as const,
  completionStatus: "pending" as const,
  dueAt: null,
  waiverAllowed: true,
  source: "parent",
  blockingReason: null,
};

async function mount(ui: React.ReactElement, locale: (typeof WEB_LOCALES)[number] = "en") {
  const r = await renderWithIntl(ui, { locale, messages: await messagesFor(locale) });
  renders.push(r);
  return r;
}

describe("ContributionNextSteps", () => {
  it("says what a syncing teacher input counts toward and that discovery still waits", async () => {
    getBaselineReadiness.mockResolvedValue({ status: "success", data: readiness({ required: [teacherRow] }) });
    const r = await mount(<ContributionNextSteps learnerId="l-1" learnerName="Ada" role="teacher" />);
    await waitFor(() => expect(r.container.querySelector("[data-readiness-state]")).not.toBeNull());
    const status = r.container.querySelector("[data-readiness-state]")!;
    expect(status.getAttribute("data-readiness-state")).toBe("waiting");
    expect(status.getAttribute("data-counted")).toBe("required_syncing");
    expect(r.container.textContent).toContain("It counts once it’s confirmed.");
    expect(getBaselineReadiness).toHaveBeenCalledWith("l-1");
    expect(await axeClean(r.container)).toEqual([]);
  });

  it("shows Ready only when the server says canStart", async () => {
    getBaselineReadiness.mockResolvedValue({
      status: "success",
      data: readiness({ canStart: true, status: "ready", optional: [{ ...teacherRow, member: { id: "c", displayName: "C", role: "caregiver" } }] }),
    });
    const r = await mount(<ContributionNextSteps learnerId="l-1" learnerName="Ada" role="caregiver" />);
    await waitFor(() => expect(r.container.textContent).toContain("Ready: the family can start discovery."));
    expect(r.container.querySelector("[data-counted]")!.getAttribute("data-counted")).toBe("optional");
  });

  describe("a requirement addressed to any teacher (readiness has no row for this teacher yet)", () => {
    const owed = { requirementId: "req-any", evidenceType: "teacher_assessment", required: true, completionStatus: "pending", counted: false };

    it("a required submission that is still syncing is not told discovery does not wait for it", async () => {
      getBaselineReadiness.mockResolvedValue({ status: "success", data: readiness() });
      getAdultNextAction.mockResolvedValue({ status: "success", data: { obligations: [owed] } });
      const r = await mount(<ContributionNextSteps learnerId="l-1" learnerName="Ada" role="teacher" />);
      await waitFor(() => expect(r.container.querySelector("[data-counted]")).not.toBeNull());
      expect(r.container.querySelector("[data-counted]")!.getAttribute("data-counted")).toBe("required_syncing");
      expect(r.container.textContent).toContain("It counts once it’s confirmed.");
      expect(r.container.textContent).not.toContain("Discovery doesn’t wait for it.");
      expect(getAdultNextAction).toHaveBeenCalledWith("l-1");
    });

    it("says it counted once the next action says so", async () => {
      getBaselineReadiness.mockResolvedValue({ status: "success", data: readiness() });
      getAdultNextAction.mockResolvedValue({
        status: "success",
        data: { obligations: [{ ...owed, completionStatus: "completed", counted: true }] },
      });
      const r = await mount(<ContributionNextSteps learnerId="l-1" learnerName="Ada" role="teacher" />);
      await waitFor(() => expect(r.container.querySelector("[data-counted]")).not.toBeNull());
      expect(r.container.querySelector("[data-counted]")!.getAttribute("data-counted")).toBe("required_confirmed");
    });

    it("does not guess when the next action cannot be read: unavailable, with a retry that re-reads both", async () => {
      getBaselineReadiness.mockResolvedValue({ status: "success", data: readiness() });
      getAdultNextAction.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "down" } });
      const r = await mount(<ContributionNextSteps learnerId="l-1" learnerName="Ada" role="teacher" />);
      await waitFor(() => expect(r.container.querySelector("[data-testid=contribution-next-steps-unavailable]")).not.toBeNull());
      expect(r.container.querySelector("[data-counted]")).toBeNull();
      getAdultNextAction.mockResolvedValue({ status: "success", data: { obligations: [owed] } });
      r.container.querySelector("button")!.click();
      await waitFor(() => expect(r.container.querySelector("[data-counted]")).not.toBeNull());
      expect(getBaselineReadiness).toHaveBeenCalledTimes(2);
      expect(r.container.querySelector("[data-counted]")!.getAttribute("data-counted")).toBe("required_syncing");
    });

    it("a member's own readiness row is enough when the next action cannot be read", async () => {
      getBaselineReadiness.mockResolvedValue({ status: "success", data: readiness({ required: [teacherRow] }) });
      getAdultNextAction.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "down" } });
      const r = await mount(<ContributionNextSteps learnerId="l-1" learnerName="Ada" role="teacher" />);
      await waitFor(() => expect(r.container.querySelector("[data-counted]")).not.toBeNull());
      expect(r.container.querySelector("[data-counted]")!.getAttribute("data-counted")).toBe("required_syncing");
    });
  });

  it("a failed read is said plainly with a retry", async () => {
    getBaselineReadiness.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "denied" } });
    const r = await mount(<ContributionNextSteps learnerId="l-1" learnerName="Ada" role="therapist" />);
    await waitFor(() => expect(r.container.textContent).toContain("can’t show where discovery stands"));
    expect(r.container.querySelector("button")?.textContent).toContain("Refresh status");
    expect(await axeClean(r.container)).toEqual([]);
  });

  it.each(WEB_LOCALES)("renders every state with no missing copy in %s", async (locale) => {
    getBaselineReadiness.mockResolvedValue({ status: "success", data: readiness({ status: "needs_parent_decision" }) });
    const r = await mount(<ContributionNextSteps learnerId="l-1" learnerName="Ada" role="teacher" />, locale);
    await waitFor(() => expect(r.container.querySelector("[data-readiness-state]")).not.toBeNull());
    expect(r.intlErrors).toEqual([]);
  });
});

describe("GuardianConsentCard", () => {
  it.each(WEB_LOCALES)("links straight to the consent step (%s)", async (locale) => {
    const r = await mount(<GuardianConsentCard learnerId="l-1" learnerName="Ada" />, locale);
    const link = r.container.querySelector("[data-testid=readiness-guardian-consent-cta]");
    expect(link?.getAttribute("href")).toBe("/onboarding/baseline-adaptive?learnerId=l-1&name=Ada&step=consent");
    expect(r.intlErrors).toEqual([]);
    expect(await axeClean(r.container)).toEqual([]);
  });
});

describe("DiscoveryReadyCard", () => {
  it("opens the learner's discovery when it can start and isn't finished", async () => {
    getBaselineReadiness.mockResolvedValue({
      status: "success",
      data: readiness({ canStart: true, status: "ready", learnerDiscovery: { state: "not_started" } }),
    });
    const r = await mount(<DiscoveryReadyCard learnerId="l-1" />);
    await waitFor(() => expect(r.container.querySelector("[data-testid=learner-discovery-ready]")).not.toBeNull());
    expect(r.container.querySelector("[data-testid=learner-discovery-ready-cta]")?.getAttribute("href")).toBe("/learner/baseline");
    expect(r.container.querySelector("button[aria-label]")?.getAttribute("aria-label")).toBe("Read this aloud");
    expect(await axeClean(r.container)).toEqual([]);
  });

  it.each([
    ["a 403 (assessment-svc not yet allowing learner reads)", { status: "error", error: { code: "SVC_403", message: "x" } }],
    ["an older projection with no learnerDiscovery", { status: "success", data: readiness({ canStart: true, status: "ready" }) }],
    ["a finished discovery", { status: "success", data: readiness({ canStart: true, status: "ready", learnerDiscovery: { state: "complete" } }) }],
    ["canStart false", { status: "success", data: readiness({ learnerDiscovery: { state: "not_started" } }) }],
  ])("renders nothing for %s", async (_label, res) => {
    getBaselineReadiness.mockResolvedValue(res);
    const r = await mount(<DiscoveryReadyCard learnerId="l-1" />);
    await waitFor(() => expect(getBaselineReadiness).toHaveBeenCalled());
    await new Promise((ok) => setTimeout(ok, 0));
    expect(r.container.querySelector("[data-testid=learner-discovery-ready]")).toBeNull();
  });

  it.each(WEB_LOCALES)("has no missing copy in %s", async (locale) => {
    getBaselineReadiness.mockResolvedValue({
      status: "success",
      data: readiness({ canStart: true, status: "ready", learnerDiscovery: { state: "in_progress" } }),
    });
    const r = await mount(<DiscoveryReadyCard learnerId="l-1" />, locale);
    await waitFor(() => expect(r.container.querySelector("[data-testid=learner-discovery-ready]")).not.toBeNull());
    expect(r.intlErrors).toEqual([]);
  });
});

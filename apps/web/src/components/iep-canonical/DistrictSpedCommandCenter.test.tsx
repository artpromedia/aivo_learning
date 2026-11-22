// @vitest-environment jsdom
/**
 * DistrictSpedCommandCenter — the district-aggregate iron rules:
 *   1. No learner identifiers anywhere in rendered output.
 *   2. `count === null` renders its unavailable reason, never 0 (a genuine
 *      absent-state zero renders as a real 0, which is a DIFFERENT fact).
 *   3. The recommendation-pipeline drilldown fails CLOSED on a 403 — named
 *      permission-denied, not a blank section or a crash — while KPI tiles
 *      that already loaded stay visible.
 *   4. The per-learner roster affordance appears only once the district's
 *      drilldown setting is confirmed on.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { DistrictSettings } from "@/lib/api";
import type { DistrictSpedSummaryWire, DistrictRecommendationPipelineWire } from "@/lib/api/iepCanonical";
import enMessages from "../../../messages/en.json";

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

const getDistrictSpedSummary = vi.fn();
const getDistrictRecommendationPipeline = vi.fn();
const getDistrictSettings = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getDistrictSpedSummary: (...a: unknown[]) => getDistrictSpedSummary(...a),
    getDistrictRecommendationPipeline: (...a: unknown[]) => getDistrictRecommendationPipeline(...a),
  };
});
vi.mock("@/lib/api", () => ({
  getDistrictSettings: (...a: unknown[]) => getDistrictSettings(...a),
}));

import { DistrictSpedCommandCenter } from "./DistrictSpedCommandCenter";

const SUMMARY: DistrictSpedSummaryWire = {
  districtId: "d1",
  byLifecycle: {
    team_review: { count: null, unavailableReason: "suppressed_small_cohort" },
    active: { count: 42 },
  },
  overdueAnnualReviews: { count: null, unavailableReason: "suppressed_small_cohort" },
  unsignedActiveVersions: { count: 0 },
  consentsPending: { count: 15 },
};

const PIPELINE: DistrictRecommendationPipelineWire = {
  districtId: "d1",
  byStateMateriality: [{ state: "open", materiality: "material", count: 11 }],
  decisionLatency: [{ materiality: "material", decidedCount: { count: 11 }, p50Hours: 4.2, p90Hours: 20.1 }],
};

function fullSettings(overrides: Partial<DistrictSettings["features"][number]>[] = []): DistrictSettings {
  return {
    notificationPrefs: {},
    ssoConfig: {},
    branding: {},
    featureOverrides: {},
    profile: { name: "Test District", organizationType: "district", organizationTypeLabel: "School district", status: "active", location: null, createdAt: null },
    orgSystem: { kind: "school_system", label: "School system", displayName: "Test District", status: "active" },
    curriculumPolicy: { mode: "location_based", defaultCurriculum: null, allowSchoolOverrides: true, allowManualOverrides: true, unmappedLearnerBehavior: "manual_review", source: "platform_default" },
    notifications: [],
    sso: { enabled: false, provider: null, status: "not_configured" },
    brandingSummary: { displayName: null, primaryColor: null, hasLogo: false, source: "default" },
    features: overrides.map((o) => ({ key: "perLearnerDrilldown", enabled: false, source: "district" as const, ...o })),
    provisioningPolicy: { districtLearnerProvisioning: true, schoolLearnerProvisioning: true, teacherLearnerProvisioning: true, bulkImport: true, parentConnectionRequired: false, source: "platform_default" },
    license: { plan: null, licensingTier: null, status: "active", seatsTotal: null, seatsAllocated: null, seatsUsed: null, seatsRemaining: null, utilizationPct: null, periodEnd: null, source: "tenant" },
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getDistrictSpedSummary.mockReset().mockResolvedValue({ status: "success", data: SUMMARY });
  getDistrictRecommendationPipeline.mockReset().mockResolvedValue({ status: "success", data: PIPELINE });
  getDistrictSettings.mockReset().mockResolvedValue({ status: "success", data: fullSettings([{ enabled: false }]) });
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
    root!.render(el);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}
const text = () => container!.textContent ?? "";
function ariaLabelled(pattern: RegExp): Element {
  const found = [...container!.querySelectorAll("[aria-label]")].find((el) => pattern.test(el.getAttribute("aria-label") ?? ""));
  if (!found) throw new Error(`No element with aria-label matching ${pattern}. Full text: ${text()}`);
  return found;
}

describe("DistrictSpedCommandCenter — no learner identifiers in aggregates", () => {
  it("never renders a UUID or a 'Learner …' label — this screen only ever holds counts, states, and materiality", async () => {
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    expect(text()).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    expect(text()).not.toContain("Learner ");
  });
});

describe("DistrictSpedCommandCenter — null vs. zero", () => {
  it("a suppressed lifecycle state renders its reason, never 0; a genuinely absent state renders a real 0", async () => {
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    const teamReview = ariaLabelled(/^Team review:/);
    expect(teamReview.getAttribute("aria-label")).toMatch(/unavailable — suppressed/);
    // "draft" has no entry in byLifecycle at all — a genuine zero, not a reason.
    const draft = ariaLabelled(/^Draft:/);
    expect(draft.getAttribute("aria-label")).toMatch(/^Draft: 0\b/);
    const active = ariaLabelled(/^Active:/);
    expect(active.getAttribute("aria-label")).toContain("42");
  });

  it("the suppressed overdue-annual-reviews tile never shows 0; unsigned-active-versions' real 0 is unaffected", async () => {
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    const overdue = ariaLabelled(/^Overdue annual reviews:/);
    expect(overdue.getAttribute("aria-label")).toMatch(/unavailable/);
    const unsigned = ariaLabelled(/^Unsigned active versions:/);
    expect(unsigned.getAttribute("aria-label")).toMatch(/^Unsigned active versions: 0\b/);
  });
});

describe("DistrictSpedCommandCenter — recommendation pipeline drilldown fails closed", () => {
  it("a 403 from the pipeline read renders a NAMED permission-denied panel in that section, not a crash or a blank area — KPI tiles that already loaded stay visible", async () => {
    getDistrictRecommendationPipeline.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    expect(text()).toMatch(/isn't available to your role/i);
    expect(text()).toMatch(/district administrator/i);
    // The summary-driven tiles above are unaffected by the pipeline's 403.
    expect(text()).toContain("Team review");
    expect(text()).toContain("42");
  });

  it("IEP_CANONICAL_NOT_ENABLED on the summary renders the honest not-enabled state, not an error or empty dashboard", async () => {
    getDistrictSpedSummary.mockResolvedValue({ status: "error", error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "off" } });
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    expect(text()).toMatch(/isn't turned on here yet/i);
    expect(text()).not.toMatch(/\berror\b/i);
  });
});

describe("DistrictSpedCommandCenter — per-learner drilldown affordance", () => {
  it("stays OFF (no roster link) while the district's perLearnerDrilldown setting is off", async () => {
    getDistrictSettings.mockResolvedValue({ status: "success", data: fullSettings([{ enabled: false }]) });
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    expect(container!.querySelector('a[href="/admin/district/learners"]')).toBeNull();
    expect(text()).toMatch(/drilldown is off/i);
  });

  it("appears — a real link to the learner roster — only once the setting reads back ON", async () => {
    getDistrictSettings.mockResolvedValue({ status: "success", data: fullSettings([{ enabled: true }]) });
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    expect(container!.querySelector('a[href="/admin/district/learners"]')).toBeTruthy();
  });
});

describe("DistrictSpedCommandCenter — reviewsDueIn30Days & governance boundaries", () => {
  it("renders cohort-suppressed reviewsDueIn30Days honestly without coercing null to 0, and renders real counts when >= 10", async () => {
    getDistrictSpedSummary.mockResolvedValueOnce({
      status: "success",
      data: { ...SUMMARY, reviewsDueIn30Days: { count: null, unavailableReason: "suppressed_small_cohort" } },
    });
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    const suppressedTile = ariaLabelled(/^Annual reviews due in 30 days:/);
    expect(suppressedTile.getAttribute("aria-label")).toMatch(/unavailable — suppressed/);
    expect(suppressedTile.getAttribute("aria-label")).not.toMatch(/:\s*0\b/);
    if (root) act(() => root!.unmount());

    getDistrictSpedSummary.mockResolvedValueOnce({
      status: "success",
      data: { ...SUMMARY, reviewsDueIn30Days: { count: 14 } },
    });
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    const countedTile = ariaLabelled(/^Annual reviews due in 30 days:/);
    expect(countedTile.getAttribute("aria-label")).toContain("14");
  });

  it("renders the governance boundary callout keeping Invitations, Professional Assignments, and IEP Decision Rights distinct", async () => {
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    expect(text()).toContain("Governance & authority boundaries");
    expect(text()).toContain("Invitations");
    expect(text()).toContain("Professional Assignments");
    expect(text()).toContain("IEP Decision Rights");
    expect(container!.querySelector('a[href="/admin/district/invitations"]')).toBeTruthy();
    expect(container!.querySelector('a[href="/admin/district/admins"]')).toBeTruthy();
  });

  it("handles 401 expired session and 410 retired route cleanly", async () => {
    getDistrictSpedSummary.mockResolvedValueOnce({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    expect(text()).toMatch(/session has expired/i);
    if (root) act(() => root!.unmount());

    getDistrictSpedSummary.mockResolvedValueOnce({ status: "error", error: { code: "IEP_CANONICAL_RETIRED", message: "Retired" } });
    await render(<DistrictSpedCommandCenter districtId="d1" />);
    expect(text()).toMatch(/retired/i);
  });
});

// @vitest-environment jsdom
/**
 * RoleScopedPlacementSummary — the care-team read (D01 16 / 1h–1j; §7):
 *   • teacher: an areas table with class target + instructional start; Speech/
 *     SEL show the no-grade notes, never a fabricated grade;
 *   • caregiver: supports-only — no academic table, academic_levels a locked
 *     row (server-omitted, never client-filtered);
 *   • omitted[] drives the locked rows for every role;
 *   • the container degrades honestly: null → nothing, 403 → an access state.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import {
  caregiverPlacementSummaryFixture,
  roleScopedPlacementSummaryFixture,
} from "@aivo/aivo-intelligence-contracts/fixtures";
import type { Result } from "@/lib/contracts/types";
import type { RoleScopedPlacementSummary as Summary } from "@aivo/aivo-intelligence-contracts";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { RoleScopedPlacementSummary, RoleScopedPlacementSummaryCard } from "./RoleScopedPlacementSummary";

const { getCareTeamLearningProfile } = vi.hoisted(() => ({
  getCareTeamLearningProfile: vi.fn<(id: string, role?: Summary["role"]) => Promise<Result<Summary | null>>>(),
}));
// Keep careTeamProfileFailure real so the container branches exactly as production does.
vi.mock("@/lib/api/care-team-learning-profile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/care-team-learning-profile")>();
  return { ...actual, getCareTeamLearningProfile: (...a: [string, Summary["role"]?]) => getCareTeamLearningProfile(...a) };
});

let r: IntlRender | null = null;
beforeEach(() => getCareTeamLearningProfile.mockReset());
afterEach(() => {
  r?.unmount();
  r = null;
});

describe("RoleScopedPlacementSummaryCard — teacher", () => {
  it("renders the areas table with class target + instructional start", async () => {
    r = await renderWithIntl(<RoleScopedPlacementSummaryCard summary={roleScopedPlacementSummaryFixture} inputHref="/assessment/l1" />);
    const math = r.container.querySelector('[data-summary-area="math"]')!;
    expect(math.textContent).toContain("7"); // class target
    expect(math.textContent).toContain("5"); // instructional start
    // ELA instructional start is withheld (writing insufficient) → em dash, never a fabricated value.
    const ela = r.container.querySelector('[data-summary-area="ela"]')!;
    expect(ela.textContent).toContain("—");
    expect(r.intlErrors).toEqual([]);
  });

  it("shows Speech/SEL no-grade notes, never a grade", async () => {
    r = await renderWithIntl(<RoleScopedPlacementSummaryCard summary={roleScopedPlacementSummaryFixture} />);
    const speech = r.container.querySelector('[data-summary-area="speech"]')!;
    const sel = r.container.querySelector('[data-summary-area="sel"]')!;
    expect(speech.textContent).toContain("communication profile");
    expect(sel.textContent).toContain("skills & supports");
  });

  it("renders every omitted group as a locked row", async () => {
    r = await renderWithIntl(<RoleScopedPlacementSummaryCard summary={roleScopedPlacementSummaryFixture} />);
    const locked = [...r.container.querySelectorAll("[data-locked]")].map((n) => n.getAttribute("data-locked"));
    expect(locked).toEqual(["independent_vs_supported", "guardian_notes", "evidence_provenance"]);
    expect(r.container.textContent).toContain("Independent vs. supported scores, guardian notes"); // teacher footer
  });
});

describe("RoleScopedPlacementSummaryCard — caregiver", () => {
  it("is supports-only: no academic table, academic_levels a locked row, no class targets", async () => {
    r = await renderWithIntl(<RoleScopedPlacementSummaryCard summary={caregiverPlacementSummaryFixture} />);
    expect(r.container.querySelector("table")).toBeNull();
    const locked = [...r.container.querySelectorAll("[data-locked]")].map((n) => n.getAttribute("data-locked"));
    expect(locked).toContain("academic_levels");
    // Supports still render (the supports-only body).
    expect(r.container.textContent).toContain("Movement break every 15 minutes");
    expect(r.container.textContent).toContain("caregiver"); // caregiver footer mentions the label
    expect(r.intlErrors).toEqual([]);
  });
});

describe("RoleScopedPlacementSummary — container states", () => {
  it("renders nothing on a 404 (success null)", async () => {
    getCareTeamLearningProfile.mockResolvedValue({ status: "success", data: null });
    r = await renderWithIntl(<RoleScopedPlacementSummary learnerId="l1" role="teacher" />);
    expect(r.container.textContent).toBe("");
  });

  it("renders an access state on a policy 403", async () => {
    getCareTeamLearningProfile.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "denied", ref: "AIVO-CTP-403", details: { policy: "policy.denied_status_revoked" } },
    });
    r = await renderWithIntl(<RoleScopedPlacementSummary learnerId="l1" role="teacher" />);
    expect(r.container.querySelector('[data-state-id="access.revoked"]')).not.toBeNull();
  });
});

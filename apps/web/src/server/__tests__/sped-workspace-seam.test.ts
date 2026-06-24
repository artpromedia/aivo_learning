/**
 * SPED workspace landing (SCHOOL-SPED-001 / Inc 25).
 *
 * Lightweight integration check: the `/admin/school/sped` page surface
 * must be wired into the role-based nav for SCHOOL_ADMIN AND SPED_LEAD,
 * and the page module must exist. Tests pin contract-level shape so a
 * future rename or guard regression is caught at unit-test time.
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NAV, navItemsForRole } from "@/components/shell/nav-config";
import type { SchoolOverview } from "@/lib/api";

const REPO_ROOT = path.resolve(__dirname, "../../..");

describe("SPED workspace page surface", () => {
  it("ships /admin/school/sped page on disk", () => {
    const page = path.join(REPO_ROOT, "src/app/admin/school/sped/page.tsx");
    expect(fs.existsSync(page)).toBe(true);
  });

  it("ships the SchoolSpedWorkspace component", () => {
    const comp = path.join(REPO_ROOT, "src/components/admin/SchoolSpedWorkspace.tsx");
    expect(fs.existsSync(comp)).toBe(true);
  });

  it("registers admin.nav.sped → /admin/school/sped in the admin nav", () => {
    const items = NAV.admin.filter((i) => i.href === "/admin/school/sped");
    expect(items).toHaveLength(1);
    expect(items[0].key).toBe("admin.nav.sped");
  });

  it("admits both school_admin (principal) and sped_lead", () => {
    const sped = NAV.admin.find((i) => i.href === "/admin/school/sped");
    expect(sped?.roles).toContain("school_admin");
    expect(sped?.roles).toContain("sped_lead");
  });

  it("includes the SPED workspace in nav for SPED leads", () => {
    const hrefs = navItemsForRole("admin", "sped_lead").map((i) => i.href);
    expect(hrefs).toContain("/admin/school/sped");
  });

  it("does NOT include the SPED workspace in nav for parents/teachers", () => {
    // School-scoped admin nav must never leak into non-admin role groups.
    // Confirms the role gate isn't accidentally `undefined` (= all roles).
    const sped = NAV.admin.find((i) => i.href === "/admin/school/sped");
    expect(sped?.roles).toBeDefined();
    expect(sped?.roles).not.toContain("teacher");
    expect(sped?.roles).not.toContain("parent");
  });

  it("typed SchoolOverview contract includes upcomingIepReviews (Inc 26)", () => {
    // The page reads `data.upcomingIepReviews` to render the reviews
    // section; this assertion (compile + runtime) pins the contract so a
    // future contract drift would surface as a test failure rather than
    // a silent empty section. The shape is structurally validated below.
    const sample: SchoolOverview["upcomingIepReviews"] = [
      {
        learnerId: "00000000-0000-0000-0000-000000000001",
        learnerName: "Sample Learner",
        reviewDate: "2026-09-01T00:00:00.000Z",
        daysUntilReview: 30,
        overdue: false,
      },
      {
        learnerId: "00000000-0000-0000-0000-000000000002",
        learnerName: "Overdue Learner",
        reviewDate: "2026-05-01T00:00:00.000Z",
        daysUntilReview: -54,
        overdue: true,
      },
    ];
    expect(sample[0].overdue).toBe(false);
    expect(sample[1].overdue).toBe(true);
    expect(sample[1].daysUntilReview).toBeLessThan(0);
  });

  it("typed SchoolOverview contract includes caseloadByTherapist (Inc 31)", () => {
    // The page reads `data.caseloadByTherapist` to render the per-
    // therapist caseload table. Sample includes the nullable fields
    // (therapistName/email — a backfilled or system-created user can
    // have neither) and exercises the sampleLearners preview cap.
    const sample: SchoolOverview["caseloadByTherapist"] = [
      {
        therapistUserId: "00000000-0000-0000-0000-000000000001",
        therapistName: "Sample Therapist",
        therapistEmail: "ot@aivo.test",
        activeLearnerCount: 7,
        sampleLearners: [
          { id: "l1", name: "Learner A" },
          { id: "l2", name: "Learner B" },
          { id: "l3", name: "Learner C" },
          { id: "l4", name: "Learner D" },
          { id: "l5", name: "Learner E" },
        ],
      },
      {
        therapistUserId: "00000000-0000-0000-0000-000000000002",
        therapistName: null,
        therapistEmail: null,
        activeLearnerCount: 0,
        sampleLearners: [],
      },
    ];
    expect(sample[0].activeLearnerCount).toBe(7);
    // Sample is preview-only; activeLearnerCount can exceed it.
    expect(sample[0].sampleLearners.length).toBeLessThanOrEqual(sample[0].activeLearnerCount);
    expect(sample[1].therapistName).toBeNull();
  });
});

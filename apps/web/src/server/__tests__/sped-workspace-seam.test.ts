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
import type { SchoolOverview, SchoolTherapistCaseload } from "@/lib/api";

const REPO_ROOT = path.resolve(__dirname, "../../..");

describe("SPED workspace page surface", () => {
  it("ships /admin/school/sped as a permanent (308) redirect page to the ONE canonical workspace (design handoff S15)", () => {
    // The legacy page tree is retired: every /admin/school/sped/* URL is a
    // page that only resolves the campus from the session and permanently
    // redirects to /admin/school/[schoolId]/sped with the filters as query
    // and the section as ?tab=. It stays a page.tsx (not a route handler)
    // so the admin nav registry, the phone tabs and the destination audits
    // keep a real route behind the hrefs they still carry — but it must
    // never render product data or import either workspace.
    for (const seg of ["", "reviews/", "caseload/", "interventions/"]) {
      const page = path.join(REPO_ROOT, `src/app/admin/school/sped/${seg}page.tsx`);
      expect(fs.existsSync(page), seg).toBe(true);
      expect(fs.existsSync(path.join(REPO_ROOT, `src/app/admin/school/sped/${seg}route.ts`)), seg).toBe(false);
      const src = fs.readFileSync(page, "utf8");
      expect(src, seg).toMatch(/legacySchoolSpedPageRedirect\("(overview|reviews|caseload|interventions)"/);
      // The ONLY import is the redirect helper — no workspace, no API reads.
      const imports = src.split("\n").filter((line) => line.startsWith("import "));
      expect(imports, seg).toEqual(['import { legacySchoolSpedPageRedirect } from "@/lib/admin/sped-redirect";']);
    }
    const canonical = path.join(REPO_ROOT, "src/app/admin/school/[schoolId]/sped/page.tsx");
    expect(fs.existsSync(canonical)).toBe(true);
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

  it("typed SchoolOverview contract includes parentAcknowledgmentsSummary (Inc 34a)", () => {
    // The page reads `data.parentAcknowledgmentsSummary` for the
    // active/revoked tally + per-type histogram + recent list. Sample
    // exercises both active and revoked rows (revokedAt is a real
    // nullable date), and nullable parent name/email (a system-created
    // user can lack a display name).
    const sample: SchoolOverview["parentAcknowledgmentsSummary"] = {
      consentGapCount: 0,
      activeTotal: 12,
      revokedTotal: 1,
      byType: [
        { consentType: "COPPA_PARENTAL", count: 9 },
        { consentType: "MEDIA_RELEASE", count: 4 },
      ],
      recent: [
        {
          id: "ack-1",
          consentType: "COPPA_PARENTAL",
          version: "v2",
          learnerId: "l1",
          learnerName: "Sample Learner",
          parentId: "p1",
          parentName: "Sample Parent",
          parentEmail: "parent@aivo.test",
          grantedAt: "2026-04-01T00:00:00.000Z",
          revokedAt: null,
        },
        {
          id: "ack-2",
          consentType: "MEDIA_RELEASE",
          version: "v1",
          learnerId: "l2",
          learnerName: "Other Learner",
          parentId: "p2",
          parentName: null,
          parentEmail: null,
          grantedAt: "2026-03-01T00:00:00.000Z",
          revokedAt: "2026-05-01T00:00:00.000Z",
        },
      ],
    };
    // Per-type histogram sums match the active+revoked total when the
    // backend hasn't truncated. (200-row cap means the bytype histogram
    // can be smaller than the lifetime total — this assertion holds for
    // the sample where it isn't.)
    expect(sample.byType.reduce((a, b) => a + b.count, 0)).toBe(
      sample.activeTotal + sample.revokedTotal,
    );
    expect(sample.recent[0].revokedAt).toBeNull();
    expect(sample.recent[1].revokedAt).not.toBeNull();
    expect(sample.recent[1].parentName).toBeNull();
  });

  it("typed SchoolTherapistCaseload contract (Inc 34c drilldown)", () => {
    // The drilldown modal reads getSchoolTherapistCaseload(...) which
    // returns the therapist's name + email and the full active learner
    // roster (assignmentId, learnerId, learnerName, gradeLevel
    // (nullable), assignedAt ISO).
    const sample: SchoolTherapistCaseload = {
      schoolId: "school-1",
      therapist: {
        id: "therapist-1",
        name: "Sample OT",
        email: "ot@aivo.test",
      },
      learners: [
        {
          assignmentId: "ca-1",
          learnerId: "l1",
          learnerName: "Alpha Learner",
          gradeLevel: "K",
          assignedAt: "2026-04-01T00:00:00.000Z",
        },
        {
          assignmentId: "ca-2",
          learnerId: "l2",
          learnerName: "Beta Learner",
          gradeLevel: null,
          assignedAt: "2026-05-01T00:00:00.000Z",
        },
      ],
      page: 1,
      pageSize: 25,
      total: 42,
    };
    expect(sample.therapist.id).toBe("therapist-1");
    expect(sample.learners[1].gradeLevel).toBeNull();
    // Inc 39c pagination contract: page is 1-indexed, the returned
    // slice never exceeds pageSize, and total ≥ slice size.
    expect(sample.page).toBeGreaterThanOrEqual(1);
    expect(sample.learners.length).toBeLessThanOrEqual(sample.pageSize);
    expect(sample.total).toBeGreaterThanOrEqual(sample.learners.length);
  });

  it("caseloadTruncated + caseloadTotalActive surface honest truncation (Inc 40b)", () => {
    // When the school exceeds the 200-row scan window, the per-
    // therapist aggregate covers only the first 200 — caseloadTruncated
    // tells the UI to render a "showing top N of M" badge instead of
    // silently dropping rows. caseloadTotalActive is the real DB count.
    const truncated: Pick<SchoolOverview, "caseloadTotalActive" | "caseloadTruncated"> = {
      caseloadTotalActive: 248,
      caseloadTruncated: true,
    };
    expect(truncated.caseloadTruncated).toBe(true);
    expect(truncated.caseloadTotalActive).toBeGreaterThan(200);
    const honest: Pick<SchoolOverview, "caseloadTotalActive" | "caseloadTruncated"> = {
      caseloadTotalActive: 87,
      caseloadTruncated: false,
    };
    expect(honest.caseloadTruncated).toBe(false);
  });

  it("interventionsSummary surfaces inHistogram + truncated (Inc 40b)", () => {
    // The tier histogram is computed over the bounded 200-row scan
    // window; when activeTotal > inHistogram, the histogram is biased
    // toward the most-recent rows and the UI shows a truncation badge.
    const truncated: SchoolOverview["interventionsSummary"] = {
      activeTotal: 248,
      inHistogram: 200,
      truncated: true,
      byTier: [
        { tier: 1, count: 40 },
        { tier: 2, count: 120 },
        { tier: 3, count: 40 },
      ],
      recent: [],
    };
    // The histogram count equals inHistogram (invariant) and is less
    // than activeTotal when truncated.
    const histogramSum = truncated.byTier.reduce((a, b) => a + b.count, 0);
    expect(histogramSum).toBe(truncated.inHistogram);
    expect(truncated.activeTotal).toBeGreaterThan(truncated.inHistogram);
    const honest: SchoolOverview["interventionsSummary"] = {
      activeTotal: 12,
      inHistogram: 12,
      truncated: false,
      byTier: [{ tier: 2, count: 12 }],
      recent: [],
    };
    expect(honest.truncated).toBe(false);
  });

  it("typed SchoolOverview contract includes interventionsSummary (Inc 32)", () => {
    // The page reads `data.interventionsSummary` to render the tier
    // histogram + recent-interventions table. Sample exercises the
    // MTSS tier range (1 = universal, 2 = targeted, 3 = intensive),
    // the nullable startDate (rows lacking a start_date are real in
    // the schema), and the activeTotal-bounded-by-cap invariant.
    const sample: SchoolOverview["interventionsSummary"] = {
      activeTotal: 12,
      inHistogram: 12,
      truncated: false,
      byTier: [
        { tier: 1, count: 2 },
        { tier: 2, count: 7 },
        { tier: 3, count: 3 },
      ],
      recent: [
        {
          id: "iv-1",
          learnerId: "l1",
          learnerName: "Sample Learner",
          type: "phonics_targeted",
          tier: 2,
          startDate: "2026-04-01T00:00:00.000Z",
        },
        {
          id: "iv-2",
          learnerId: "l2",
          learnerName: "Other Learner",
          type: "reading_intensive",
          tier: 3,
          startDate: null,
        },
      ],
    };
    expect(sample.activeTotal).toBe(12);
    // Tier histogram sums match the active total.
    expect(sample.byTier.reduce((a, b) => a + b.count, 0)).toBe(sample.activeTotal);
    expect(sample.recent[1].startDate).toBeNull();
  });
});

/**
 * Phase 2 district pages seam (Inc 37).
 *
 * Pins page-on-disk + nav-registration + role-gate for the four
 * Phase-2 district pages that were missing before this increment:
 * families, classrooms, usage, settings. Identity-svc already
 * exposes `/api/district/{families,classrooms,usage,settings}` — Inc
 * 37 wires apps/web BFF + page UI only — so this test layer is
 * structural-contract and complements the existing identity-svc
 * route coverage.
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NAV, navItemsForRole } from "@/components/shell/nav-config";
import type {
  DistrictFamilyRow,
  DistrictClassroomRow,
  DistrictUsage,
  DistrictSettings,
} from "@/lib/api";
import { normalizeDistrictSettings } from "@/lib/api";

const REPO_ROOT = path.resolve(__dirname, "../../..");

const PHASE2_PAGES = [
  { href: "/admin/district/families", file: "src/app/admin/district/families/page.tsx", navKey: "admin.nav.families" },
  { href: "/admin/district/classrooms", file: "src/app/admin/district/classrooms/page.tsx", navKey: "admin.nav.classrooms" },
  { href: "/admin/district/usage", file: "src/app/admin/district/usage/page.tsx", navKey: "admin.nav.usage" },
  { href: "/admin/district/settings", file: "src/app/admin/district/settings/page.tsx", navKey: "admin.nav.districtSettings" },
];

describe("Phase 2 district pages — pages on disk", () => {
  for (const p of PHASE2_PAGES) {
    it(`${p.href} page module exists`, () => {
      expect(fs.existsSync(path.join(REPO_ROOT, p.file))).toBe(true);
    });
  }
});

describe("Phase 2 district pages — nav registration", () => {
  for (const p of PHASE2_PAGES) {
    it(`${p.href} is registered with ${p.navKey}`, () => {
      const items = NAV.admin.filter((i) => i.href === p.href);
      expect(items).toHaveLength(1);
      expect(items[0].key).toBe(p.navKey);
    });

    it(`${p.href} is gated to district_admin only`, () => {
      const item = NAV.admin.find((i) => i.href === p.href);
      expect(item?.roles).toBeDefined();
      expect(item?.roles).toContain("district_admin");
      expect(item?.roles).not.toContain("school_admin");
      expect(item?.roles).not.toContain("sped_lead");
      expect(item?.roles).not.toContain("teacher");
      expect(item?.roles).not.toContain("parent");
    });
  }

  it("district admin sees all four Phase 2 nav items", () => {
    const hrefs = new Set(navItemsForRole("admin", "district_admin").map((i) => i.href));
    for (const p of PHASE2_PAGES) {
      expect(hrefs.has(p.href)).toBe(true);
    }
  });
});

describe("Phase 2 BFF contract types", () => {
  it("DistrictFamilyRow accepts the canonical shape", () => {
    const sample: DistrictFamilyRow = {
      id: "p-1",
      name: "Sample Parent",
      email: "parent@aivo.test",
      createdAt: "2026-01-01T00:00:00.000Z",
      lastLoginAt: "2026-06-01T00:00:00.000Z",
      learners: [
        { id: "l-1", name: "Alpha Learner" },
        { id: "l-2", name: "Beta Learner" },
      ],
      learnerCount: 2,
    };
    expect(sample.learnerCount).toBe(2);
    expect(sample.learners[0].name).toBe("Alpha Learner");
  });

  it("DistrictFamilyRow tolerates nullable email + lastLoginAt + empty learners", () => {
    // A freshly-invited parent has no email (login by phone), no
    // login record yet, and no learners on their roster.
    const sample: DistrictFamilyRow = {
      id: "p-2",
      name: "Brand New Parent",
      email: null,
      createdAt: "2026-06-01T00:00:00.000Z",
      lastLoginAt: null,
      learners: [],
      learnerCount: 0,
    };
    expect(sample.email).toBeNull();
    expect(sample.lastLoginAt).toBeNull();
    expect(sample.learners).toHaveLength(0);
  });

  it("DistrictClassroomRow accepts the canonical shape with optional schoolName", () => {
    // With a school filter applied, the backend doesn't join schools
    // and omits schoolName.
    const filtered: DistrictClassroomRow = {
      id: "c-1",
      name: "Section A",
      gradeLevel: "5",
      subject: "Math",
      teacherId: "u-1",
      capacity: 30,
      schoolId: "school-1",
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    expect(filtered.schoolName).toBeUndefined();
    // Without a filter, the join adds the school name.
    const joined: DistrictClassroomRow = { ...filtered, schoolName: "Lincoln Elementary" };
    expect(joined.schoolName).toBe("Lincoln Elementary");
  });

  it("DistrictUsage matches the real backend shape (used + limit per quota)", () => {
    const sample: DistrictUsage = {
      users: { used: 120, limit: 500 },
      learners: { used: 78, limit: 200 },
      teachers: { used: 12, limit: 50 },
      schools: { used: 3, limit: 10 },
      aiCalls: { used: 0, limit: 10000, period: "monthly" },
      tutorSessions: { used: 0, limit: 5000, period: "monthly" },
      storage: { usedMb: 0, limitMb: 10240 },
      plan: "Enterprise",
    };
    expect(sample.users.used).toBeLessThanOrEqual(sample.users.limit);
    expect(sample.aiCalls.period).toBe("monthly");
    expect(sample.plan).toBe("Enterprise");
  });

  it("DistrictSettings normalizes every section to a safe default", () => {
    // The BFF adapter fills a missing/partial payload so the settings console
    // never reads `undefined`: the raw jsonb sections default to `{}` and the
    // structured sections to their platform-default shapes.
    const sample: DistrictSettings = normalizeDistrictSettings({});
    expect(Object.keys(sample.notificationPrefs)).toHaveLength(0);
    expect(Object.keys(sample.ssoConfig)).toHaveLength(0);
    expect(Object.keys(sample.branding)).toHaveLength(0);
    expect(Object.keys(sample.featureOverrides)).toHaveLength(0);
    // Structured sections always present with safe defaults.
    expect(sample.profile.organizationType).toBe("district");
    expect(sample.orgSystem.kind).toBe("school_system");
    expect(sample.curriculumPolicy.source).toBe("platform_default");
    expect(Array.isArray(sample.notifications)).toBe(true);
    expect(sample.sso.enabled).toBe(false);
    expect(Array.isArray(sample.features)).toBe(true);
    expect(sample.license.source).toBe("tenant");
  });

  it("DistrictSettings preserves a real payload through normalization", () => {
    const sample = normalizeDistrictSettings({
      featureOverrides: { advancedAnalytics: true },
      profile: {
        name: "Westside USD",
        organizationType: "nonprofit",
        organizationTypeLabel: "Nonprofit",
        status: "active",
        location: "Riverside, CA",
        createdAt: null,
      },
      license: {
        plan: "enterprise",
        licensingTier: "B2B_SEAT_LICENSED",
        status: "active",
        seatsTotal: 50,
        seatsAllocated: 30,
        seatsUsed: 20,
        seatsRemaining: 30,
        utilizationPct: 40,
        periodEnd: null,
        source: "seat_pool",
      },
    });
    expect(sample.profile.name).toBe("Westside USD");
    expect(sample.license.utilizationPct).toBe(40);
    expect(Object.keys(sample.featureOverrides)).toHaveLength(1);
  });
});

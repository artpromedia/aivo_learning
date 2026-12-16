import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import StaffPage from "@/app/(iep-workspace)/learners/[learnerId]/iep/page";
import ParentPage from "@/app/parent/learners/[learnerId]/iep/page";
import FamilyPage from "@/app/family/[learnerId]/iep/page";
import SchoolPage from "@/app/admin/school/[schoolId]/sped/page";
import { resolveLegacySchoolSpedTarget } from "@/lib/admin/sped-redirect";
import { SchoolSpedWorkspace } from "@/components/admin/SchoolSpedWorkspace";
import { SchoolSpedWorkspaceCanonical } from "@/components/iep-canonical/SchoolSpedWorkspaceCanonical";
import { LearnerOverviewCanonical } from "@/components/iep-canonical/LearnerOverviewCanonical";
import { LivingIEP } from "@/components/iep/LivingIEP";
import { ParentIepReview } from "@/components/iep/parent/ParentIepReview";
import { FamilyIepWorkspace } from "@/components/iep-canonical/FamilyIepWorkspace";

// These tests describe the page with its switch off. Pin it, so a run with
// the switches on (switch-on.yml) tests the same screen; the switch-on
// screen has its own tests.
beforeEach(() => {
  vi.stubEnv("AIVO_FEATURE_ADMIN_DASHBOARDS_V3", "false");
  vi.stubEnv("AIVO_FEATURE_ONE_PRODUCT_IEP", "false");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const { user, cutover } = vi.hoisted(() => ({ user: vi.fn(), cutover: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSession: user, getCurrentUser: user }));
vi.mock("@/server/services/iep/cutover", () => ({ isIepCanonicalEnabledForTenant: cutover }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw Error(url); } }));
vi.mock("@/components/admin/SchoolSpedWorkspace", () => ({ SchoolSpedWorkspace: vi.fn() }));
vi.mock("@/components/iep-canonical/SchoolSpedWorkspaceCanonical", () => ({ SchoolSpedWorkspaceCanonical: vi.fn() }));
vi.mock("@/components/iep-canonical/LearnerOverviewCanonical", () => ({ LearnerOverviewCanonical: vi.fn() }));
vi.mock("@/components/iep/LivingIEP", () => ({ LivingIEP: vi.fn() }));
vi.mock("@/components/iep/parent/ParentIepReview", () => ({ ParentIepReview: vi.fn() }));
vi.mock("@/components/iep-canonical/FamilyIepWorkspace", () => ({ FamilyIepWorkspace: vi.fn() }));
vi.mock("@/components/states/PermissionDenied", () => ({ PermissionDenied: vi.fn() }));

const session = { id: "adult", tenantId: "district", schoolId: "school", availableSchoolIds: ["school"] };
const params = Promise.resolve({ learnerId: "learner" });
const school = (tab = "overview", schoolId = "school") => SchoolPage({ params: Promise.resolve({ schoolId }), searchParams: Promise.resolve({ tab }) });

beforeEach(() => { user.mockReset(); cutover.mockReset(); });
describe("IEP entry points use the tenant's authoritative cutover decision", () => {
  it.each(["sped_lead", "school_admin"])("preserves each %s legacy workspace section after its redirect, and selects the canonical workspace on cutover", async role => {
    user.mockResolvedValue({ ...session, role });
    cutover.mockResolvedValue(false);
    for (const section of ["overview", "reviews", "caseload", "interventions"]) {
      const target = new URL(resolveLegacySchoolSpedTarget(session, section, {}), "https://app.test");
      const view = await SchoolPage({ params: Promise.resolve({ schoolId: target.pathname.split("/")[3] }),
        searchParams: Promise.resolve(Object.fromEntries(target.searchParams)) });
      expect(view.type).toBe(SchoolSpedWorkspace);
      expect(view.props).toMatchObject({ section, schoolId: "school", viewerRole: role });
    }
    cutover.mockResolvedValue(true);
    const canonical = await school("deadlines");
    expect(canonical.type).toBe(SchoolSpedWorkspaceCanonical);
    expect(canonical.props).toMatchObject({ schoolId: "school", initialTab: "deadlines" });
    expect(cutover).toHaveBeenCalledWith(session.tenantId);
  });

  it("refuses an unassigned campus before loading either workspace", async () => {
    user.mockResolvedValue({ ...session, role: "sped_lead" });
    await expect(school("overview", "other-school")).rejects.toThrow("/admin");
    expect(cutover).not.toHaveBeenCalled();
  });

  it("keeps the legacy parent tab until cutover and then opens the canonical family projection from both entry points", async () => {
    user.mockResolvedValue({ ...session, role: "parent" });
    cutover.mockResolvedValue(false);
    expect((await ParentPage({ params })).type).toBe(ParentIepReview);
    expect((await StaffPage({ params })).props).toMatchObject({ readOnly: true });
    await expect(FamilyPage({ params })).rejects.toThrow("/parent/learners/learner/iep");
    cutover.mockResolvedValue(true);
    await expect(ParentPage({ params })).rejects.toThrow("/family/learner/iep");
    await expect(StaffPage({ params })).rejects.toThrow("/family/learner/iep");
    expect((await FamilyPage({ params })).type).toBe(FamilyIepWorkspace);
  });

  it.each(["teacher", "therapist", "sped_lead", "school_admin"])("gives a %s the staff reader after cutover", async role => {
    user.mockResolvedValue({ ...session, role });
    cutover.mockResolvedValue(false);
    expect((await StaffPage({ params })).type).toBe(LivingIEP);
    cutover.mockResolvedValue(true);
    expect((await StaffPage({ params })).type).toBe(LearnerOverviewCanonical);
  });

  it("propagates an unavailable flag without reading the legacy data plane", async () => {
    cutover.mockRejectedValue(Error("flag unavailable"));
    user.mockResolvedValue({ ...session, role: "parent" });
    for (const page of [StaffPage, ParentPage, FamilyPage]) await expect(page({ params })).rejects.toThrow("flag unavailable");
    user.mockResolvedValue({ ...session, role: "sped_lead" });
    await expect(school()).rejects.toThrow("flag unavailable");
  });
});

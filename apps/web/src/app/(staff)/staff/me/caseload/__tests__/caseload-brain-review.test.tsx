import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { Role, User } from "@/lib/contracts/types";
import CaseloadBrainReviewPage from "../[learnerId]/brain/page";
import StaffCaseloadPage from "../page";

let currentUser: User;
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: async () => currentUser,
  requireRole: async (roles: Role[]) => ({ user: currentUser, allowed: roles.includes(currentUser.role) }),
}));
vi.mock("@/components/shell/RoleDenied", () => ({
  RoleDenied: ({ user }: { user: User }) => <p data-denied={user.role} />,
}));
vi.mock("@/components/brain/DistrictBrainReview", () => ({
  DistrictBrainReview: ({ learnerId }: { learnerId: string }) => <section data-brain-review={learnerId} />,
}));
vi.mock("@/components/iep-canonical/CaseManagerCenter", () => ({
  CaseManagerCenter: ({ showBrainReviewLink }: { showBrainReviewLink: boolean }) => (
    <section data-brain-review-links={showBrainReviewLink} />
  ),
}));

function signInAs(role: Role) {
  currentUser = { id: "staff", role, name: "Synthetic Staff", email: "staff@example.test", initials: "SS", locale: "en" };
}

const learnerId = "ad5b75e8-eab4-4460-90b6-7ea939de0381";
const renderReview = async () => renderToStaticMarkup(await CaseloadBrainReviewPage({ params: Promise.resolve({ learnerId }) }));

it.each(["case_manager", "counselor"] as const)("offers %s scoped caseload links and renders the selected learner review", async (role) => {
  signInAs(role);
  expect(renderToStaticMarkup(await StaffCaseloadPage())).toContain('data-brain-review-links="true"');
  expect(await renderReview()).toContain(`data-brain-review="${learnerId}"`);
});

it.each(["teacher", "therapist", "parent", "district_admin", "school_admin", "sped_lead"] as const)("keeps %s outside the case staff review entry point", async (role) => {
  signInAs(role);
  expect(renderToStaticMarkup(await StaffCaseloadPage())).toContain('data-brain-review-links="false"');
  expect(await renderReview()).toContain(`data-denied="${role}"`);
});

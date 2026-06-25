import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { AuthShell, AuthAside } from "@/components/auth/AuthShell";
import { AuthAdultLearnerToggle } from "@/components/auth/AuthAdultLearnerToggle";
import { LearnerProfileForm, type LearnerProfileSummary } from "@/components/auth/LearnerProfileForm";

export default async function LearnerSigninPage() {
  const user = await getCurrentUser();
  if (user) redirect(roleHome(user.role));

  const t = await getTranslations("auth.profile");
  // Per-device profile registry is wired to the real backend in Phase 3
  // (identity-svc /api/auth/learner-profiles). Until then the chooser starts
  // empty and the parent must use "Add profile" to create one.
  const profiles: readonly LearnerProfileSummary[] = [];

  return (
    <AuthShell aside={<AuthAside heading={t("encourage")} body={t("encourageBody")} />}>
      <div className="mb-5 flex justify-center">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[46px] w-auto" />
      </div>
      <AuthAdultLearnerToggle active="learner" />
      <LearnerProfileForm profiles={profiles} />
    </AuthShell>
  );
}

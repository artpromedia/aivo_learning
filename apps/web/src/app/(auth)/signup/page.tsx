import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { authProviderMode } from "@/lib/auth/provider-mode";
import { AuthShell, AuthAside } from "@/components/auth/AuthShell";
import { SignupForm } from "@/components/auth/SignupForm";
import { isSignupPlanId, type SignupPlanId } from "@/lib/api/signupPlan";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string; plan?: string }>;
}) {
  // Clerk rollout (ADR 0022 Phase 6): public signup happens through the
  // unified start — the same steps create the account. The intent param
  // keeps the door FRAMED as account creation ("Create your account"
  // heading + toggle back to sign-in). Legacy mode keeps this page fully
  // working.
  if (authProviderMode() !== "legacy") {
    const { returnTo, plan } = await searchParams;
    const qs = new URLSearchParams();
    qs.set("intent", "signup");
    if (plan) qs.set("plan", plan);
    if (returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")) qs.set("returnTo", returnTo);
    redirect(`/signin?${qs.toString()}`);
  }

  const user = await getCurrentUser();
  if (user) redirect(roleHome(user.role));

  const { returnTo, plan } = await searchParams;
  // Same-origin relative paths only — never an open redirect.
  const safeReturnTo = returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : undefined;
  // ?plan=free|pro|premium (from /pricing) preselects the onboarding plan step.
  // Anything else is ignored — signup works identically with no plan param.
  const selectedPlan: SignupPlanId | undefined = plan && isSignupPlanId(plan) ? plan : undefined;
  const t = await getTranslations("auth.adultPanel");
  return (
    <AuthShell aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}>
      <SignupForm returnTo={safeReturnTo} plan={selectedPlan} />
    </AuthShell>
  );
}

import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { AccessFrame } from "@/components/auth/AccessFrame";
import { AuthRouteReentryGuard } from "@/components/auth/clerk/AuthRouteReentryGuard";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
import { WelcomeScreen } from "@/components/auth/clerk/WelcomeScreen";
import { maskEmail, emailDomainTail } from "@/components/auth/clerk/mask";
import { PLAN_CATALOG } from "@aivo/billing-entitlements";
import { isSignupPlanId } from "@/lib/api/signupPlan";

/**
 * E — parent bootstrap landing. The exchange has ALREADY assigned PARENT
 * server-side (no role UI anywhere); this screen only collects consent +
 * attestation and hands off to the existing onboarding flow. Non-parents and
 * signed-out visitors never see it.
 *
 * Plan handoff (UX pack 2026-10-19, M-2): a plan chosen on a pricing CTA
 * (`/signup?plan=…` → sealed auth state → exchange → `/welcome?plan=…`) is
 * carried into the SAME journey the legacy signup uses — learner setup with
 * `?plan=`, then plan selection preselects it — instead of being dropped at
 * the parent home. Only real signup plan ids are carried or announced; an
 * unknown slug gets no "plan saved" banner, because nothing was saved.
 */
export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  if (!clerkWebEnabled()) redirect("/signin");
  const session = await getSession();
  if (!session) redirect("/signin");
  if (session.role !== "parent") redirect(roleHome(session.role));

  const { plan } = await searchParams;
  // Only a real signup plan id is carried forward (billing re-validates at
  // selection/checkout); the banner names it by its catalog display name.
  const carriedPlan = isSignupPlanId(plan) ? plan : null;
  const email = session.email ?? null;
  const oneProduct = oneProductAccessEnabled();
  const confirmation = (
    <WelcomeScreen
      oneProduct={oneProduct}
      plan={carriedPlan ? PLAN_CATALOG[carriedPlan].displayName : null}
      carriedPlan={carriedPlan}
      maskedEmail={email ? maskEmail(email) : null}
      srEmailTail={email ? emailDomainTail(email) : undefined}
    />
  );
  if (!oneProduct) return <AuthScreenShell>{confirmation}</AuthScreenShell>;
  return (
    <AccessFrame>
      <AuthRouteReentryGuard />
      {confirmation}
    </AccessFrame>
  );
}

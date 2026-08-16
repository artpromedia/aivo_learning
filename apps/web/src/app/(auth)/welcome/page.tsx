import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { WelcomeScreen } from "@/components/auth/clerk/WelcomeScreen";
import { maskEmail, emailDomainTail } from "@/components/auth/clerk/mask";

/**
 * E — parent bootstrap landing. The exchange has ALREADY assigned PARENT
 * server-side (no role UI anywhere); this screen only collects consent +
 * attestation and hands off to the existing onboarding flow. Non-parents and
 * signed-out visitors never see it.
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
  // Display-only slug (the plan itself is validated server-side by identity/billing).
  const safePlan = plan && /^[a-z0-9_-]{1,32}$/i.test(plan) ? plan : null;
  const email = session.email ?? null;
  return (
    <AuthScreenShell>
      <WelcomeScreen
        plan={safePlan}
        maskedEmail={email ? maskEmail(email) : null}
        srEmailTail={email ? emailDomainTail(email) : undefined}
      />
    </AuthScreenShell>
  );
}

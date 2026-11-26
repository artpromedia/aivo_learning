import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { districtInviteReturn } from "@/lib/auth/district-invite-link";
import { privateRequestReturn } from "@/lib/prelearner/request-link";
import { LegacyPreparationSignout } from "@/components/prelearner/LegacyPreparationSignout";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { SignOutScreen } from "@/components/auth/clerk/SignOutScreen";

/**
 * Sign-out finisher. signOutAction lands here AFTER clearing the AIVO
 * cookies. Both identity modes purge this browser’s private assessment drafts.
 * The Clerk finisher also ends the identity provider session.
 */
export default async function SignOutPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string; resumeInvite?: string }>;
}) {
  const { returnTo, resumeInvite } = await searchParams;
  const target = privateRequestReturn(returnTo) ?? districtInviteReturn(returnTo);
  const signInHref = resumeInvite === "1" && accessEntryEnabled() ? "/invite/access" : target
    ? "/signin?returnTo=" + encodeURIComponent(target)
    : "/signin";
  if (!clerkWebEnabled())
    return <LegacyPreparationSignout signInHref={signInHref} />;
  return (
    <AuthScreenShell>
      <SignOutScreen signInHref={signInHref} />
    </AuthScreenShell>
  );
}

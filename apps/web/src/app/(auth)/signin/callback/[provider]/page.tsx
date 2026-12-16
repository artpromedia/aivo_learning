import { redirect } from "next/navigation";
import { redirectForwardIfSignedIn } from "@/lib/auth/route-guard";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { InnerAuthScreenShell } from "@/components/auth/InnerAuthShell";
import { CallbackScreen } from "@/components/auth/clerk/CallbackScreen";

/**
 * D — provider hand-off return leg. `/signin/callback/oauth` completes the
 * redirect (handleRedirectCallback); `/signin/callback/complete` runs the
 * context exchange. Preserved context is re-hydrated from the signed
 * aivo_auth_state cookie server-side — never from raw URL params.
 */
export default async function SigninCallbackPage({
  params,
}: {
  params: Promise<{ provider: string }>;
}) {
  if (!clerkWebEnabled()) redirect("/signin");
  // Session guard (history scrub, contract 03 gate 6): Back after a completed
  // sign-in must not re-enter the callback leg. Mid-flow there is no AIVO
  // session yet, so the first pass renders normally.
  await redirectForwardIfSignedIn();
  const { provider } = await params;
  const content = <CallbackScreen provider={provider} />;
  return oneProductAccessEnabled()
    ? <AuthScreenShell oneProduct>{content}</AuthScreenShell>
    : <InnerAuthScreenShell>{content}</InnerAuthScreenShell>;
}

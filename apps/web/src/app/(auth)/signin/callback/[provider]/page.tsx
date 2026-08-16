import { redirect } from "next/navigation";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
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
  const { provider } = await params;
  return (
    <AuthScreenShell>
      <CallbackScreen provider={provider} />
    </AuthScreenShell>
  );
}

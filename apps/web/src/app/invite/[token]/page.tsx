import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AcceptInviteView } from "@/components/invite/AcceptInviteView";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { InviteAccept } from "@/components/auth/clerk/InviteAccept";

export default async function AcceptInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const session = await getSession();

  if (!session) {
    // An invite is bound to a specific email — accepting/declining as an
    // anonymous visitor would let anyone flip an invite. Bounce through
    // sign-in and come back to this token after auth. With the Clerk rollout
    // on, the invite context also rides the signed aivo_auth_state cookie so
    // it survives OTP / social / MFA legs (design contract screen F).
    const back = `/invite/${token}`;
    redirect(
      clerkWebEnabled()
        ? `/signin?invite=${encodeURIComponent(token)}&returnTo=${encodeURIComponent(back)}`
        : `/signin?returnTo=${encodeURIComponent(back)}`,
    );
  }

  if (clerkWebEnabled() && session.provider === "clerk") {
    // Clerk-authenticated adult: identity-svc validates the token + enforces
    // the identity match server-side; mismatch offers sign-out/switch-account
    // and NEVER mutates the invitation.
    return (
      <main className="auth-stage min-h-screen px-4 py-10 sm:py-16">
        <AuthScreenShell>
          <InviteAccept token={token} currentEmail={session.email ?? null} />
        </AuthScreenShell>
      </main>
    );
  }

  return <AcceptInviteView token={token} currentEmail={session.email ?? null} />;
}

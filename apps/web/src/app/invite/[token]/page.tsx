import styles from "@/components/auth/InnerAuthShell.module.css";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AcceptInviteView } from "@/components/invite/AcceptInviteView";
import { AuthLanguageControl } from "@/components/auth/AuthLanguageControl";
import { AuthAppPrompt } from "@/components/auth/AuthAppPrompt";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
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
      <main className={`${styles.surface} auth-stage min-h-screen px-4 py-6 sm:py-10`}>
        {/* This route lives OUTSIDE the (auth) group, so it mounts the auth-zone language
            control itself. A change re-renders in place; the invitation token in the path
            and the session both survive. */}
        <div className="mx-auto flex w-full max-w-[1040px] justify-end pb-4">
          <AuthLanguageControl />
        </div>
        <AuthScreenShell>
          <InviteAccept token={token} currentEmail={session.email ?? null} />
        </AuthScreenShell>
        {/* Same one-time auth-zone module the (auth) layout mounts, mirrored here
            because this route sits outside the group. */}
        <AuthAppPrompt />
      </main>
    );
  }

  return (
    <div className={styles.surface}>
      {/* Flow row, not an overlay — same rationale as accept-invite's InviteGate. */}
      <div className="flex justify-end px-4 pt-4">
        <AuthLanguageControl />
      </div>
      <AcceptInviteView token={token} currentEmail={session.email ?? null} />
    </div>
  );
}

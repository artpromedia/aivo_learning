import { AccessInvitation } from "@/components/auth/clerk/AccessInvitation";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { serverAuthCapabilities } from "@/lib/auth/provider-mode";
import styles from "@/components/auth/InnerAuthShell.module.css";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { previewIdentityInvite } from "@/lib/auth/identity";
import { getSession } from "@/lib/auth/session";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { AuthLanguageControl } from "@/components/auth/AuthLanguageControl";
import { AuthAppPrompt } from "@/components/auth/AuthAppPrompt";
import { InnerAuthScreenShell as AuthScreenShell } from "@/components/auth/InnerAuthShell";
import { InviteAccept } from "@/components/auth/clerk/InviteAccept";
import { InviteUnavailable } from "@/components/invite/InviteUnavailable";
import { inviteReasonFromPreview } from "@/lib/invites/reason";

export const metadata = { referrer: "no-referrer" } as const;

export default async function AcceptInvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ revision?: string }>;
}) {
  const { token } = await params;
  const { revision } = await searchParams;
  if (accessEntryEnabled()) return <AccessInvitation token={token === "access" ? null : token}
    revision={revision} capabilities={serverAuthCapabilities()} />;
  const session = await getSession();

  if (!session) {
    // An invite is bound to a specific email — accepting/declining as an
    // anonymous visitor would let anyone flip an invite. Bounce through
    // sign-in and come back to this token after auth. With the Clerk rollout
    // on, the invite context also rides the signed aivo_auth_state cookie so
    // it survives OTP / social / MFA legs (design contract screen F).
    const back = "/invite/" + encodeURIComponent(token) + (revision ? "?" + new URLSearchParams({ revision }) : "");
    redirect(
      clerkWebEnabled()
        ? `/signin?invite=${encodeURIComponent(token)}&returnTo=${encodeURIComponent(back)}`
        : `/signin?returnTo=${encodeURIComponent(back)}`,
    );
  }

  const recipientQuery = new URLSearchParams({ token });
  if (revision) recipientQuery.set("revision", revision);
  if (clerkWebEnabled() && session.provider === "clerk") {
    const identityOrigin = process.env.IDENTITY_SVC_URL;
    if (identityOrigin) {
      const preview = await previewIdentityInvite(identityOrigin, token, fetch, await headers());
      if (!preview.ok) {
        const reason = inviteReasonFromPreview(preview.status, preview.code);
        if (reason === "collaboration") {
          redirect("/accept-invite?" + recipientQuery);
        }
        if (reason === "unknown" || reason === "invalid") {
          return (
            <div data-testid="invite-gate" className={styles.surface}>
              <div className="flex justify-end px-4 pt-4">
                <AuthLanguageControl authenticated />
              </div>
              <InviteUnavailable reason={reason} token={token} />
            </div>
          );
        }
      }
    }
    // Clerk-authenticated adult: identity-svc validates the token + enforces
    // the identity match server-side; mismatch offers sign-out/switch-account
    // and NEVER mutates the invitation.
    return (
      <main className={`${styles.surface} auth-stage min-h-screen px-4 py-6 sm:py-10`}>
        {/* This route lives OUTSIDE the (auth) group, so it mounts the auth-zone language
            control itself. A change re-renders in place; the invitation token in the path
            and the session both survive. */}
        <div className="mx-auto flex w-full max-w-[1040px] justify-end pb-4">
          <AuthLanguageControl authenticated />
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

  // Legacy family links use the exact same recipient-scoped guard as query-style
  // links, including the corrected-roster gate for a school guardian request.
  redirect("/accept-invite?" + recipientQuery);
}

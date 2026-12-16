import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import invitation from "@/components/auth/clerk/AccessInvitation.module.css";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import styles from "@/components/auth/InnerAuthShell.module.css";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { invitationLabels } from "@/components/auth/clerk/AccessInvitationLabels";
import { DistrictInvitationEntry } from "@/components/district-launch/DistrictInvitationEntry";
import { ColdInvitation } from "@/components/adult-workspace/ColdInvitation";
import { AdultWorkspace } from "@/components/adult-workspace/AdultWorkspace";
import { AcceptInviteClient } from "@/components/invite/AcceptInviteClient";
import { webAdultSession } from "@/components/adult-workspace/session";
import { getSession, getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { previewIdentityInvite } from "@/lib/auth/identity";
import { inviteReasonFromPreview } from "@/lib/invites/reason";
import { WelcomeAcceptForm } from "@/components/invite/WelcomeAcceptForm";
import { InviteUnavailable } from "@/components/invite/InviteUnavailable";
import { AuthLanguageControl } from "@/components/auth/AuthLanguageControl";

/**
 * This deep-link route lives OUTSIDE the (auth) group, so every terminal branch hosts the
 * auth-zone language control itself — positioned at the logical inline end so it mirrors
 * under RTL. A language change re-renders in place: `token` and `email` stay in the URL.
 */
function InviteGate({ children, oneProduct = false }: { children: React.ReactNode; oneProduct?: boolean }) {
  return (
    <div
      data-testid="invite-gate"
      className={oneProduct ? `${styles.surface} ${invitation.recipient}` : styles.surface}
      data-access-step={oneProduct ? "recipient" : undefined}
    >
      {/* A flow row, not an overlay: the invite branches centre their own full-height
          stages, and an absolutely-positioned control overlaps their headers at ≤360px. */}
      <div className="flex justify-end px-4 pt-4">
        <AuthLanguageControl />
      </div>
      {children}
    </div>
  );
}

export const dynamic = "force-dynamic";
export const metadata = { referrer: "no-referrer" } as const;

/**
 * Deep-link target for invitation emails: `/accept-invite?token=…&email=…`, and
 * B05 nudges: `/accept-invite?invite=<inviteId>` (signed-in, resolved by id).
 *
 * Two kinds of invite land here:
 *   1. **Password-based (identity-svc `district_admin_invites`)** — staff
 *      (district/school/sponsor admins) and school/NGO-provisioned GUARDIANS.
 *      The recipient has no account yet, so we preview the invite from the token
 *      alone and let them set a password to create/activate it (no prior
 *      sign-in). A guardian invite then routes into the parent assessment.
 *   2. **Family-svc collaboration** — an already-signed-in caregiver/teacher/
 *      therapist accepting access to a learner. These match on the caller's
 *      verified email, so we bounce through sign-in first.
 *
 * We probe identity-svc first: a recognised token is case (1); otherwise we fall
 * back to the signed-in collaboration flow (2). Preview failures map through the
 * shared invite-reason taxonomy (AIVO-DR-0021-C §02.5) so every terminal state
 * renders the reason-mapped `InviteUnavailable` surface instead of leaking a
 * raw HTTP status into the collaboration flow.
 */
export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; email?: string; invite?: string; revision?: string; review?: string }>;
}) {
  const { token, email, invite, revision, review } = await searchParams;
  // The public context lookup cannot identify a private, recipient-bound offer.
  // This continuation always requires the normal signed-in family service checks.
  let recipientReview = review === "recipient" && !!token;
  const publicEntry = accessEntryEnabled();
  if (token && publicEntry && !recipientReview) {
    const hint = revision ? "?" + new URLSearchParams({ revision }) : "";
    redirect("/invite/" + encodeURIComponent(token) + hint);
  }
  const user = await getCurrentUser();
  const teamAccept = await getTranslations("team.accept");

  // Case (1): password-based identity invite (staff or guardian). No prior auth.
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (token && baseUrl && !recipientReview) {
    const preview = await previewIdentityInvite(baseUrl, token, fetch, await headers());
    if (preview.ok) {
      if (preview.invite.role.toUpperCase() === "DISTRICT_ADMIN") {
        return <DistrictInvitationEntry token={token} invite={preview.invite} sessionEmail={user ? (user.email ?? "") : null} />;
      }
      if (user && user.email.toLowerCase() !== preview.invite.email.toLowerCase()) {
        return (
          <InviteGate>
            <div data-testid="invite-wrong-account" className="aivo-access aivo-access-card mx-auto mt-12 text-center [overflow-wrap:anywhere]">
              <h1 className="aivo-access-heading text-center">{teamAccept("wrongAccountTitle")}</h1>
              <p className="aivo-access-lede mt-3">
                {teamAccept("wrongAccountBody", {
                  invited: preview.invite.email,
                  current: user.email,
                })}
              </p>
              <a href={`/signin?returnTo=${encodeURIComponent(`/accept-invite?token=${token}`)}`} className="aivo-access-primary mt-5 inline-flex w-full items-center justify-center gap-2 px-4 py-3">
                {teamAccept("wrongAccountCta")}
              </a>
            </div>
          </InviteGate>
        );
      }
      const isGuardian = preview.invite.role.toUpperCase() === "PARENT";
      return (
        <InviteGate>
          <WelcomeAcceptForm
            token={token}
            email={preview.invite.email}
            name={preview.invite.name}
            role={preview.invite.role}
            isGuardian={isGuardian}
            orgName={preview.invite.districtName}
            schoolName={preview.invite.schoolName}
          />
        </InviteGate>
      );
    }
    const reason = inviteReasonFromPreview(preview.status, preview.code);
    // "collaboration" (404 + NOT_IDENTITY_INVITE) is the explicit "this token
    // belongs to family-svc" signal → the signed-in flow below. "invalid" also
    // falls through today: the current identity-svc answers 400 for ANY token
    // it doesn't recognise — including every valid family-svc collaboration
    // token — so treating it as terminal would break collaboration deep links.
    // Private family offers are absent from the public identity tables. A
    // clean miss continues only to token-scoped reads by the signed-in adult.
    if (reason === "unknown") recipientReview = true;
    else if (reason !== "collaboration" && reason !== "invalid") {
      return (
        <InviteGate>
          <InviteUnavailable reason={reason} token={token} />
        </InviteGate>
      );
    }
  }

  // Case (2): family-svc collaboration — requires a signed-in, email-verified
  // invitee. Bounce through sign-in and return here.
  if (!user) {
    const qs = new URLSearchParams();
    if (token) qs.set("token", token);
    if (email) qs.set("email", email);
    if (invite) qs.set("invite", invite);
    if (revision) qs.set("revision", revision);
    if (recipientReview) qs.set("review", "recipient");
    const here = `/accept-invite${qs.toString() ? `?${qs.toString()}` : ""}`;
    redirect(`/signin?returnTo=${encodeURIComponent(here)}`);
  }

  const session = await getSession();
  const adult = session ? await webAdultSession(session) : null;
  if (adult) {
    const homeHref = roleHome(user.role);
    const oneProduct = oneProductAccessEnabled();
    const offlineTitle = oneProduct ? invitationLabels(await getLocale()).offline : undefined;
    return <InviteGate oneProduct={oneProduct}>{token
      ? <ColdInvitation offlineTitle={offlineTitle} token={token} revision={revision} session={adult} homeHref={homeHref} currentEmail={user.email} inviteEmail={email ?? null} allowTeamFallback={!recipientReview}/>
      : invite
        ? <AdultWorkspace initial={{ screen: 'INV5', recordId: invite, ...(revision ? { revision } : {}) }} session={adult} homeHref={homeHref}/>
        // No credential and no record to open: the signed-in recipient's own
        // pending collaboration (team) invitations, which match on the
        // verified email — the adult workspace has no record to serve here.
        : <AcceptInviteClient offlineTitle={offlineTitle} token={null} inviteId={null} inviteEmail={email ?? null} currentEmail={user.email} homeHref={homeHref}/>
    }</InviteGate>;
  }
  // Staff-account activation was handled by the identity branch above. A non-adult
  // workspace cannot accept family profile membership on another person's behalf.
  redirect(roleHome(user.role));
}

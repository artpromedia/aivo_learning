import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { previewIdentityInvite } from "@/lib/auth/identity";
import { AcceptInviteClient } from "@/components/invite/AcceptInviteClient";
import { WelcomeAcceptForm } from "@/components/invite/WelcomeAcceptForm";
import { InviteUnavailable } from "@/components/invite/InviteUnavailable";

export const dynamic = "force-dynamic";

/**
 * Deep-link target for invitation emails: `/accept-invite?token=…&email=…`.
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
 * back to the signed-in collaboration flow (2).
 */
export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; email?: string }>;
}) {
  const { token, email } = await searchParams;

  // Case (1): password-based identity invite (staff or guardian). No prior auth.
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (token && baseUrl) {
    const preview = await previewIdentityInvite(baseUrl, token);
    if (preview.ok) {
      const isGuardian = preview.invite.role.toUpperCase() === "PARENT";
      return (
        <WelcomeAcceptForm
          token={token}
          email={preview.invite.email}
          name={preview.invite.name}
          role={preview.invite.role}
          isGuardian={isGuardian}
          orgName={preview.invite.districtName}
          schoolName={preview.invite.schoolName}
        />
      );
    }
    // A 410/409 means the identity invite existed but is expired/already used —
    // surface that rather than misrouting into the collaboration flow.
    if (preview.status === 410 || preview.status === 409) {
      return <InviteUnavailable reason={preview.error} status={preview.status} />;
    }
  }

  // Case (2): family-svc collaboration — requires a signed-in, email-verified
  // invitee. Bounce through sign-in and return here.
  const user = await getCurrentUser();
  if (!user) {
    const qs = new URLSearchParams();
    if (token) qs.set("token", token);
    if (email) qs.set("email", email);
    const here = `/accept-invite${qs.toString() ? `?${qs.toString()}` : ""}`;
    redirect(`/signin?returnTo=${encodeURIComponent(here)}`);
  }

  return (
    <AcceptInviteClient
      token={token ?? null}
      inviteEmail={email ?? null}
      currentEmail={user.email}
      homeHref={roleHome(user.role)}
    />
  );
}

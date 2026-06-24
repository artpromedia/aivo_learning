import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { AcceptInviteClient } from "@/components/invite/AcceptInviteClient";

/**
 * Deep-link target for invitation emails: `/accept-invite?token=…&email=…`.
 *
 * The email link lands here. If the recipient isn't signed in we bounce them
 * through `/signin` and back (returnTo is validated same-site in the signin
 * action, so this can't become an open redirect). Once signed in, the client
 * island runs the real token-bound accept/decline against family-svc — which
 * additionally requires the caller to have VERIFIED the invited address.
 */
export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; email?: string }>;
}) {
  const { token, email } = await searchParams;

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

import { headers } from "next/headers";
import { InviteUnavailable } from "@/components/invite/InviteUnavailable";
import { DistrictInvitationEntry, DistrictInvitationFrame } from "@/components/district-launch/DistrictInvitationEntry";
import { districtInvitePath } from "@/lib/auth/district-invite-link";
import { previewIdentityInvite } from "@/lib/auth/identity";
import { getCurrentUser } from "@/lib/auth/session";
import { inviteReasonFromPreview } from "@/lib/invites/reason";

export const dynamic = "force-dynamic";
export const metadata = { referrer: "no-referrer" } as const;

/** Outside the protected console and outside the native app's universal-link prefixes. */
export default async function DistrictAccessPage({ searchParams }: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (typeof token !== "string" || !districtInvitePath(token) || !baseUrl) {
    return <DistrictInvitationFrame><InviteUnavailable district reason={baseUrl ? "invalid" : "server_error"} /></DistrictInvitationFrame>;
  }
  const preview = await previewIdentityInvite(baseUrl, token, fetch, await headers());
  if (!preview.ok) {
    const reason = inviteReasonFromPreview(preview.status, preview.code);
    return <DistrictInvitationFrame>
      <InviteUnavailable district reason={reason === "collaboration" ? "invalid" : reason} token={reason === "collaboration" ? undefined : token} />
    </DistrictInvitationFrame>;
  }
  if (preview.invite.role.toUpperCase() !== "DISTRICT_ADMIN") {
    return <DistrictInvitationFrame><InviteUnavailable district reason="invalid" /></DistrictInvitationFrame>;
  }
  const user = await getCurrentUser();
  return <DistrictInvitationEntry token={token} invite={preview.invite} sessionEmail={user ? (user.email ?? "") : null} />;
}

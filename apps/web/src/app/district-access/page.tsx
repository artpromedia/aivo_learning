import { headers } from "next/headers";
import { InviteUnavailable } from "@/components/invite/InviteUnavailable";
import { DistrictInvitationEntry, DistrictInvitationFrame } from "@/components/district-launch/DistrictInvitationEntry";
import { districtInvitePath } from "@/lib/auth/district-invite-link";
import { previewIdentityInvite } from "@/lib/auth/identity";
import { getCurrentUser } from "@/lib/auth/session";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { inviteReasonFromPreview, type InviteReason } from "@/lib/invites/reason";

export const dynamic = "force-dynamic";
export const metadata = { referrer: "no-referrer" } as const;

function unavailable(reason: InviteReason, token?: string) {
  const oneProduct = oneProductAccessEnabled();
  return (
    <DistrictInvitationFrame oneProduct={oneProduct}>
      <InviteUnavailable district embedded={oneProduct} reason={reason} token={token} />
    </DistrictInvitationFrame>
  );
}

/** Outside the protected console and outside the native app's universal-link prefixes. */
export default async function DistrictAccessPage({ searchParams }: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (typeof token !== "string" || !districtInvitePath(token) || !baseUrl) {
    return unavailable(baseUrl ? "invalid" : "server_error");
  }
  const preview = await previewIdentityInvite(baseUrl, token, fetch, await headers());
  if (!preview.ok) {
    const reason = inviteReasonFromPreview(preview.status, preview.code);
    return reason === "collaboration" ? unavailable("invalid") : unavailable(reason, token);
  }
  if (preview.invite.role.toUpperCase() !== "DISTRICT_ADMIN") {
    return unavailable("invalid");
  }
  const user = await getCurrentUser();
  return (
    <DistrictInvitationEntry
      token={token}
      invite={preview.invite}
      sessionEmail={user ? (user.email ?? "") : null}
      oneProduct={oneProductAccessEnabled()}
    />
  );
}

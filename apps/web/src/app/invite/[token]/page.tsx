import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { AcceptInviteView } from "@/components/invite/AcceptInviteView";

export default async function AcceptInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const user = await getCurrentUser();
  if (!user) {
    // An invite is bound to a specific email — accepting/declining as an
    // anonymous visitor would let anyone flip an invite. Bounce through sign-in
    // and come back to this token after auth.
    redirect(`/signin?returnTo=${encodeURIComponent(`/invite/${token}`)}`);
  }
  return <AcceptInviteView token={token} currentEmail={user.email ?? null} />;
}

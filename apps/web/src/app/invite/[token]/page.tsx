import { getCurrentUser } from "@/lib/auth/session";
import { AcceptInviteView } from "@/components/invite/AcceptInviteView";

export default async function AcceptInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const user = await getCurrentUser();
  return <AcceptInviteView token={token} currentEmail={user?.email ?? null} />;
}

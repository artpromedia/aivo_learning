import { requireRole } from "@/lib/auth/session";
import { SPONSOR_CONSOLE_ROLES } from "@/lib/admin/access";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { SponsorFacilitatorsConsole } from "@/components/admin/SponsorFacilitatorsConsole";

export const metadata = {
  title: "Community Facilitators — Sponsor Console",
};

export default async function SponsorFacilitatorsPage() {
  const { user, allowed } = await requireRole([...SPONSOR_CONSOLE_ROLES]);
  if (!allowed) return <RoleDenied user={user} />;
  return <SponsorFacilitatorsConsole />;
}

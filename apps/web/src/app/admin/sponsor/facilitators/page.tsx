import { requireRole } from "@/lib/auth/session";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { SponsorFacilitatorsConsole } from "@/components/admin/SponsorFacilitatorsConsole";

export const metadata = {
  title: "Community Facilitators — Sponsor Console",
};

export default async function SponsorFacilitatorsPage() {
  const { user, allowed } = await requireRole(["district_admin"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <SponsorFacilitatorsConsole />;
}

import { requireRole } from "@/lib/auth/session";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { FacilitatorWorkspace } from "@/components/facilitator/FacilitatorWorkspace";

export const metadata = {
  title: "Community Facilitator Workspace — AIVO Learning",
};

export default async function FacilitatorHomePage() {
  const { user, allowed } = await requireRole(["community_facilitator", "district_admin"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <FacilitatorWorkspace initialName={user.name} />;
}

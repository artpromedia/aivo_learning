import { DistrictInvitations } from "@/components/admin/DistrictInvitations";

/**
 * Unified district invitation console (DoD §16). The district layout gates this
 * route to DISTRICT_ADMIN / PLATFORM_ADMIN; the backend
 * (`/api/district/invitations`) re-checks role + tenant scope and audits every
 * read and mutation. The page itself is presentation only.
 */
export default function DistrictInvitationsPage() {
  return <DistrictInvitations />;
}

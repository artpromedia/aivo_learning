import { DistrictSchoolAdmins } from "@/components/admin/DistrictSchoolAdmins";

/**
 * District school-admin / SPED-lead assignment management page
 * (ADMIN-SCOPE-001 / Inc 28). The district layout already gates this
 * route to DISTRICT_ADMIN and PLATFORM_ADMIN; the backend
 * (`/api/district/school-assignments`) re-checks role + tenant scope
 * and requires step-up for mutations. The page itself is presentation
 * only.
 */
export default function DistrictSchoolAdminsPage() {
  return <DistrictSchoolAdmins />;
}

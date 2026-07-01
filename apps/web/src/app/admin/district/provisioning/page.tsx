import { DistrictProvisioning } from "@/components/admin/DistrictProvisioning";

/**
 * District provisioning hub (DoD §17). The district layout gates this route to
 * DISTRICT_ADMIN / PLATFORM_ADMIN; the backend (`/api/district/provisioning/*`)
 * re-checks role + tenant scope and audits reads + the record mutation.
 * Presentation only.
 */
export default function DistrictProvisioningPage() {
  return <DistrictProvisioning />;
}

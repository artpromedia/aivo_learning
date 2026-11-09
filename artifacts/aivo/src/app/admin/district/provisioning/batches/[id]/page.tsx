import { DistrictProvisioningBatch } from "@/components/admin/DistrictProvisioningBatch";

/**
 * District provisioning batch detail (DoD §17). Shows the real per-row outcome
 * of a recorded provisioning run. Gated by the district layout; the backend
 * (`GET /api/district/provisioning/batches/:id`) is tenant-scoped and 404s a
 * batch owned by another district. The batch id is read client-side from the
 * route (matching the other district [id] pages).
 */
export default function DistrictProvisioningBatchPage() {
  return <DistrictProvisioningBatch />;
}

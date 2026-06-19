import { IntegrationsView } from "@/components/admin/IntegrationsView";

// Integrations & data (Integrations.dc.html). District-scoped — available to all
// admins (the admin layout already gates to admin roles).
export default function AdminIntegrationsPage() {
  return <IntegrationsView />;
}

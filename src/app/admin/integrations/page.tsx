import { PlatformGate } from "@/components/admin/PlatformGate";
import { IntegrationsView } from "@/components/admin/IntegrationsView";

export default function AdminIntegrationsPage() {
  return (
    <PlatformGate>
      <IntegrationsView />
    </PlatformGate>
  );
}

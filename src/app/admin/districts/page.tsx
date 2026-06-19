import { PlatformGate } from "@/components/admin/PlatformGate";
import { TenantsView } from "@/components/admin/TenantsView";

export default function AdminDistrictsPage() {
  return (
    <PlatformGate>
      <TenantsView />
    </PlatformGate>
  );
}

import { PlatformGate } from "@/components/admin/PlatformGate";
import { CollaborationLimitsView } from "@/components/admin/CollaborationLimitsView";

export default function AdminCollaborationLimitsPage() {
  return (
    <PlatformGate>
      <CollaborationLimitsView />
    </PlatformGate>
  );
}

import { PlatformGate } from "@/components/admin/PlatformGate";
import { AivoBrainView } from "@/components/admin/AivoBrainView";

export default function AdminBrainPage() {
  return (
    <PlatformGate>
      <AivoBrainView />
    </PlatformGate>
  );
}

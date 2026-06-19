import { PlatformGate } from "@/components/admin/PlatformGate";
import { TrustSafety } from "@/components/admin/TrustSafety";

// Trust, safety & accessibility (TrustSafety.dc.html). Platform-admin only —
// audit log + compliance are platform-level; district/school admins see PermissionDenied.
export default function AdminTrustPage() {
  return (
    <PlatformGate>
      <TrustSafety />
    </PlatformGate>
  );
}

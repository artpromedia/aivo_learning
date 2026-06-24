import { PlatformGate } from "@/components/admin/PlatformGate";
import { ImpersonationAudit } from "@/components/admin/ImpersonationAudit";

// Impersonation audit — platform-admin only. The console reads the real
// impersonation history; the backend additionally scopes non-platform roles to
// their own sessions, so this is defence in depth.
export default function AdminImpersonationPage() {
  return (
    <PlatformGate>
      <ImpersonationAudit />
    </PlatformGate>
  );
}

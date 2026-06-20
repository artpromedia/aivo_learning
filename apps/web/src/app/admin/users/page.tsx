import { PlatformGate } from "@/components/admin/PlatformGate";
import { PlatformUsers } from "@/components/admin/PlatformUsers";

export default function AdminUsersPage() {
  return (
    <PlatformGate>
      <PlatformUsers />
    </PlatformGate>
  );
}

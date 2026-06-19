import { PlatformGate } from "@/components/admin/PlatformGate";
import { ContentStudio } from "@/components/admin/ContentStudio";

// Content Studio (ContentStudio.dc.html). Platform-admin only — curriculum
// authoring/publishing; district/school admins see PermissionDenied.
export default function AdminContentPage() {
  return (
    <PlatformGate>
      <ContentStudio />
    </PlatformGate>
  );
}

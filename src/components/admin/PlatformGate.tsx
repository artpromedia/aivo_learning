import * as React from "react";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";

/** Server role-gate: platform-admin-only consoles render PermissionDenied for
 *  district/school admins. */
export async function PlatformGate({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (user?.role !== "platform_admin") {
    const t = await getTranslations("admin");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("deniedTitle")} body={t("deniedBody")} />
      </div>
    );
  }
  return <>{children}</>;
}

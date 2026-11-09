import * as React from "react";
import { getTranslations } from "next-intl/server";
import type { User } from "@/lib/contracts/types";
import { roleHome, roleLabelKey } from "@/lib/auth/roles";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { PermissionDenied } from "@/components/states/PermissionDenied";

/** Shown by a role layout when the signed-in user's role is not permitted. */
export async function RoleDenied({ user }: { user: User }) {
  const t = await getTranslations();
  const roleLabel = t(roleLabelKey(user.role));

  return (
    <div className="auth-stage flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md">
        <PermissionDenied
          title={t("auth.denied.title")}
          body={t("auth.denied.body", { role: roleLabel })}
          actionLabel={t("auth.denied.goToDashboard")}
          actionHref={roleHome(user.role)}
        />
        <SignOutForm className="mt-3 text-center">
          <button
            type="submit"
            className="text-sm font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("auth.denied.switchAccount")}
          </button>
        </SignOutForm>
      </div>
    </div>
  );
}

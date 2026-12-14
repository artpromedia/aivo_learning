import * as React from "react";
import { getTranslations } from "next-intl/server";
import type { User } from "@/lib/contracts/types";
import { roleDeniedAreaKey, roleHome, roleHomeAdmitsRole, roleLabelKey } from "@/lib/auth/roles";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { PermissionDenied } from "@/components/states/PermissionDenied";

const SUPPORT_EMAIL = "support@aivolearning.com";

export interface RoleDeniedProps {
  /** Signed-in user refused by a layout, or omitted for unmapped provisionable roles (S1 / ED-2). */
  user?: User;
  /** Optional explicit area name; defaults to the area associated with the user's roleHome. */
  areaLabel?: string;
  /** Optional path prefix of the area that refused the user; prevents linking back into it. */
  deniedPath?: string;
  /** Raw UPPERCASE identity-svc role for unmapped provisionable roles (e.g. INTERVENER, SCHOOL_NURSE). */
  rawRole?: string;
}

/** Shown by a role layout when the signed-in user's role is not permitted, or when a workspace is not set up for a role. */
export async function RoleDenied({ user, areaLabel, deniedPath }: RoleDeniedProps) {
  const t = await getTranslations();
  const home = user ? roleHome(user.role) : null;
  const canReturnHome = Boolean(
    user &&
      home &&
      roleHomeAdmitsRole(user.role) &&
      (!deniedPath || !home.startsWith(deniedPath)),
  );

  if (canReturnHome && user && home) {
    const roleLabel = t(roleLabelKey(user.role));
    return (
      <div className="auth-stage flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md">
          <PermissionDenied
            title={t("auth.denied.title")}
            body={t("auth.denied.body", { role: roleLabel })}
            actionLabel={t("auth.denied.goToDashboard")}
            actionHref={home}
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

  const area = areaLabel ?? (user ? t(roleDeniedAreaKey(user.role)) : t("auth.denied.workspaceArea"));

  return (
    <div className="auth-stage flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md" data-testid="workspace-not-set-up">
        <PermissionDenied
          title={t("auth.denied.notSetUpTitle")}
          body={t("auth.denied.notSetUpBody", { area })}
        />
        <div className="mt-4 flex flex-col items-center gap-3 text-center">
          {user ? (
            <SignOutForm>
              <button
                type="submit"
                className="text-sm font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t("auth.shell.signOut")}
              </button>
            </SignOutForm>
          ) : (
            <a
              href="/signin"
              className="text-sm font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("auth.denied.backToSignIn")}
            </a>
          )}
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="text-sm text-muted-strong underline hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("auth.denied.helpContact")}
          </a>
        </div>
      </div>
    </div>
  );
}

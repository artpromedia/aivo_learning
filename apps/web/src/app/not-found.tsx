import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { AccessStatus, statusAction } from "@/components/auth/AccessStatus";
import { NotFound } from "@/components/states/PermissionDenied";
import { roleHome } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";

export default async function NotFoundPage() {
  const [t, user] = await Promise.all([getTranslations("common.states"), getCurrentUser()]);
  const home = user ? roleHome(user.role) : "/";
  if (oneProductAccessEnabled()) {
    return (
      <AccessStatus
        kind="missing"
        title={t("notFoundTitle")}
        body={t("notFoundBody")}
        learner={user?.role === "learner"}
      >
        <Link href={home} className={statusAction}>{t("goHome")}</Link>
      </AccessStatus>
    );
  }
  return (
    <div className="auth-stage flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <NotFound
          title={t("notFoundTitle")}
          body={t("notFoundBody")}
          actionLabel={t("goHome")}
          actionHref={home}
        />
      </div>
    </div>
  );
}

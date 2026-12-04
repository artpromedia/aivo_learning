import { getTranslations } from "next-intl/server";
import { NotFound } from "@/components/states/PermissionDenied";
import { roleHome } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";

export default async function NotFoundPage() {
  const [t, user] = await Promise.all([getTranslations("common.states"), getCurrentUser()]);
  return (
    <div className="auth-stage flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <NotFound
          title={t("notFoundTitle")}
          body={t("notFoundBody")}
          actionLabel={t("goHome")}
          actionHref={user ? roleHome(user.role) : "/"}
        />
      </div>
    </div>
  );
}

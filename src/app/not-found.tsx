import { getTranslations } from "next-intl/server";
import { NotFound } from "@/components/states/PermissionDenied";

export default async function NotFoundPage() {
  const t = await getTranslations("common.states");
  return (
    <div className="auth-stage flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <NotFound
          title={t("notFoundTitle")}
          body={t("notFoundBody")}
          actionLabel={t("goHome")}
          actionHref="/"
        />
      </div>
    </div>
  );
}

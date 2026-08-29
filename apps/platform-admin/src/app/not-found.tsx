import { getTranslations } from "next-intl/server";

/**
 * Non-disclosing 404 (§4). Reveals nothing about the platform plane — the same
 * page is shown for a wrong route, a denied host, or an unknown path.
 */
export default async function NotFound() {
  const t = await getTranslations("errors");
  return (
    <main className="flex min-h-screen items-center justify-center bg-plane-50">
      <div className="text-center">
        <p className="text-sm text-slate-400">{t("notFound")}</p>
      </div>
    </main>
  );
}

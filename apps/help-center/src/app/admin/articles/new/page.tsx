import * as React from "react";
import { getTranslations } from "next-intl/server";
import { CATEGORIES } from "@/content/categories";
import { ALL_AUDIENCES } from "@/content/types";
import { createDraftAction } from "../../actions";
import { adminErrorText } from "../../errors";
import { AdminPageHeader, Banner, inputClass, labelClass } from "@/components/page-kit";

export default async function NewDraftPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const t = await getTranslations("admin.newDraft");
  const tAudiences = await getTranslations("admin.audiences");
  const tErrors = await getTranslations("admin.errors");
  const errorText = adminErrorText(tErrors, error);
  return (
    <div className="mx-auto max-w-2xl">
      <AdminPageHeader title={t("title")} description={t.rich("intro", { strong: (chunks) => <strong>{chunks}</strong> })} />

      {errorText ? <div className="mt-4"><Banner tone="danger" role="alert">{errorText}</Banner></div> : null}

      <form action={createDraftAction} className="mt-6 flex flex-col gap-4 rounded-md border border-default bg-canvas p-5 sm:p-6">
        <label className="text-sm">
          <span className={labelClass}>{t("fieldTitle")}</span>
          <input name="title" required className={inputClass} />
        </label>
        <label className="text-sm">
          <span className={labelClass}>{t("fieldSlug")}</span>
          <input name="slug" required pattern="[a-z0-9-]+" placeholder={t("slugPlaceholder")} className={`${inputClass} font-mono text-sm`} />
        </label>
        <label className="text-sm">
          <span className={labelClass}>{t("fieldSummary")}</span>
          <input name="summary" required className={inputClass} />
        </label>
        <label className="text-sm">
          <span className={labelClass}>{t("fieldCategory")}</span>
          <select name="categoryId" required className={inputClass}>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        <fieldset className="text-sm">
          <legend className={labelClass}>{t("audiences")}</legend>
          <div className="flex flex-wrap gap-2">
            {ALL_AUDIENCES.map((a) => (
              <label key={a} className="inline-flex items-center gap-1.5 rounded-pill border border-default px-3 py-1.5">
                <input type="checkbox" name="audiences" value={a} defaultChecked={a === "public"} className="size-3.5 accent-action" /> {tAudiences(a)}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="text-sm">
          <span className={labelClass}>{t("fieldBody")}</span>
          <textarea name="body" rows={10} required className={`${inputClass} min-h-56`} placeholder={t("bodyPlaceholder")} />
        </label>
        <button type="submit" className="min-h-[44px] self-start rounded-sm bg-action px-6 py-2.5 text-sm font-semibold text-action-fg transition hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("submit")}</button>
      </form>
    </div>
  );
}

import * as React from "react";
import { getTranslations } from "next-intl/server";
import { CATEGORIES } from "@/content/categories";
import { ALL_AUDIENCES } from "@/content/types";
import { createDraftAction } from "../../actions";
import { adminErrorText } from "../../errors";

export default async function NewDraftPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const t = await getTranslations("admin.newDraft");
  const tAudiences = await getTranslations("admin.audiences");
  const tErrors = await getTranslations("admin.errors");
  const errorText = adminErrorText(tErrors, error);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-base text-muted">
        {t.rich("intro", { strong: (chunks) => <strong>{chunks}</strong> })}
      </p>

      {errorText ? <div role="alert" className="mt-4 rounded-lg border border-[var(--status-watch-fg)] bg-[var(--status-watch-bg)] px-4 py-3 text-sm font-semibold text-error">{errorText}</div> : null}

      <form action={createDraftAction} className="mt-6 flex flex-col gap-4">
        <label className="text-sm">
          <span className="mb-1.5 block font-bold text-ink">{t("fieldTitle")}</span>
          <input name="title" required className="w-full rounded-lg border border-default px-3.5 py-2.5 text-base" />
        </label>
        <label className="text-sm">
          <span className="mb-1.5 block font-bold text-ink">{t("fieldSlug")}</span>
          <input name="slug" required pattern="[a-z0-9-]+" placeholder={t("slugPlaceholder")} className="w-full rounded-lg border border-default px-3.5 py-2.5 font-mono text-sm" />
        </label>
        <label className="text-sm">
          <span className="mb-1.5 block font-bold text-ink">{t("fieldSummary")}</span>
          <input name="summary" required className="w-full rounded-lg border border-default px-3.5 py-2.5 text-base" />
        </label>
        <label className="text-sm">
          <span className="mb-1.5 block font-bold text-ink">{t("fieldCategory")}</span>
          <select name="categoryId" required className="w-full rounded-lg border border-default px-3.5 py-2.5 text-base">
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        <fieldset className="text-sm">
          <legend className="mb-1.5 font-bold text-ink">{t("audiences")}</legend>
          <div className="flex flex-wrap gap-2">
            {ALL_AUDIENCES.map((a) => (
              <label key={a} className="inline-flex items-center gap-1.5 rounded-pill border border-default px-3 py-1.5">
                <input type="checkbox" name="audiences" value={a} defaultChecked={a === "public"} className="size-3.5 accent-action" /> {tAudiences(a)}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="text-sm">
          <span className="mb-1.5 block font-bold text-ink">{t("fieldBody")}</span>
          <textarea name="body" rows={10} required className="w-full rounded-lg border border-default px-3.5 py-2.5 text-base" placeholder={t("bodyPlaceholder")} />
        </label>
        <button type="submit" className="self-start rounded-pill bg-action hover:bg-action-hover px-6 py-2.5 text-sm font-semibold text-action-fg ">{t("submit")}</button>
      </form>
    </div>
  );
}

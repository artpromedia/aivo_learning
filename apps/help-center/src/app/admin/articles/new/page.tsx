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
      <h1 className="font-heading text-2xl font-bold text-[#1C1733]">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-[#5B5470]">
        {t.rich("intro", { strong: (chunks) => <strong>{chunks}</strong> })}
      </p>

      {errorText ? <div role="alert" className="mt-4 rounded-[12px] border border-[#FBD5D5] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-error">{errorText}</div> : null}

      <form action={createDraftAction} className="mt-6 flex flex-col gap-4">
        <label className="text-sm">
          <span className="mb-1.5 block font-bold text-[#1C1733]">{t("fieldTitle")}</span>
          <input name="title" required className="w-full rounded-[12px] border border-[#E6E0F4] px-3.5 py-2.5 text-[15px]" />
        </label>
        <label className="text-sm">
          <span className="mb-1.5 block font-bold text-[#1C1733]">{t("fieldSlug")}</span>
          <input name="slug" required pattern="[a-z0-9-]+" placeholder={t("slugPlaceholder")} className="w-full rounded-[12px] border border-[#E6E0F4] px-3.5 py-2.5 font-mono text-[14px]" />
        </label>
        <label className="text-sm">
          <span className="mb-1.5 block font-bold text-[#1C1733]">{t("fieldSummary")}</span>
          <input name="summary" required className="w-full rounded-[12px] border border-[#E6E0F4] px-3.5 py-2.5 text-[15px]" />
        </label>
        <label className="text-sm">
          <span className="mb-1.5 block font-bold text-[#1C1733]">{t("fieldCategory")}</span>
          <select name="categoryId" required className="w-full rounded-[12px] border border-[#E6E0F4] px-3.5 py-2.5 text-[15px]">
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        <fieldset className="text-sm">
          <legend className="mb-1.5 font-bold text-[#1C1733]">{t("audiences")}</legend>
          <div className="flex flex-wrap gap-2">
            {ALL_AUDIENCES.map((a) => (
              <label key={a} className="inline-flex items-center gap-1.5 rounded-pill border border-[#E6E0F4] px-3 py-1.5">
                <input type="checkbox" name="audiences" value={a} defaultChecked={a === "public"} className="size-3.5 accent-[#7C3AED]" /> {tAudiences(a)}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="text-sm">
          <span className="mb-1.5 block font-bold text-[#1C1733]">{t("fieldBody")}</span>
          <textarea name="body" rows={10} required className="w-full rounded-[12px] border border-[#E6E0F4] px-3.5 py-2.5 text-[15px]" placeholder={t("bodyPlaceholder")} />
        </label>
        <button type="submit" className="self-start rounded-pill bg-gradient-primary px-6 py-2.5 text-sm font-semibold text-white shadow-purple">{t("submit")}</button>
      </form>
    </div>
  );
}

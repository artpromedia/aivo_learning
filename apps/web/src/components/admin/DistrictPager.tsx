"use client";

import { useTranslations } from "next-intl";

/** Minimal prev/next pager for the district console tables. Hidden when there's a single page. */
export function Pager({
  page,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  const t = useTranslations("admin.district.pages");
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-[13px]">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className="rounded-[10px] border border-default bg-card px-3 py-1.5 font-bold text-muted-strong hover:bg-surface disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {t("prev")}
      </button>
      <span className="font-bold text-muted">{t("pageOf", { page, total: pages })}</span>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        className="rounded-[10px] border border-default bg-card px-3 py-1.5 font-bold text-muted-strong hover:bg-surface disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {t("next")}
      </button>
    </div>
  );
}

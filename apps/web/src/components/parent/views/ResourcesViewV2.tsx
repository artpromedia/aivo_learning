"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import { Sparkles, Search, ChevronRight, BookOpen, Star } from "lucide-react";
import { cn } from "@/lib/cn";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import {
  CompactEmptyState,
  ForwardArrow,
  HomeSectionHeader,
} from "@/components/home";
import { useParentLearners } from "../ParentLearnerContext";
import { ParentLearnerSwitcher } from "../ParentHomeV2";
import {
  LIBRARY_GUIDE_KEYS,
  RECOMMENDED_GUIDE_KEYS,
  withStableKeys,
} from "@/lib/parent-resource-guides";

// Home-framework recomposition of the parent Resources library (the only
// composition since the W6 cleanup): the editorial catalog + the user's
// durable saved list — recomposed onto the shared home kit. Layer order mirrors the role homes: context header with
// the ONE learner switcher (the recommended module binds to the active
// learner) → learner-bound recommended module in the primary emphasis → the
// filterable library → doc-09 340px utility rail.
type Item = { key: string; title: string; desc: string; cat: string };

const CATS = ["all", "learningTips", "iepSupport", "homeStrategies", "communication", "downloads"] as const;
const CAT_TINT: Record<string, string> = {
  learningTips: "bg-primary/10 text-primary-dark",
  iepSupport: "bg-emerald-50 text-emerald-600",
  homeStrategies: "bg-sky-50 text-sky-600",
  communication: "bg-orange-50 text-orange-600",
  downloads: "bg-amber-50 text-amber-600",
};

export function ResourcesViewV2() {
  const t = useTranslations("parent.resources");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { activeLearner } = useParentLearners();
  const name = activeLearner?.firstName ?? tc("aLearner");

  const content = useResult(() => api.getResourceLibrary(locale), [locale]);
  const lib = content.status === "success" ? content.data : undefined;
  const [savedOverride, setSavedOverride] = React.useState<api.SavedResourceRef[] | null>(null);
  const savedList = savedOverride ?? lib?.saved ?? [];
  const savedKeys = new Set(savedList.map((r) => r.resourceKey));

  // Stable keys by catalog position — never derived from the translated title
  // (non-Latin titles slugify to "" / ambiguous stems, which broke links and
  // saved-state keys off-English).
  const recommended: Item[] = lib?.recommended ?? withStableKeys(t.raw("recommended") as Omit<Item, "key">[], RECOMMENDED_GUIDE_KEYS);
  const list: Item[] = lib?.library ?? withStableKeys(t.raw("list") as Omit<Item, "key">[], LIBRARY_GUIDE_KEYS);
  const [cat, setCat] = React.useState<string>("all");
  const [query, setQuery] = React.useState("");

  const toggleSave = async (item: Item) => {
    const next = !savedKeys.has(item.key);
    const res = await api.setResourceSaved(item.key, next, { title: item.title, category: item.cat });
    if (res.status === "success" && res.data) setSavedOverride(res.data.saved);
  };

  const q = query.trim().toLowerCase();
  const filtered = (cat === "all" ? list : list.filter((r) => r.cat === cat)).filter(
    (r) => !q || r.title.toLowerCase().includes(q) || r.desc.toLowerCase().includes(q),
  );
  const filterActive = cat !== "all" || q.length > 0;

  return (
    <div className="space-y-[18px]">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-[30px] font-bold leading-tight text-ink">{t("title")}</h1>
          <p className="mt-1 text-[15px] text-muted">{t("subtitle", { learner: name })}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3 pt-1.5">
          <ParentLearnerSwitcher />
        </div>
      </header>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-[18px]">
          {/* learner-bound recommendations carry the primary emphasis */}
          <section
            aria-label={t("recommendedFor", { learner: name })}
            className="rounded-[22px] border-2 border-primary/25 bg-gradient-to-br from-primary/10 via-card to-card p-6 shadow-card"
          >
            <div className="mb-3.5 flex items-center gap-2 font-heading text-base font-bold text-ink">
              <Sparkles className="size-[18px] text-primary" aria-hidden /> {t("recommendedFor", { learner: name })}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {recommended.map((r) => (
                <div key={r.key} className="rounded-[14px] border border-subtle bg-card p-4">
                  <span className={cn("inline-block rounded-pill px-2.5 py-1 text-[10px] font-extrabold", CAT_TINT[r.cat])}>
                    {t(`categories.${r.cat}`)}
                  </span>
                  <div className="mt-2.5 text-sm font-extrabold text-ink">{r.title}</div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{r.desc}</p>
                  <Link
                    href={`/parent/resources/${r.key}`}
                    className="mt-2.5 inline-block text-[12.5px] font-extrabold text-primary hover:underline"
                  >
                    {t("readGuide")} <ForwardArrow />
                  </Link>
                </div>
              ))}
            </div>
          </section>

          <section aria-label={t("libraryTitle")}>
            <HomeSectionHeader title={t("libraryTitle")} />
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("libraryTitle")}>
              {CATS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  aria-pressed={cat === c}
                  className={cn(
                    "rounded-pill px-[15px] py-1.5 text-[12.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    cat === c ? "bg-primary text-white" : "border border-default bg-card text-muted-strong hover:bg-surface",
                  )}
                >
                  {t(`categories.${c}`)}
                </button>
              ))}
            </div>

            {filtered.length === 0 ? (
              // Doc 13: an empty result is a quiet row, never blank space — and
              // a filtered-out library is NOT "no resources yet".
              <CompactEmptyState
                className="mt-3"
                icon="📚"
                message={filterActive ? t("noMatches") : t("emptyBody", { learner: name })}
                action={
                  filterActive ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCat("all");
                        setQuery("");
                      }}
                      className="shrink-0 font-extrabold text-primary hover:underline"
                    >
                      {t("categories.all")}
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {filtered.map((r) => (
                  <div key={r.key} className="flex gap-3.5 rounded-[14px] border border-default bg-card p-4 shadow-card">
                    <span className={cn("grid size-10 shrink-0 place-items-center rounded-[11px]", CAT_TINT[r.cat])}>
                      <BookOpen className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[13.5px] font-extrabold leading-snug text-ink">{r.title}</div>
                        <button
                          type="button"
                          onClick={() => void toggleSave(r)}
                          aria-pressed={savedKeys.has(r.key)}
                          aria-label={`${savedKeys.has(r.key) ? t("unsave") : t("save")}: ${r.title}`}
                          className="shrink-0 rounded-full p-1 text-muted transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Star className={cn("size-4", savedKeys.has(r.key) && "fill-primary text-primary")} aria-hidden />
                        </button>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted">{r.desc}</p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className={cn("inline-block rounded-pill px-2 py-0.5 text-[10px] font-extrabold", CAT_TINT[r.cat])}>
                          {t(`categories.${r.cat}`)}
                        </span>
                        <Link
                          href={`/parent/resources/${r.key}`}
                          className="shrink-0 text-[12px] font-extrabold text-primary hover:underline"
                        >
                          {t("readGuide")} <ForwardArrow />
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* utility rail (doc 09: 340px ≥1280, stacks below) */}
        <div className="min-w-0 space-y-4">
          <label className="flex items-center gap-2 rounded-[13px] border border-default bg-card px-3.5 py-3 text-[13px] text-muted-faint focus-within:border-primary">
            <Search className="size-[15px] shrink-0" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("search")}
              aria-label={t("search")}
              className="w-full border-none bg-transparent text-[13px] text-ink outline-none placeholder:text-muted-faint"
            />
          </label>
          {savedList.length > 0 ? (
            <section aria-label={t("savedTitle")} className="rounded-[18px] border border-default bg-card p-5 shadow-card">
              <HomeSectionHeader title={t("savedTitle")} className="mb-2" />
              <ul className="flex flex-col gap-1.5">
                {savedList.map((r) => (
                  <li key={r.resourceKey} className="flex items-center justify-between gap-2 text-[13px] font-bold text-ink">
                    <span className="min-w-0 truncate">{r.title || r.resourceKey}</span>
                    <button
                      type="button"
                      onClick={() => void toggleSave({ key: r.resourceKey, title: r.title, desc: "", cat: r.category })}
                      aria-label={`${t("unsave")}: ${r.title || r.resourceKey}`}
                      className="shrink-0 rounded-full p-1 text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Star className="size-4 fill-primary" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <div className="rounded-[18px] bg-gradient-to-br from-primary to-primary-dark p-5 text-white">
            <div className="flex items-center gap-2 font-heading text-[15px] font-bold">
              <ChevronRight className="size-4 rtl:-scale-x-100" aria-hidden /> {t("helpTitle")}
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/85">{t("helpBody")}</p>
            <Link
              href="/parent/messages"
              className="mt-3.5 block rounded-[11px] bg-white py-2.5 text-center text-[13px] font-extrabold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
            >
              {t("messageTeam")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import {
  ADMIN_INPUT,
  ADMIN_PANEL,
  ADMIN_PANEL_TITLE,
  ADMIN_PRIMARY_BUTTON,
  ADMIN_SECONDARY_BUTTON,
  ADMIN_TEXT_LINK,
} from "@/components/admin/ui/admin-console-classes";
import type { DirectoryQuery, DirectoryResult } from "./read-directory";

// Short additions to the existing translated administration vocabulary.
const labels: Record<string, [string, string, string, string]> = {
  en: ["Sort this page", "Column widths", "Selected", "Show selected only"],
  ar: ["فرز هذه الصفحة", "عرض الأعمدة", "المحدد", "عرض المحدد فقط"],
  de: ["Diese Seite sortieren", "Spaltenbreiten", "Ausgewählt", "Nur Auswahl anzeigen"],
  es: ["Ordenar esta página", "Ancho de las columnas", "Selección", "Mostrar solo la selección"],
  fr: ["Trier cette page", "Largeur des colonnes", "Sélection", "Afficher la sélection uniquement"],
  hi: ["इस पेज को क्रम में लगाएँ", "कॉलम की चौड़ाई", "चयनित", "केवल चयनित दिखाएँ"],
  ja: ["このページを並べ替え", "列の幅", "選択済み", "選択した項目のみ表示"],
  ko: ["현재 페이지 정렬", "열 너비", "선택 항목", "선택한 항목만 표시"],
  pt: ["Ordenar esta página", "Largura das colunas", "Seleção", "Mostrar apenas a seleção"],
  zh: ["对本页排序", "列宽", "已选择", "仅显示选中项"],
};
const first: DirectoryQuery = { search: "", page: 1, cursor: null };

export function Directory({
  initial,
  locale,
  district,
  searchAction,
}: {
  initial: DirectoryResult;
  locale: string;
  district: boolean;
  searchAction: (input: DirectoryQuery) => Promise<DirectoryResult>;
}) {
  const t = useTranslations("admin");
  const heading = useId();
  const [pageSort, widthLabel, selection, onlyLabel] = labels[locale.split("-")[0]] ?? labels.en;
  const nf = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
  const [result, setResult] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(first);
  const [input, setInput] = useState("");
  const [sort, setSort] = useState<{
    by: "name" | "email" | "lastLoginAt" | "active";
    desc: boolean;
  } | null>(null);
  const [widths, setWidths] = useState({ name: 190, email: 230, lastLoginAt: 175, active: 130 });
  const [selected, setSelected] = useState<string[]>([]);
  const [only, setOnly] = useState(false);

  function load(next: DirectoryQuery) {
    if (pending) return;
    setInput(next.search);

    setOnly(false);
    setSelected([]);
    setSort(null);
    startTransition(async () => {
      try {
        const updated = await searchAction(next);
        setQuery(next);
        setResult(updated);
      } catch {
        setQuery(next);
        setResult({ state: "unavailable" });
      }
    });
  }
  const title = district ? t("district.pages.staffTitle") : t("school.pages.teachers");
  const columns = [
    { key: "name", label: t("district.pages.name") },
    { key: "email", label: t("district.pages.email") },
    { key: "lastLoginAt", label: t("district.pages.lastLogin") },
    { key: "active", label: t("cols.status") },
  ] as const;
  const data = "rows" in result ? result : null;
  const rows = data?.rows.filter((row) => !only || selected.includes(row.id)) ?? [];
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
  if (sort)
    rows.sort((a, b) => {
      const x = a[sort.by],
        y = b[sort.by];
      if (x === null || y === null) return Number(x === null) - Number(y === null);
      const delta =
        sort.by === "lastLoginAt"
          ? Date.parse(String(x)) - Date.parse(String(y))
          : collator.compare(String(x), String(y));
      return sort.desc ? -delta : delta;
    });
  const page =
    data && data.total > 0
      ? t("district.pages.pageOf", { page: nf.format(query.page), total: nf.format(data.pageCount) })
      : "";
  const restricted = result.state === "permission_limited" || result.state === "not_configured";
  return (
    <section
      aria-labelledby={heading}
      aria-busy={pending}
      className={ADMIN_PANEL + " min-w-0 space-y-4"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={heading} className={ADMIN_PANEL_TITLE}>
          {title}
        </h2>
        {data && (
          <time className="text-sm text-ink-2" dateTime={data.readAt}>
            {t("dataGrid.updated", { date: date.format(new Date(data.readAt)) + " UTC" })}
          </time>
        )}
      </div>
      {!restricted && (
        <form
          role="search"
          aria-label={title}
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            load({ ...first, search: input.trim() });
          }}
        >
          <label className="grid min-w-0 gap-1 text-sm font-bold">
            {t("district.pages.schoolAdminsFieldUserSearch")}
            <input
              className={ADMIN_INPUT + " min-w-0"}
              type="search"
              value={input}
              maxLength={120}
              autoComplete="off"
              readOnly={pending}
              onChange={(e) => setInput(e.target.value)}
            />
          </label>
          <button className={ADMIN_PRIMARY_BUTTON} type="submit" disabled={pending}>
            {t("schoolLearners.searchSubmit")}
          </button>
          <button
            type="button"
            className={ADMIN_SECONDARY_BUTTON}
            disabled={pending}
            onClick={() => load(first)}
          >
            {t("district.pages.schoolAdminsPickerClear")}
          </button>
        </form>
      )}
      <p role="status" aria-atomic="true" className="text-sm text-ink-2">
        {pending
          ? t("dataGrid.loading")
          : data
            ? [
                data.total
                  ? t("dataGrid.total", { count: nf.format(data.total) })
                  : t("district.pages.staffEmptyTitle"),
                page,
                data.total ? selection + " · " + nf.format(selected.length) : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : result.state === "permission_limited"
              ? t("deniedTitle")
              : result.state === "not_configured"
                ? t("statePanels.notConfiguredTitle")
                : t("statePanels.unavailableTitle")}
      </p>
      {result.state === "unavailable" && (
        <button
          className={ADMIN_SECONDARY_BUTTON}
          type="button"
          disabled={pending}
          onClick={() => load(query)}
        >
          {t("dataGrid.retry")}
        </button>
      )}
      {data && data.total > 0 && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
            <details>
              <summary className="cursor-pointer py-2 font-bold">{widthLabel}</summary>
              {columns.map(({ key, label }) => (
                <label key={key} className="flex flex-wrap items-center justify-between gap-3 py-1">
                  {label}
                  <input
                    type="range"
                    min={120}
                    max={420}
                    step={5}
                    value={widths[key]}
                    onChange={(event) => setWidths({ ...widths, [key]: event.target.valueAsNumber })}
                  />
                </label>
              ))}
            </details>
            <label className="flex items-center gap-2 py-2">
              <input
                className="size-5"
                type="checkbox"
                checked={only}
                disabled={!selected.length || pending}
                onChange={(event) => setOnly(event.target.checked)}
              />
              {onlyLabel}
            </label>
          </div>
          <div
            role="region"
            tabIndex={0}
            aria-label={t("dataGrid.scrollRegion", { heading: title })}
            className="max-h-[32rem] overflow-auto rounded-md border border-default scroll-pt-16"
          >
            <table
              className="table-fixed text-start text-sm"
              style={{ width: 52 + Object.values(widths).reduce((a, b) => a + b), minWidth: "100%" }}
            >
              <caption className="sr-only">
                {title} · {pageSort}
              </caption>
              <colgroup>
                <col style={{ width: 52 }} />
                {columns.map((c) => (
                  <col key={c.key} style={{ width: widths[c.key] }} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th scope="col" className="sticky top-0 bg-ws-panel">
                    <span className="sr-only">{selection}</span>
                  </th>
                  {columns.map(({ key, label }) => {
                    const active = sort?.by === key;
                    const Icon = active ? (sort.desc ? ArrowDown : ArrowUp) : ChevronsUpDown;
                    return (
                      <th
                        key={key}
                        scope="col"
                        className="sticky top-0 bg-ws-panel px-3 text-start"
                        aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined}
                      >
                        <button
                          type="button"
                          className="flex min-h-[44px] items-center gap-1 text-start"
                          aria-label={pageSort + " · " + t("dataGrid.sortBy", { column: label })}
                          onClick={() => setSort({ by: key, desc: active && !sort.desc })}
                        >
                          {label}
                          <Icon size={16} aria-hidden />
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const name = row.name?.trim() || row.email || t("district.pages.notRecorded");
                  const checked = selected.includes(row.id);
                  return (
                    <tr
                      key={row.id}
                      className={
                        "border-t border-default [overflow-wrap:anywhere] " +
                        (checked ? "bg-ws-panel" : "")
                      }
                    >
                      <td className="text-center">
                        <label className="inline-grid size-11 place-items-center">
                          <input
                            type="checkbox"
                            className="size-5"
                            checked={checked}
                            disabled={pending}
                            aria-label={selection + " · " + name}
                            onChange={() => {
                              setSelected(
                                checked
                                  ? selected.filter((id) => id !== row.id)
                                  : [...selected, row.id],
                              );
                              if (checked && selected.length === 1) setOnly(false);
                            }}
                          />
                        </label>
                      </td>
                      <th scope="row" className="px-3 py-2 text-start">
                        {district ? (
                          <Link
                            className={ADMIN_TEXT_LINK}
                            prefetch={false}
                            href={"/admin/district/staff/" + encodeURIComponent(row.id)}
                          >
                            {name}
                          </Link>
                        ) : (
                          name
                        )}
                      </th>
                      <td className="px-3 py-2">
                        <bdi>{row.email || t("district.pages.notRecorded")}</bdi>
                      </td>
                      <td className="px-3 py-2">
                        {row.lastLoginAt ? (
                          <time dateTime={row.lastLoginAt}>
                            {date.format(new Date(row.lastLoginAt))} UTC
                          </time>
                        ) : (
                          t("district.pages.staffNeverSignedIn")
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {row.active ? t("school.pages.active") : t("school.pages.deactivated")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <nav
            aria-label={t("school.pages.staffPagerLabel")}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <button
              type="button"
              className={ADMIN_SECONDARY_BUTTON}
              disabled={pending || !data.previous}
              onClick={() => data.previous && load(data.previous)}
            >
              {t("schoolLearners.previous")}
            </button>
            <span className="text-sm">{pageSort}</span>
            <button
              type="button"
              className={ADMIN_SECONDARY_BUTTON}
              disabled={pending || !data.next}
              onClick={() => data.next && load(data.next)}
            >
              {t("schoolLearners.next")}
            </button>
          </nav>
        </>
      )}
    </section>
  );
}

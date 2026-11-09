"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ShieldCheck, Download, Trash2, ChevronRight, FileText } from "lucide-react";
import { cn } from "@/lib/cn";

export function PrivacyView() {
  const t = useTranslations("parent.privacy");

  const cards = [
    { key: "consent", icon: ShieldCheck, tint: "bg-action/10 text-action", href: "/parent/privacy/consent" },
    { key: "export", icon: Download, tint: "bg-sky-50 text-sky-700", href: "/parent/privacy/export" },
    { key: "delete", icon: Trash2, tint: "bg-red-50 text-[var(--journey-status-failure-fg)]", href: "/parent/privacy/delete" },
  ] as const;

  const policies = t.raw("policies") as { name: string; desc: string; version: string }[];
  const subs = t.raw("subprocessors") as { name: string; desc: string }[];

  return (
    <div>
      <header className="mb-6 border-b border-default pb-5">
      <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-base text-muted">{t("subtitle")}</p>
      </header>

      <div className="mt-5 grid gap-3.5 md:grid-cols-3">
        {cards.map(({ key, icon: Icon, tint, href }) => (
          <Link
            key={key}
            href={href}
            className="block rounded-lg border border-default bg-card p-[18px] text-left shadow-none transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            <div className="mb-2.5 flex items-center gap-2.5">
              <span className={cn("grid size-9 place-items-center rounded-md", tint)}>
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <div className="text-sm font-extrabold text-ink">{t(`cards.${key}Title`)}</div>
              <ChevronRight className="ml-auto size-4 text-muted" aria-hidden />
            </div>
            <p className="text-xs leading-relaxed text-muted">{t(`cards.${key}Body`)}</p>
          </Link>
        ))}
      </div>

      {/* Policies */}
      <div className="mt-4 rounded-lg border border-default bg-card p-5 shadow-none">
        <div className="mb-3 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
          <FileText className="size-[18px] text-action" aria-hidden /> {t("policiesTitle")}
        </div>
        <div className="flex flex-col">
          {policies.map((p, i) => (
            <div
              key={p.name}
              className={cn(
                "flex items-center justify-between gap-3 py-3",
                i < policies.length - 1 && "border-b border-subtle",
              )}
            >
              <div>
                <div className="text-sm font-bold text-ink">{p.name}</div>
                <div className="text-xs text-muted">{p.desc}</div>
              </div>
              <span className="shrink-0 rounded-sm bg-surface px-2.5 py-1 text-xs font-extrabold text-muted-strong">
                {p.version}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Subprocessors */}
      <div className="mt-4 rounded-lg border border-default bg-card p-5 shadow-none">
        <div className="font-heading text-base font-bold text-ink">{t("subprocessorsTitle")}</div>
        <p className="mt-1 text-xs text-muted">{t("subprocessorsBody")}</p>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {subs.map((s) => (
            <div key={s.name} className="rounded-card border border-subtle px-3.5 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-ink">{s.name}</span>
                <span className="rounded-sm bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-700">
                  {t("active")}
                </span>
              </div>
              <div className="mt-0.5 text-xs text-muted">{s.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

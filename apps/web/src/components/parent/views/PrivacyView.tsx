"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ShieldCheck, Download, Trash2, ChevronRight, FileText } from "lucide-react";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";

export function PrivacyView() {
  const t = useTranslations("parent.privacy");

  const cards = [
    { key: "consent", icon: ShieldCheck, tint: "bg-primary/10 text-primary" },
    { key: "export", icon: Download, tint: "bg-sky-50 text-sky-600" },
    { key: "delete", icon: Trash2, tint: "bg-red-50 text-error" },
  ] as const;
  const [openCard, setOpenCard] = React.useState<(typeof cards)[number]["key"] | null>(null);

  const policies = t.raw("policies") as { name: string; desc: string; version: string }[];
  const subs = t.raw("subprocessors") as { name: string; desc: string }[];

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-5 grid gap-3.5 md:grid-cols-3">
        {cards.map(({ key, icon: Icon, tint }) => (
          <button
            key={key}
            type="button"
            onClick={() => setOpenCard(key)}
            className="rounded-[16px] border border-default bg-card p-[18px] text-left shadow-card transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="mb-2.5 flex items-center gap-2.5">
              <span className={cn("grid size-9 place-items-center rounded-[10px]", tint)}>
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <div className="text-sm font-extrabold text-ink">{t(`cards.${key}Title`)}</div>
              <ChevronRight className="ml-auto size-4 text-muted-faint" aria-hidden />
            </div>
            <p className="text-[12.5px] leading-relaxed text-muted">{t(`cards.${key}Body`)}</p>
          </button>
        ))}
      </div>

      {/* Policies */}
      <div className="mt-4 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
          <FileText className="size-[18px] text-primary" aria-hidden /> {t("policiesTitle")}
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
                <div className="text-[13.5px] font-bold text-ink">{p.name}</div>
                <div className="text-xs text-muted-faint">{p.desc}</div>
              </div>
              <span className="shrink-0 rounded-pill bg-surface px-2.5 py-1 text-[11px] font-extrabold text-muted-strong">
                {p.version}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Subprocessors */}
      <div className="mt-4 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="font-heading text-base font-bold text-ink">{t("subprocessorsTitle")}</div>
        <p className="mt-1 text-[12.5px] text-muted">{t("subprocessorsBody")}</p>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {subs.map((s) => (
            <div key={s.name} className="rounded-xl border border-subtle px-3.5 py-3">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-extrabold text-ink">{s.name}</span>
                <span className="rounded-pill bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-600">
                  {t("active")}
                </span>
              </div>
              <div className="mt-0.5 text-xs text-muted">{s.desc}</div>
            </div>
          ))}
        </div>
      </div>

      <Modal open={openCard !== null} onClose={() => setOpenCard(null)} title={openCard ? t(`cards.${openCard}Title`) : undefined}>
        {openCard && <p className="text-[13.5px] leading-relaxed text-muted">{t(`cards.${openCard}Body`)}</p>}
      </Modal>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Target, NotebookPen, MessageSquare, ChevronRight, type LucideIcon } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { ProvisioningBadge } from "./ProvisioningBadge";

const THERAPIST_ID = "david-reyes";
const KPI_COLOR = ["text-pink-700", "text-primary", "text-teal-600", "text-amber-600"];

export function TherapistHome({ name }: { name: string }) {
  const t = useTranslations("therapist.home");
  const tc = useTranslations("common");
  const kpis = useResult(() => api.getTherapistKpis(THERAPIST_ID), []);
  const today = useResult(() => api.listTodaySessions(THERAPIST_ID), []);

  const quick: { key: string; href: string; icon: LucideIcon; tint: string }[] = [
    { key: "updateGoals", href: "/therapist/goals", icon: Target, tint: "bg-pink-50 text-pink-700" },
    { key: "logNote", href: "/therapist/sessions", icon: NotebookPen, tint: "bg-primary/10 text-primary" },
    { key: "messageFamily", href: "/therapist/messages", icon: MessageSquare, tint: "bg-teal-50 text-teal-600" },
  ];

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("greeting", { name })}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-5 grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {kpis.status === "success" && kpis.data!.map((k, i) => (
          <div key={k.label} className="rounded-[16px] border border-default bg-card p-[18px]">
            <div className="text-xs font-extrabold text-muted">{t(`kpis.${k.label}`)}</div>
            <div className={cn("mt-1 font-heading text-[28px] font-bold", KPI_COLOR[i % 4])}>{k.value}</div>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-3 flex items-center justify-between">
            <div className="font-heading text-base font-bold text-ink">{t("todayTitle")}</div>
            <Link href="/therapist/sessions" className="text-[13px] font-extrabold text-pink-700 hover:underline">{t("allSessions")} →</Link>
          </div>
          {today.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
          {today.status === "error" && (
            <ErrorState title={t("errorTitle")} onRetry={today.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />
          )}
          {today.status === "success" && (today.data?.length ?? 0) === 0 && <p className="py-6 text-center text-[14px] text-muted">{t("emptyToday")}</p>}
          {today.status === "success" && (today.data?.length ?? 0) > 0 && (
            <div className="flex flex-col gap-2.5">
              {today.data!.map((s) => (
                <div key={s.id} className="flex items-center gap-3.5 rounded-[13px] border border-subtle px-3.5 py-3">
                  <span className="w-12 shrink-0 text-center font-heading text-[15px] font-bold text-ink">{s.time}</span>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-extrabold text-white" style={{ background: s.avatarColor }}>{s.initials}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-extrabold text-ink">{s.name}</div>
                    <div className="truncate text-xs text-muted">{s.focus}</div>
                  </div>
                  <ProvisioningBadge value={s.provisioning} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("quickActions")}</div>
          <div className="flex flex-col gap-2.5">
            {quick.map(({ key, href, icon: Icon, tint }) => (
              <Link key={key} href={href} className="flex items-center gap-3 rounded-xl border border-default bg-surface px-3.5 py-3 text-[13.5px] font-extrabold text-ink hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <span className={cn("grid size-[30px] shrink-0 place-items-center rounded-[9px]", tint)}><Icon className="size-4" aria-hidden /></span>
                <span className="flex-1">{t(key)}</span>
                <ChevronRight className="size-4 text-muted-faint" aria-hidden />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

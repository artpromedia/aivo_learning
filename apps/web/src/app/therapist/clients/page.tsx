"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { ProvisioningBadge } from "@/components/therapist/ProvisioningBadge";

const THERAPIST_ID = "david-reyes";

export default function TherapistClientsPage() {
  const t = useTranslations("therapist.clients");
  const tc = useTranslations("common");
  const clients = useResult(() => api.listCaseload(THERAPIST_ID), []);
  const rows = clients.data ?? [];
  const district = rows.filter((r) => r.provisioning === "district").length;
  const priv = rows.filter((r) => r.provisioning === "parent").length;

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">
        {clients.status === "success" ? t("subtitle", { count: rows.length, district, private: priv }) : t("subtitleLoading")}
      </p>

      <div className="mt-4">
        {clients.status === "loading" && <Loading label={tc("states.loading")} />}
        {clients.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={clients.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {clients.status === "success" && rows.length === 0 && <EmptyState title={t("empty")} variant="compact" />}
        {clients.status === "success" && rows.length > 0 && (
          <div className="overflow-hidden rounded-[18px] border border-default bg-card">
            <div className="grid grid-cols-[2fr_1.1fr_1fr_1.1fr_0.8fr] gap-2.5 border-b border-subtle px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              <span>{t("colClient")}</span><span>{t("colProvisioned")}</span><span>{t("colGoals")}</span><span>{t("colNext")}</span><span />
            </div>
            {rows.map((r) => (
              <div key={r.id} className="grid grid-cols-[2fr_1.1fr_1fr_1.1fr_0.8fr] items-center gap-2.5 border-b border-subtle px-5 py-3.5 last:border-0">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-extrabold text-white" style={{ background: r.avatarColor }}>{r.initials}</span>
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-extrabold text-ink">{r.name}</div>
                    <div className="text-xs text-muted">{r.focus}</div>
                  </div>
                </div>
                <span><ProvisioningBadge value={r.provisioning} /></span>
                <span className="text-[13px] font-extrabold text-pink-700">{t("goals", { count: r.goalsCount ?? 0 })}</span>
                <span className="text-[12.5px] text-muted">{r.nextSession}</span>
                <Link href={`/learners/${r.id}/iep`} className="justify-self-start rounded-[9px] border border-subtle bg-card px-3.5 py-1.5 text-[12.5px] font-extrabold text-pink-700 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("open")}</Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

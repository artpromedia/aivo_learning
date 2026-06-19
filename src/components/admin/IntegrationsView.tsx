"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AdminService, AdminFlag } from "@/lib/api/fixtures";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

const SERVICE_DOT: Record<AdminService["tone"], string> = { ok: "#10B981", warn: "#D97706", down: "#EF4444" };
const SERVICE_TONE: Record<AdminService["tone"], string> = { ok: "bg-emerald-50 text-emerald-600", warn: "bg-amber-50 text-amber-700", down: "bg-red-50 text-error" };

function Flag({ flag }: { flag: AdminFlag }) {
  const [on, setOn] = React.useState(flag.on);
  return (
    <div className="flex items-center gap-3.5 border-b border-subtle py-3.5 last:border-0">
      <div className="flex-1">
        <div className="text-[14px] font-extrabold text-ink">{flag.name}</div>
        <div className="text-[12.5px] text-muted-faint">{flag.desc}</div>
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label={flag.name} onClick={() => setOn((v) => !v)} className={cn("flex h-6 w-[42px] shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", on ? "justify-end bg-primary" : "justify-start bg-[#D6CFC2]")}>
        <span className="size-5 rounded-full bg-white shadow-sm" />
      </button>
    </div>
  );
}

export function IntegrationsView() {
  const t = useTranslations("admin.integrations");
  const ts = useTranslations("admin.status");
  const tc = useTranslations("common");
  const flags = useResult(() => api.listFeatureFlags(), []);
  const services = useResult(() => api.listServices(), []);

  const health = [
    { label: t("uptime"), value: "99.98%", dot: "#10B981", color: "text-emerald-600" },
    { label: t("latency"), value: "312ms", dot: "#D97706", color: "text-amber-600" },
    { label: t("queue"), value: "8", dot: "#10B981", color: "text-ink" },
  ];

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("sub")}</p>

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        {health.map((h) => (
          <div key={h.label} className="rounded-[18px] border border-default bg-card p-5">
            <div className="flex items-center gap-2 text-[13px] font-bold text-muted-strong"><span className="size-2.5 rounded-full" style={{ background: h.dot }} />{h.label}</div>
            <div className={cn("mt-1.5 font-heading text-[28px] font-bold", h.color)}>{h.value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-[18px] border border-default bg-card p-6 shadow-card">
          <div className="mb-2 font-heading text-base font-bold text-ink">{t("flagsTitle")}</div>
          {flags.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
          {flags.status === "error" && <ErrorState title={t("errorTitle")} onRetry={flags.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />}
          {flags.status === "success" && <div className="flex flex-col">{flags.data!.map((f: AdminFlag) => <Flag key={f.id} flag={f} />)}</div>}
        </div>

        <div className="rounded-[18px] border border-default bg-card p-6 shadow-card">
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("servicesTitle")}</div>
          {services.status === "success" && (
            <div className="flex flex-col gap-3">
              {services.data!.map((s: AdminService) => (
                <div key={s.name} className="flex items-center gap-3">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: SERVICE_DOT[s.tone] }} />
                  <span className="flex-1 text-[13.5px] font-bold text-ink">{s.name}</span>
                  <span className="hidden text-[12px] text-muted-faint sm:inline">{s.detail}</span>
                  <span className={cn("rounded-pill px-2.5 py-1 text-[11px] font-extrabold", SERVICE_TONE[s.tone])}>{ts(s.tone === "ok" ? "operational" : s.tone === "warn" ? "degraded" : "down")}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

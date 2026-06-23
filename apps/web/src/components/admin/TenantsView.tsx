"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import type { AdminTenant } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const STATUS_TONE: Record<string, string> = { live: "bg-emerald-50 text-emerald-600", pilot: "bg-amber-50 text-amber-700", trial: "bg-sky-50 text-sky-600" };

export function TenantsView() {
  const t = useTranslations("admin.tenants");
  const ts = useTranslations("admin.status");
  const tcol = useTranslations("admin.cols");
  const tv = useTranslations("admin");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const tenants = useResult(() => api.listTenants(), []);
  const [active, setActive] = React.useState<AdminTenant | null>(null);
  const [openingTenantId, setOpeningTenantId] = React.useState<string | null>(null);

  const openTenant = async (row: AdminTenant) => {
    setOpeningTenantId(row.id);
    const result = await api.viewTenant(row.id);
    setOpeningTenantId(null);
    if (result.status !== "success") {
      toast(tc("states.errorTitle"), { tone: "error" });
      return;
    }
    setActive(row);
  };

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="text-sm text-muted-faint">{t("sub")}</p>

      <div className="mb-3.5 mt-4 flex max-w-[360px] items-center gap-2 rounded-xl border border-default bg-card px-3.5 py-2.5 text-[13px] text-muted-faint">
        <Search className="size-4" aria-hidden /> {t("search")}
      </div>

      {tenants.status === "loading" && <Loading label={tc("states.loading")} />}
      {tenants.status === "error" && <ErrorState title={t("errorTitle")} onRetry={tenants.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />}
      {tenants.status === "success" && tenants.data!.length === 0 && <EmptyState title={tv("empty")} variant="compact" />}
      {tenants.status === "success" && tenants.data!.length > 0 && (
        <div className="overflow-hidden rounded-[18px] border border-default bg-card">
          <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_0.6fr] gap-2.5 border-b border-subtle px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            <span>{tcol("tenant")}</span><span>{tcol("type")}</span><span>{tcol("learners")}</span><span>{tcol("mrr")}</span><span>{tcol("status")}</span><span />
          </div>
          {tenants.data!.map((row: AdminTenant) => (
            <div key={row.id} className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_0.6fr] items-center gap-2.5 border-b border-subtle px-5 py-3.5 last:border-0">
              <div><div className="text-[13.5px] font-extrabold text-ink">{row.name}</div><div className="text-xs text-muted-faint">{row.id}</div></div>
              <span><span className="rounded-lg bg-primary/10 px-2.5 py-1 text-[11.5px] font-bold text-muted-strong">{row.type}</span></span>
              <span className="text-[13.5px] font-bold text-ink">{row.learners}</span>
              <span className="text-[13.5px] font-bold text-ink">{row.mrr}</span>
              <span><span className={cn("rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold", STATUS_TONE[row.status])}>{ts(row.status)}</span></span>
              <button type="button" onClick={() => openTenant(row)} disabled={openingTenantId === row.id} className="justify-self-end rounded-[9px] border border-default bg-card px-3.5 py-1.5 text-[12.5px] font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60">{tv("view")}</button>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={!!active}
        onClose={() => setActive(null)}
        title={active ? tv("modals.viewTitle", { name: active.name }) : ""}
        description={active?.id}
      >
        {active && (
          <dl className="flex flex-col text-left text-[13.5px]">
            <DetailRow k={tcol("type")} v={active.type} />
            <DetailRow k={tcol("learners")} v={active.learners} />
            <DetailRow k={tcol("mrr")} v={active.mrr} />
            <DetailRow
              k={tcol("status")}
              v={<span className={cn("rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold", STATUS_TONE[active.status])}>{ts(active.status)}</span>}
            />
          </dl>
        )}
      </Modal>
    </div>
  );
}
function DetailRow({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-subtle py-2.5 last:border-0">
      <span className="text-muted">{k}</span>
      <span className="font-bold text-ink">{v}</span>
    </div>
  );
}

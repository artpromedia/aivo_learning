"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ChevronLeft, Check, Database, GraduationCap, Network, ShieldCheck, ClipboardCheck, BarChart3, Download, Server,
  type LucideIcon,
} from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { IntegrationsData, RosterConnection, WritebackConnector, SubgroupOutcome, DataExport, EnterpriseKpi, ID } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

const TABS = ["integrations", "analytics"] as const;
type Tab = (typeof TABS)[number];

const WB_ICON: Record<string, LucideIcon> = { sis: Database, lms: GraduationCap, campus: Network };
const EXPORT_ICON: Record<string, { Icon: LucideIcon; color: string }> = {
  idea: { Icon: ShieldCheck, color: "#7C3AED" }, title1: { Icon: ClipboardCheck, color: "#0D9488" },
  cohort: { Icon: BarChart3, color: "#0EA5E9" }, ferpa: { Icon: Download, color: "#D97706" },
};

export function IntegrationsView() {
  const t = useTranslations("integrations");
  const tc = useTranslations("common");
  const r = useResult(() => api.getIntegrations(), []);
  const [tab, setTab] = React.useState<Tab>("integrations");

  if (r.status === "loading") return <div className="mx-auto max-w-[1280px] p-7"><Loading label={tc("states.loading")} /></div>;
  if (r.status === "error" || !r.data) return <div className="mx-auto max-w-[1280px] p-7"><ErrorState title={t("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} /></div>;
  const d = r.data;

  return (
    <div className="-mx-5 -my-7 min-h-screen bg-[#F7F8FB] sm:-mx-6 sm:-my-8">
      <header className="border-b border-[#ECECF3] bg-white">
        <div className="mx-auto max-w-[1280px] px-7 py-4">
          <Link href="/admin" className="mb-2.5 inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[#94A3B8] hover:text-[#475569]">
            <ChevronLeft className="size-4" aria-hidden /> {t("back")}
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-heading text-2xl font-bold text-[#0F172A]">{t("title")}</h1>
              <p className="mt-0.5 text-[13.5px] text-[#94A3B8]">{t("subtitle", { district: d.district })}</p>
            </div>
            <div role="tablist" className="flex gap-1 overflow-x-auto">
              {TABS.map((id) => (
                <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                  className={cn("shrink-0 whitespace-nowrap rounded-[10px] px-[15px] py-2.5 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    tab === id ? "bg-primary text-white" : "text-[#64748B] hover:bg-[#F1F5F9]")}>
                  {t(`tabs.${id}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-7 pb-16 pt-6">
        {tab === "integrations" ? <IntegrationsTab d={d} /> : <AnalyticsTab d={d} />}
      </main>
    </div>
  );
}

function IntegrationsTab({ d }: { d: IntegrationsData }) {
  const t = useTranslations("integrations");
  return (
    <>
      <SectionLabel>{t("rosteringTitle")}</SectionLabel>
      <div className="mb-6 grid gap-3.5 md:grid-cols-2">
        {d.rostering.map((c) => <RosterCard key={c.id} c={c} />)}
      </div>

      <SectionLabel>{t("writebackTitle")}</SectionLabel>
      <div className="mb-6 grid gap-3.5 md:grid-cols-3">
        {d.writeback.map((w) => <WritebackCard key={w.id} w={w} />)}
      </div>

      <Card>
        <div className="font-heading text-[15px] font-bold text-[#0F172A]">{t("specsTitle")}</div>
        <p className="mb-3 mt-1 text-[12.5px] text-[#94A3B8]">{t("specsSub")}</p>
        <div className="flex flex-wrap gap-2">
          {d.specs.map((sp) => (
            <span key={sp} className="inline-flex items-center gap-1.5 rounded-pill bg-[#E6F7F4] px-3 py-1.5 text-xs font-extrabold text-[#0D7E72]">
              <Check className="size-[13px] text-teal-600" strokeWidth={2.6} aria-hidden />{sp}
            </span>
          ))}
        </div>
      </Card>
    </>
  );
}

function RosterCard({ c }: { c: RosterConnection }) {
  const t = useTranslations("integrations");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [connected, setConnected] = React.useState(c.connected);
  const [busy, setBusy] = React.useState(false);
  const [detailOpen, setDetailOpen] = React.useState(false);
  const onClick = async () => {
    if (connected) {
      setDetailOpen(true);
      return;
    }
    setBusy(true);
    const result = await api.connectIntegration(c.id);
    setBusy(false);
    if (result.status !== "success") {
      toast(tc("states.errorTitle"), { tone: "error" });
      return;
    }
    setConnected(true);
    toast(t("toast.connected", { name: c.name }), { tone: "success" });
  };
  return (
    <Card>
      <div className="flex items-start gap-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-[12px] font-heading text-[15px] font-bold text-white" style={{ background: c.brand }}>{c.mark}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14.5px] font-extrabold text-[#1E293B]">{c.name}</span>
            <StatusTag on={connected} onLabel={t("connected")} offLabel={t("notConnected")} />
          </div>
          <div className="mt-0.5 text-[12.5px] text-[#94A3B8]">{c.detail}</div>
        </div>
        <button type="button" onClick={onClick} disabled={busy}
          className={cn("shrink-0 rounded-[10px] px-3.5 py-2 text-xs font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            connected ? "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]" : "bg-primary text-white")}>
          {connected ? t("manage") : t("connect")}
        </button>
      </div>
      {connected && (
        <div className="mt-3 flex flex-wrap items-center gap-3.5 border-t border-[#F4F5F8] pt-3 text-xs">
          <span className="text-[#64748B]"><b className="text-[#1E293B]">{c.records ?? "—"}</b> {t("recordsLabel")}</span>
          {c.lastSync && <span className="text-[#64748B]">{t("lastSync")} <b className="text-[#1E293B]">{c.lastSync}</b></span>}
          <span className="flex items-center gap-1.5 font-bold text-emerald-600"><span className="size-1.5 rounded-full bg-emerald-500" />{t("healthy")}</span>
        </div>
      )}

      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={c.name}
        description={c.detail}
        icon={<span className="grid size-11 place-items-center rounded-[12px] font-heading text-[15px] font-bold text-white" style={{ background: c.brand }}>{c.mark}</span>}
      >
        <dl className="flex flex-col gap-1.5 text-left text-[13px]">
          <DetailRow k={t("connected")} v={connected ? t("connected") : t("notConnected")} />
          <DetailRow k={t("recordsLabel")} v={c.records ?? "—"} />
          {c.lastSync && <DetailRow k={t("lastSync")} v={c.lastSync} />}
          <DetailRow k="Status" v={t("healthy")} vClass="text-emerald-600" />
        </dl>
      </Modal>
    </Card>
  );
}
function DetailRow({ k, v, vClass }: { k: string; v: string; vClass?: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-[#F4F5F8] py-2 last:border-0">
      <span className="text-[#64748B]">{k}</span>
      <span className={cn("font-bold text-[#1E293B]", vClass)}>{v}</span>
    </div>
  );
}

function WritebackCard({ w }: { w: WritebackConnector }) {
  const t = useTranslations("integrations");
  const Icon = WB_ICON[w.icon] ?? Database;
  return (
    <Card>
      <div className="mb-2 flex items-center gap-2.5">
        <span className="grid size-[38px] place-items-center rounded-[10px]" style={{ background: w.iconBg }}><Icon className="size-[18px] text-[#475569]" /></span>
        <span className="text-sm font-extrabold text-[#1E293B]">{w.name}</span>
      </div>
      <p className="mb-2.5 text-[12.5px] leading-relaxed text-[#94A3B8]">{w.detail}</p>
      <span className={cn("inline-block rounded-pill px-2.5 py-1 text-[10.5px] font-extrabold", w.statusKind === "active" ? "bg-[#ECFDF5] text-emerald-700" : "bg-[#F1F5F9] text-[#64748B]")}>
        {w.statusKind === "active" ? t("statusActive") : t("statusAvailable")}
      </span>
    </Card>
  );
}

function AnalyticsTab({ d }: { d: IntegrationsData }) {
  const t = useTranslations("integrations");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const a = d.analytics;
  const saveScheduled = async (enabled: boolean) => {
    const r = await api.setScheduledExports(enabled);
    if (r.status === "success") {
      toast(tc("states.savedToast"), { tone: "success" });
      return true;
    }
    toast(tc("states.errorTitle"), { tone: "error" });
    return false;
  };
  const exportReport = async (kind: ID, name: string) => {
    const r = await api.exportData(kind);
    if (r.status === "success") toast(t("toast.exporting", { name }), { tone: "success" });
    else toast(tc("states.errorTitle"), { tone: "error" });
  };
  return (
    <>
      <div className="mb-[18px] grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {a.kpis.map((k) => <Kpi key={k.label} k={k} />)}
      </div>

      <Card className="mb-4">
        <div className="font-heading text-[15px] font-bold text-[#0F172A]">{t("subgroupsTitle")}</div>
        <p className="mb-4 mt-1 text-[12.5px] text-[#94A3B8]">{t("subgroupsSub")}</p>
        {a.subgroups.map((g) => <SubgroupBar key={g.id} g={g} />)}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="mb-3 font-heading text-[15px] font-bold text-[#0F172A]">{t("reportsTitle")}</div>
          {a.exports.map((e) => <ExportRow key={e.id} e={e} onExport={() => exportReport(e.id, e.name)} />)}
        </Card>
        <div className="flex flex-col gap-3.5">
          <div className="rounded-[16px] bg-[#0F172A] p-5 text-white">
            <div className="mb-2 flex items-center gap-2 font-heading text-[15px] font-bold">
              <Server className="size-[18px] text-[#A78BFA]" aria-hidden /> {t("warehouseTitle")}
            </div>
            <p className="mb-3.5 text-[12.5px] leading-relaxed text-white/70">{t("warehouseBody")}</p>
            <div className="flex flex-wrap gap-2">
              {["Caliper 1.2", "xAPI", "REST", "GraphQL"].map((x) => (
                <span key={x} className="rounded-[7px] bg-white/10 px-2.5 py-1 font-mono text-[11px] font-extrabold">{x}</span>
              ))}
            </div>
            <div className="mt-3.5 flex flex-wrap gap-2">
              {(["caliper", "xapi"] as const).map((fmt) => (
                <button key={fmt} type="button"
                  onClick={async () => {
                    const res = await api.emitAnalytics(fmt);
                    if (res.status === "success" && res.data) toast(t("toast.emitted", { format: fmt, count: res.data.count }), { tone: "success" });
                    else toast(tc("states.errorTitle"), { tone: "error" });
                  }}
                  className="rounded-[9px] bg-white/12 px-3 py-1.5 text-[12px] font-extrabold text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F172A]">{t(fmt === "caliper" ? "emitCaliper" : "emitXapi")}</button>
              ))}
            </div>
          </div>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[13.5px] font-extrabold text-[#1E293B]">{t("scheduledTitle")}</div>
                <div className="text-xs text-[#94A3B8]">{t("scheduledSub")}</div>
              </div>
              <Toggle initial label={t("scheduledTitle")} onToggle={saveScheduled} />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function SubgroupBar({ g }: { g: SubgroupOutcome }) {
  const t = useTranslations("integrations");
  const color = g.pct >= 12 ? "#10B981" : g.pct >= 8 ? "#0EA5E9" : "#D97706";
  return (
    <div className="mb-3 last:mb-0">
      <div className="mb-1.5 flex justify-between text-[13px]">
        <span className="font-bold text-[#1E293B]">{g.name}</span>
        <span className="text-[#64748B]">{t("subgroupMeta", { growth: g.growth, n: g.n })}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-pill bg-[#F1F5F9]"><div className="h-full rounded-pill" style={{ width: `${(g.pct / 16) * 100}%`, background: color }} /></div>
    </div>
  );
}

function ExportRow({ e, onExport }: { e: DataExport; onExport: () => void | Promise<void> }) {
  const { Icon, color } = EXPORT_ICON[e.icon] ?? EXPORT_ICON.idea;
  const [busy, setBusy] = React.useState(false);
  const runExport = async () => {
    setBusy(true);
    await onExport();
    setBusy(false);
  };
  return (
    <div className="flex items-center gap-3 border-b border-[#F4F5F8] py-2.5 last:border-0">
      <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-[#F3EEFE]"><Icon className="size-4" style={{ color }} /></span>
      <div className="flex-1">
        <div className="text-[13px] font-extrabold text-[#1E293B]">{e.name}</div>
        <div className="text-[11.5px] text-[#94A3B8]">{e.detail}</div>
      </div>
      <button type="button" onClick={runExport} disabled={busy} className="rounded-[9px] border border-[#EEF0F4] bg-[#F8FAFC] px-3.5 py-1.5 text-xs font-extrabold text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-60">{e.cta}</button>
    </div>
  );
}

/* shared */
function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-[16px] border border-[#EEF0F4] bg-white p-[18px] shadow-[0_4px_14px_rgba(15,23,42,0.03)]", className)}>{children}</div>;
}
function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">{children}</div>;
}
function StatusTag({ on, onLabel, offLabel }: { on: boolean; onLabel: string; offLabel: string }) {
  return <span className={cn("rounded-pill px-2.5 py-0.5 text-[10.5px] font-extrabold", on ? "bg-[#ECFDF5] text-emerald-700" : "bg-[#F1F5F9] text-[#64748B]")}>{on ? onLabel : offLabel}</span>;
}
function Kpi({ k }: { k: EnterpriseKpi }) {
  return (
    <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-4">
      <div className="text-xs font-extrabold text-[#94A3B8]">{k.label}</div>
      <div className="mt-0.5 font-heading text-2xl font-bold" style={{ color: k.color }}>{k.value}</div>
      <div className={cn("text-[11px] font-bold", k.noteUp ? "text-emerald-600" : "text-[#94A3B8]")}>{k.note}</div>
    </div>
  );
}
function Toggle({ initial, label, onToggle }: { initial?: boolean; label: string; onToggle?: (next: boolean) => void | boolean | Promise<void | boolean> }) {
  const [on, setOn] = React.useState(!!initial);
  const [busy, setBusy] = React.useState(false);
  const toggle = async () => {
    const previous = on;
    const next = !on;
    setOn(next);
    setBusy(true);
    const accepted = await onToggle?.(next);
    setBusy(false);
    if (accepted === false) setOn(previous);
  };
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={toggle} disabled={busy}
      className={cn("relative h-6 w-[42px] shrink-0 rounded-pill transition-colors disabled:opacity-60", on ? "bg-primary" : "bg-[#CBD5E1]")}>
      <span className={cn("absolute top-0.5 size-5 rounded-full bg-white transition-all", on ? "right-0.5" : "left-0.5")} />
    </button>
  );
}

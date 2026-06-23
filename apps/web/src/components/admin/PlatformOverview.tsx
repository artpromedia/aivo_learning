"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Activity, ChevronDown, Check } from "lucide-react";
import type { AdminTenant, AdminService, AdminPilot } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { KpiSparkCard } from "./KpiSparkCard";
import { AdminAccountMenu } from "./AdminAccountMenu";

const STATUS_TONE: Record<string, string> = {
  live: "text-emerald-600", pilot: "text-amber-600", trial: "text-sky-600",
};
const SERVICE_DOT: Record<AdminService["tone"], string> = { ok: "#10B981", warn: "#D97706", down: "#EF4444" };

function areaPaths(data: number[]) {
  if (data.length < 2) return { line: "", area: "" };
  const max = Math.max(...data) * 1.1;
  const x0 = 60, x1 = 700, y0 = 40, y1 = 240;
  const stepX = (x1 - x0) / (data.length - 1);
  const pts = data.map((v, i) => [x0 + i * stepX, y1 - (v / max) * (y1 - y0)] as const);
  const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const area = `${line} L${x1} ${y1} L${x0} ${y1} Z`;
  return { line, area };
}

export function PlatformOverview() {
  const t = useTranslations("admin.overview");
  const tr = useTranslations("admin.range");
  const ts = useTranslations("admin.status");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const { toast } = useToast();

  const kpis = useResult(() => api.getAdminKpis(), []);
  const activity = useResult(() => api.getAdminActivity(), []);
  const tenants = useResult(() => api.listTenants(), []);
  const services = useResult(() => api.listServices(), []);
  const pilots = useResult(() => api.listPilots(), []);

  const [range, setRange] = React.useState<"d7" | "d30" | "d90">("d7");
  const [rangeOpen, setRangeOpen] = React.useState(false);
  const [modal, setModal] = React.useState<null | "pilot" | "district">(null);

  const { line, area } = areaPaths(activity.data ?? []);
  const subjects = [
    { key: "math", h: "78%", color: "#7C3AED" },
    { key: "reading", h: "92%", color: "#10B981" },
    { key: "science", h: "60%", color: "#F59E0B" },
    { key: "sel", h: "44%", color: "#0EA5E9" },
  ];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
          <div className="text-sm text-muted-faint">{t("sub")}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={() => setModal("pilot")} className="rounded-[11px] bg-primary px-5 py-3 text-[13.5px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("provisionPilot")}</button>
          <button type="button" onClick={() => setModal("district")} className="rounded-[11px] border border-default bg-card px-5 py-3 text-[13.5px] font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("onboardDistrict")}</button>
          <AdminAccountMenu />
        </div>
      </div>

      {/* KPI sparkcards */}
      <div className="mb-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.status === "loading" && [0, 1, 2, 3].map((i) => <div key={i} className="h-[150px] rounded-[20px] border border-default bg-card" />)}
        {kpis.status === "error" && <div className="sm:col-span-2 xl:col-span-4"><ErrorState onRetry={kpis.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} /></div>}
        {kpis.status === "success" && kpis.data!.map((k) => <KpiSparkCard key={k.label} kpi={k} label={t(`kpi.${k.label}`)} />)}
      </div>

      {/* charts row */}
      <div className="mb-5 grid gap-5 lg:grid-cols-[1.55fr_1fr]">
        <div className="rounded-[20px] border border-default bg-card p-6 shadow-card">
          <div className="mb-4 flex items-start justify-between">
            <div>
              <div className="font-heading text-xl font-bold text-[#4317A6]">{t("activeLearners")}</div>
              <div className="text-[13.5px] text-muted-faint">{t("activeLearnersSub")}</div>
            </div>
            <div className="relative">
              <button type="button" onClick={() => setRangeOpen((v) => !v)} className="flex items-center gap-1.5 rounded-[10px] border border-default bg-card px-3 py-2 text-[13px] font-bold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                {tr(range)} <ChevronDown className="size-3.5 text-muted-faint" aria-hidden />
              </button>
              {rangeOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setRangeOpen(false)} />
                  <div className="absolute right-0 top-11 z-50 w-44 rounded-xl border border-default bg-card p-1.5 shadow-lg">
                    {(["d7", "d30", "d90"] as const).map((r) => (
                      <button key={r} type="button" onClick={() => { setRange(r); setRangeOpen(false); }} className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13px] font-bold text-muted-strong hover:bg-surface">
                        {tr(r)} {range === r && <Check className="size-3.5 text-primary" aria-hidden />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
          {activity.status === "success" ? (
            <svg viewBox="0 0 720 280" className="block h-auto w-full" aria-hidden>
              <defs><linearGradient id="adminArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7C3AED" stopOpacity="0.28" /><stop offset="100%" stopColor="#7C3AED" stopOpacity="0" /></linearGradient></defs>
              {[40, 100, 160, 220].map((y) => <line key={y} x1="60" y1={y} x2="700" y2={y} stroke="#F0EEF8" />)}
              <path d={area} fill="url(#adminArea)" />
              <path d={line} fill="none" stroke="#7C3AED" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <div className="grid h-[240px] place-items-center"><Loading label={tc("states.loading")} card={false} /></div>
          )}
        </div>

        <div className="rounded-[20px] border border-default bg-card p-6 shadow-card">
          <div className="font-heading text-xl font-bold text-[#4317A6]">{t("subjectDist")}</div>
          <div className="mb-5 text-[13.5px] text-muted-faint">{t("subjectDistSub")}</div>
          <div className="flex h-[210px] items-end gap-4 pt-2.5">
            {subjects.map((b) => (
              <div key={b.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <div className="w-full rounded-t-lg" style={{ background: b.color, height: b.h }} />
                <span className="text-[12.5px] font-bold text-muted-strong">{t(`subjects.${b.key}`)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* mini-charts row */}
      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <MiniCard title={t("tenantMix")} sub={t("tenantMixSub")}>
          <div className="relative mb-3 mt-1 flex justify-center">
            <svg viewBox="0 0 180 180" className="size-40 -rotate-90" aria-hidden>
              <circle cx="90" cy="90" r="68" fill="none" stroke="#7C3AED" strokeWidth="24" strokeDasharray="118 309" />
              <circle cx="90" cy="90" r="68" fill="none" stroke="#F59E0B" strokeWidth="24" strokeDasharray="214 213" strokeDashoffset="-118" />
              <circle cx="90" cy="90" r="68" fill="none" stroke="#10B981" strokeWidth="24" strokeDasharray="22 405" strokeDashoffset="-332" />
              <circle cx="90" cy="90" r="68" fill="none" stroke="#64748B" strokeWidth="24" strokeDasharray="73 354" strokeDashoffset="-354" />
            </svg>
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
              <div className="font-heading text-[26px] font-bold text-ink">14</div>
              <div className="text-[11px] text-muted-faint">{t("tenantsUnit")}</div>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 text-[11.5px] font-bold">
            {[["districts", "#7C3AED"], ["families", "#F59E0B"], ["schools", "#10B981"], ["unknown", "#64748B"]].map(([k, c]) => (
              <span key={k} className="flex items-center gap-1.5" style={{ color: c }}><span className="size-2.5 rounded-sm" style={{ background: c }} />{t(`legend.${k}`)}</span>
            ))}
          </div>
        </MiniCard>

        <MiniCard title={t("completion")} sub={t("completionSub")}>
          <div className="relative flex justify-center py-1.5">
            <svg viewBox="0 0 200 130" className="h-auto w-[200px]" aria-hidden>
              <path d="M20 120 A80 80 0 1 1 180 120" fill="none" stroke="#EDEAF7" strokeWidth="20" strokeLinecap="round" />
              <path d="M20 120 A80 80 0 1 1 180 120" fill="none" stroke="#7C3AED" strokeWidth="20" strokeLinecap="round" strokeDasharray="239 251" strokeDashoffset="12" />
            </svg>
            <div className="absolute left-1/2 top-[64%] -translate-x-1/2 -translate-y-1/2 text-center">
              <div className="font-heading text-[30px] font-bold text-ink">95%</div>
              <div className="text-[11px] text-muted-faint">{t("completionUnit")}</div>
            </div>
          </div>
        </MiniCard>

        <MiniCard title={t("funnel")} sub={t("funnelSub")}>
          <div className="mt-1 flex flex-col gap-3">
            {[["trials", 42, "100%", "#7C3AED"], ["pilots", 18, "43%", "#10B981"], ["won", 11, "26%", "#F59E0B"]].map(([k, v, w, c]) => (
              <div key={k as string}>
                <div className="mb-1.5 flex justify-between text-[13px]"><span className="font-bold text-ink">{t(k as string)}</span><span className="font-extrabold" style={{ color: c as string }}>{v as number}</span></div>
                <div className="h-[11px] rounded-full bg-[#EDEAF7]"><div className="h-full rounded-full" style={{ width: w as string, background: c as string }} /></div>
              </div>
            ))}
          </div>
        </MiniCard>
      </div>

      {/* tenants + system health */}
      <div className="mb-5 grid gap-5 lg:grid-cols-[1.55fr_1fr]">
        <div className="rounded-[20px] border border-default bg-card p-6 shadow-card">
          <div className="mb-4 flex items-start justify-between">
            <div><div className="font-heading text-xl font-bold text-[#4317A6]">{t("recentTenants")}</div><div className="text-[13.5px] text-muted-faint">{t("recentTenantsSub")}</div></div>
          </div>
          {tenants.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
          {tenants.status === "error" && <ErrorState onRetry={tenants.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />}
          {tenants.status === "success" && (
            <>
              <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{tcol("tenant")}</span><span>{tcol("type")}</span><span>{tcol("learners")}</span><span>{tcol("status")}</span>
              </div>
              {tenants.data!.slice(0, 5).map((row: AdminTenant) => (
                <div key={row.id} className="grid grid-cols-[2fr_1fr_1fr_1fr] items-center gap-2.5 border-b border-subtle py-3.5 last:border-0">
                  <div><div className="text-[13.5px] font-extrabold text-ink">{row.name}</div><div className="text-xs text-muted-faint">{row.id}</div></div>
                  <span><span className="rounded-lg bg-primary/10 px-2.5 py-1 text-[11.5px] font-bold text-muted-strong">{row.type}</span></span>
                  <span className="text-[13.5px] font-bold text-ink">{row.learners}</span>
                  <span className={cn("text-[12px] font-extrabold", STATUS_TONE[row.status])}>● {ts(row.status)}</span>
                </div>
              ))}
            </>
          )}
        </div>

        <div className="rounded-[20px] border border-default bg-card p-6 shadow-card">
          <div className="mb-1 flex items-center justify-between"><div className="font-heading text-xl font-bold text-[#4317A6]">{t("systemHealth")}</div><Activity className="size-[22px] text-emerald-500" aria-hidden /></div>
          <div className="mb-4 text-[13.5px] text-muted-faint">{t("systemHealthSub")}</div>
          {services.status === "success" && (
            <div className="flex flex-col gap-3">
              {services.data!.map((s: AdminService) => (
                <div key={s.name} className="flex items-center gap-3">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: SERVICE_DOT[s.tone] }} />
                  <span className="flex-1 text-[13.5px] font-bold text-ink">{s.name}</span>
                  <span className="text-[12px] text-muted-faint">{s.detail}</span>
                </div>
              ))}
              <div className="mt-1 flex items-start gap-3 rounded-2xl bg-[#F4F1FE] p-4">
                <span className="text-[22px]">🧠</span>
                <div><div className="text-[13.5px] font-extrabold text-[#4317A6]">{t("aiCore")}</div><div className="mt-0.5 text-[12.5px] leading-relaxed text-[#6B5E9E]">{t("aiCoreBody")}</div></div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* active pilots */}
      <div className="rounded-[20px] border border-default bg-card p-6 shadow-card">
        <div className="mb-3 flex items-start justify-between"><div><div className="font-heading text-xl font-bold text-[#4317A6]">{t("activePilots")}</div><div className="text-[13.5px] text-muted-faint">{t("activePilotsSub")}</div></div></div>
        {pilots.status === "success" && (
          <>
            <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              <span>District</span><span>Seats</span><span>Parents</span><span>Learners</span><span>Status</span>
            </div>
            {pilots.data!.map((p: AdminPilot) => (
              <div key={p.id} className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr] items-center gap-2.5 border-b border-subtle py-3.5 last:border-0">
                <span className="text-[13.5px] font-extrabold text-primary">{p.name}</span>
                <span className="text-[13px] font-bold text-ink">{p.seats}</span>
                <span className="text-[13px] text-muted-strong">{p.parents}</span>
                <span className="text-[13px] text-muted-strong">{p.learners}</span>
                <span className="text-[11.5px] font-extrabold text-teal-600">● {ts("active").toUpperCase()}</span>
              </div>
            ))}
          </>
        )}
      </div>

      {modal && <ProvisionModal kind={modal} onClose={() => setModal(null)} onDone={(msg) => { setModal(null); toast(msg, { tone: "success" }); }} />}
    </div>
  );
}

function MiniCard({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[20px] border border-default bg-card p-6 shadow-card">
      <div className="font-heading text-[18px] font-bold text-[#4317A6]">{title}</div>
      <div className="mb-2 text-[13px] text-muted-faint">{sub}</div>
      {children}
    </div>
  );
}

function ProvisionModal({ kind, onClose, onDone }: { kind: "pilot" | "district"; onClose: () => void; onDone: (msg: string) => void }) {
  const t = useTranslations("admin.modals");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [name, setName] = React.useState("");
  const [extra, setExtra] = React.useState("");
  const [plan, setPlan] = React.useState<"pilot" | "school" | "district">("pilot");
  const [saving, setSaving] = React.useState(false);
  const isPilot = kind === "pilot";

  const submit = async () => {
    const label = name.trim() || (isPilot ? t("districtPh") : t("districtName"));
    setSaving(true);
    if (isPilot) {
      const result = await api.provisionPilot({ district: label, seats: extra, plan });
      setSaving(false);
      if (result.status !== "success") {
        toast(tc("states.errorTitle"), { tone: "error" });
        return;
      }
      onDone(t("provisionedToast", { name: label }));
    } else {
      const result = await api.onboardEnterprise({ name: label, adminEmail: extra });
      setSaving(false);
      if (result.status !== "success") {
        toast(tc("states.errorTitle"), { tone: "error" });
        return;
      }
      onDone(t("onboardedToast", { name: label }));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={isPilot ? t("provisionTitle") : t("onboardTitle")}
      description={isPilot ? t("provisionSub") : t("onboardSub")}
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={submit} loading={saving}>{isPilot ? t("provisionConfirm") : t("onboardConfirm")}</Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose} disabled={saving}>{t("cancel")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-left">
        <Field label={isPilot ? t("district") : t("districtName")} value={name} onChange={setName} placeholder={isPilot ? t("districtPh") : t("districtName")} />
        <Field label={isPilot ? t("seats") : t("adminEmail")} value={extra} onChange={setExtra} placeholder={isPilot ? t("seatsPh") : t("adminEmailPh")} />
        {isPilot && (
          <div>
            <div className="mb-1.5 text-[12.5px] font-extrabold text-muted-strong">{t("plan")}</div>
            <div className="flex flex-wrap gap-2">
              {(["pilot", "school", "district"] as const).map((p) => (
                <button key={p} type="button" onClick={() => setPlan(p)} className={cn("rounded-pill px-3.5 py-2 text-[12.5px] font-extrabold", plan === p ? "bg-primary text-white" : "border border-default bg-card text-muted-strong hover:bg-surface")}>
                  {t(`planChips.${p}`)}
                </button>
              ))}
            </div>
          </div>
        )}
        {!isPilot && <div className="rounded-xl border border-default bg-surface px-3.5 py-3 text-[12.5px] leading-relaxed text-muted-strong">{t("onboardNote")}</div>}
      </div>
    </Modal>
  );
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div>
      <label className="mb-1.5 block text-[12.5px] font-extrabold text-muted-strong">{label}</label>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-[46px] w-full rounded-xl border border-subtle bg-card px-3.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
    </div>
  );
}

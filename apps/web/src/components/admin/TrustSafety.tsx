"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ChevronLeft, ShieldCheck, ClipboardCheck, EyeOff, Smile, Users, AlertTriangle, ToggleRight,
  Eye, Accessibility, Volume2, Search, Download, UserCheck, BookOpen, Lock, Check,
  type LucideIcon,
} from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { TrustSafetyData, Guardrail, EngineLevel, AccessMethod, AuditRow, ComplianceCert, EnterpriseKpi, SafetyReview } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

const TABS = ["ai", "a11y", "audit", "compliance"] as const;
type Tab = (typeof TABS)[number];

const GUARD_ICON: Record<string, { Icon: LucideIcon; color: string }> = {
  filter: { Icon: ShieldCheck, color: "#7C3AED" }, grounded: { Icon: ClipboardCheck, color: "#2563EB" },
  pii: { Icon: EyeOff, color: "#059669" }, tone: { Icon: Smile, color: "#D97706" }, human: { Icon: Users, color: "#DC2626" },
};
const ACCESS_ICON: Record<string, LucideIcon> = {
  switch: ToggleRight, gaze: Eye, partner: Users, sr: Accessibility, tts: Volume2,
};
const CERT_ICON: Record<string, LucideIcon> = {
  soc2: ShieldCheck, coppa: UserCheck, ferpa: BookOpen, wcag: Accessibility, gdpr: ShieldCheck, hecvat: ClipboardCheck,
};

export function TrustSafety() {
  const t = useTranslations("trust");
  const tc = useTranslations("common");
  const r = useResult(() => api.getTrustSafety(), []);
  const [tab, setTab] = React.useState<Tab>("ai");

  React.useEffect(() => {
    if (r.status === "success") void api.auditLog({ action: "view_trust_console", subjectId: "platform", resource: "trust" });
  }, [r.status]);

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
              <p className="mt-0.5 text-[13.5px] text-[#94A3B8]">{t("subtitle")}</p>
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
        {tab === "ai" && <AiTab d={d} reload={r.reload} />}
        {tab === "a11y" && <A11yTab d={d} />}
        {tab === "audit" && <AuditTab d={d} />}
        {tab === "compliance" && <ComplianceTab d={d} />}
      </main>
    </div>
  );
}

/* ============================ AI safety ============================ */
function AiTab({ d, reload }: { d: TrustSafetyData; reload: () => void }) {
  const t = useTranslations("trust");
  return (
    <>
      <div className="mb-[18px] grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {d.ai.kpis.map((k) => <Kpi key={k.label} k={k} />)}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <div className="font-heading text-[15px] font-bold text-[#0F172A]">{t("guardrailsTitle")}</div>
          <p className="mb-3.5 mt-1 text-[12.5px] text-[#94A3B8]">{t("guardrailsSub")}</p>
          {d.ai.guardrails.map((g) => <GuardrailRow key={g.id} g={g} />)}
        </Card>
        <div className="flex flex-col gap-3.5">
          <div className="rounded-[16px] border border-[#FECACA] bg-[#FEF2F2] p-[18px]">
            <div className="mb-2 flex items-center gap-2 font-heading text-sm font-bold text-[#B91C1C]">
              <AlertTriangle className="size-[17px]" aria-hidden /> {t("escalationTitle")}
              <span className="ml-auto rounded-pill bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#B91C1C]">{d.reviewQueue.length}</span>
            </div>
            <p className="mb-3 text-[12.5px] leading-relaxed text-[#7C2D2D]">{t("escalationBody")}</p>
            {d.reviewQueue.length === 0 ? (
              <p className="text-[12.5px] font-semibold text-[#7C2D2D]">{t("review.empty")}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {d.reviewQueue.slice(0, 5).map((rv) => <ReviewRow key={rv.id} rv={rv} reload={reload} />)}
              </div>
            )}
          </div>
          <Card>
            <div className="mb-2.5 font-heading text-sm font-bold text-[#0F172A]">{t("transparencyTitle")}</div>
            <dl className="flex flex-col gap-1.5 text-[12.5px]">
              <DRow k={t("disclosure")} v={t("disclosureVal")} />
              <DRow k={t("trainingData")} v={t("trainingDataVal")} />
              <DRow k={t("ftc")} v={t("ftcVal")} vClass="text-emerald-500" />
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}
function ReviewRow({ rv, reload }: { rv: SafetyReview; reload: () => void }) {
  const t = useTranslations("trust");
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  async function decide(decision: "clear" | "escalate") {
    setBusy(true);
    const res = await api.resolveSafetyReview(rv.id, decision);
    setBusy(false);
    if (res.status === "success") { toast(t(decision === "clear" ? "toast.reviewCleared" : "toast.reviewEscalated"), { tone: decision === "clear" ? "success" : "error" }); reload(); }
    else toast(t("states.errorTitle"), { tone: "error" });
  }
  const crisis = rv.severity === "crisis";
  return (
    <div className="rounded-[12px] border border-[#FBD5D5] bg-white p-3">
      <div className="mb-1.5 flex items-center gap-2">
        <span className={cn("rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold", crisis ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700")}>{t(crisis ? "review.crisis" : "review.escalation")}</span>
        <span className="text-[12.5px] font-extrabold text-[#1E293B]">{rv.learner}</span>
        <span className="ml-auto text-[11px] text-[#94A3B8]">{rv.time}</span>
      </div>
      <p className="mb-2 text-[12px] leading-snug text-[#475569]">{rv.reason}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={() => decide("clear")} className="inline-flex items-center gap-1 rounded-[9px] bg-emerald-500 px-3 py-1.5 text-[11.5px] font-extrabold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><Check className="size-3" aria-hidden /> {t("review.clear")}</button>
        <button type="button" disabled={busy} onClick={() => decide("escalate")} className="inline-flex items-center gap-1 rounded-[9px] border border-[#FECACA] bg-white px-3 py-1.5 text-[11.5px] font-extrabold text-[#B91C1C] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><AlertTriangle className="size-3" aria-hidden /> {t("review.escalate")}</button>
        {rv.notifiedCounselor && <span className="text-[10.5px] font-bold text-[#94A3B8]">{t("review.notifiedCounselor")}</span>}
      </div>
    </div>
  );
}
function GuardrailRow({ g }: { g: Guardrail }) {
  const t = useTranslations("trust");
  const { toast } = useToast();
  const [on, setOn] = React.useState(g.enabled);
  const { Icon, color } = GUARD_ICON[g.icon] ?? GUARD_ICON.filter;
  return (
    <div className="flex items-center gap-3 border-b border-[#F4F5F8] py-3 last:border-0">
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px]" style={{ background: g.iconBg }}><Icon className="size-[17px]" style={{ color }} /></span>
      <div className="flex-1">
        <div className="text-[13.5px] font-extrabold text-[#1E293B]">{g.name}</div>
        <div className="text-xs text-[#94A3B8]">{g.detail}</div>
      </div>
      <Toggle on={on} onChange={() => { setOn(!on); void api.setGuardrail(g.id, !on); toast(t("toast.saved")); }} label={g.name} />
    </div>
  );
}

/* ============================ Accessibility engine ============================ */
function A11yTab({ d }: { d: TrustSafetyData }) {
  const t = useTranslations("trust");
  const { toast } = useToast();
  return (
    <>
      <div className="mb-[18px] flex gap-3 rounded-[18px] border border-[#E0E7FF] bg-[linear-gradient(120deg,#F3EEFE,#EAF2FE)] px-[22px] py-5">
        <Accessibility className="mt-0.5 size-[22px] shrink-0 text-[#4F46E5]" aria-hidden />
        <div>
          <div className="font-heading text-base font-bold text-[#312E81]">{t("engineTitle")}</div>
          <p className="mt-1 max-w-[640px] text-[13px] leading-relaxed text-[#4338CA]">{t("engineBody")}</p>
        </div>
      </div>

      <div className="mb-[18px] grid grid-cols-2 gap-2.5 md:grid-cols-5">
        {d.a11y.levels.map((l) => <LevelCard key={l.tier} l={l} />)}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="mb-3 font-heading text-[15px] font-bold text-[#0F172A]">{t("accessTitle")}</div>
          {d.a11y.access.map((a) => <AccessRow key={a.id} a={a} />)}
        </Card>
        <div className="flex flex-col gap-3.5">
          <Card>
            <div className="mb-3 font-heading text-[15px] font-bold text-[#0F172A]">{t("symbolsTitle")}</div>
            <div className="mb-3.5 flex flex-wrap gap-2">
              {["PCS (Boardmaker)", "SymbolStix", "ARASAAC"].map((x) => (
                <span key={x} className="rounded-pill bg-[#EEF2FF] px-3 py-1.5 text-xs font-extrabold text-[#4338CA]">{x}</span>
              ))}
            </div>
            <DRow k={t("dwellLabel")} v={t("dwellVal")} border />
            <DRow k={t("switchLabel")} v={t("switchVal")} />
          </Card>
          <div className="rounded-[16px] border border-[#C7F0DE] bg-[#ECFDF5] p-[18px]">
            <div className="mb-1.5 flex items-center gap-2 font-heading text-sm font-bold text-[#0D7E72]">
              <Check className="size-[17px]" strokeWidth={2.4} aria-hidden /> {t("wcagTitle")}
            </div>
            <p className="mb-3 text-[12.5px] leading-relaxed text-[#3F6B63]">{t("wcagBody")}</p>
            <button type="button" onClick={() => { void api.downloadVpat(); toast(t("toast.vpat"), { tone: "success" }); }} className="rounded-[10px] border border-[#A7F3D0] bg-white px-3.5 py-2.5 text-[12.5px] font-extrabold text-emerald-600 hover:bg-[#ECFDF5]">{t("vpatCta")}</button>
          </div>
        </div>
      </div>
    </>
  );
}
function LevelCard({ l }: { l: EngineLevel }) {
  return (
    <div className={cn("rounded-[14px] border-[1.5px] p-3.5", l.active ? "border-primary bg-[#FBF7FF]" : "border-[#EEF0F4] bg-white")}>
      <div className="font-heading text-[13px] font-bold" style={{ color: l.color }}>{l.tier}</div>
      <div className="my-1 text-[12.5px] font-extrabold text-[#1E293B]">{l.name}</div>
      <div className="text-[11px] leading-snug text-[#94A3B8]">{l.desc}</div>
    </div>
  );
}
function AccessRow({ a }: { a: AccessMethod }) {
  const t = useTranslations("trust");
  const Icon = ACCESS_ICON[a.icon] ?? ToggleRight;
  return (
    <div className="flex items-center gap-3 border-b border-[#F4F5F8] py-2.5 last:border-0">
      <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-[#EEF2FF]"><Icon className="size-4 text-[#4F46E5]" /></span>
      <div className="flex-1">
        <div className="text-[13px] font-extrabold text-[#1E293B]">{a.name}</div>
        <div className="text-[11.5px] text-[#94A3B8]">{a.detail}</div>
      </div>
      <span className={cn("rounded-pill px-2.5 py-0.5 text-[10.5px] font-extrabold", a.status === "on" ? "bg-[#ECFDF5] text-emerald-700" : "bg-[#F1F5F9] text-[#64748B]")}>
        {a.status === "on" ? t("statusOn") : t("statusAvailable")}
      </span>
    </div>
  );
}

/* ============================ Audit log ============================ */
function AuditTab({ d }: { d: TrustSafetyData }) {
  const t = useTranslations("trust");
  const { toast } = useToast();
  return (
    <>
      <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
        <div className="flex min-w-[240px] flex-1 items-center gap-2 rounded-[11px] border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-[13px] text-[#94A3B8]">
          <Search className="size-[15px]" aria-hidden /> {t("search")}
        </div>
        <button type="button" onClick={async () => { const res = await api.verifyAuditChain(); if (res.status === "success" && res.data) toast(res.data.ok ? t("verify.ok") : t("verify.broken", { seq: res.data.brokenAtSeq ?? 0 }), { tone: res.data.ok ? "success" : "error" }); else toast(t("states.errorTitle"), { tone: "error" }); }}
          className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#E2E8F0] bg-white px-4 py-2.5 text-[12.5px] font-extrabold text-[#475569] hover:bg-[#F8FAFC]"><ShieldCheck className="size-[15px]" aria-hidden /> {t("verify.cta")}</button>
        <button type="button" onClick={() => { void api.exportAuditLog(); void api.auditLog({ action: "export_audit", subjectId: "platform", resource: "audit" }); toast(t("toast.auditExported"), { tone: "success" }); }}
          className="rounded-[11px] border border-[#E2E8F0] bg-white px-4 py-2.5 text-[12.5px] font-extrabold text-[#475569] hover:bg-[#F8FAFC]">{t("exportCsv")}</button>
      </div>
      <div role="region" aria-label={t("tabs.audit")} tabIndex={0} className="overflow-x-auto rounded-[16px] border border-[#EEF0F4] bg-white shadow-[0_4px_14px_rgba(15,23,42,0.03)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <div className="min-w-[680px] px-5 py-1.5">
          <div className="grid grid-cols-[110px_1.2fr_1.4fr_1fr_80px] gap-3 border-b border-[#EEF0F4] py-3 text-[11px] font-extrabold uppercase tracking-wide text-[#94A3B8]">
            <span>{t("colTime")}</span><span>{t("colActor")}</span><span>{t("colAction")}</span><span>{t("colSubject")}</span><span>{t("colResult")}</span>
          </div>
          {d.audit.map((a) => <AuditRowView key={a.id} a={a} />)}
        </div>
      </div>
      <p className="mt-3.5 flex items-center gap-1.5 text-xs text-[#94A3B8]"><Lock className="size-3.5" aria-hidden /> {t("retention")}</p>
    </>
  );
}
function AuditRowView({ a }: { a: AuditRow }) {
  const blocked = a.result === "Blocked";
  return (
    <div className="grid grid-cols-[110px_1.2fr_1.4fr_1fr_80px] items-center gap-3 border-b border-[#F4F5F8] py-3 text-[12.5px] last:border-0">
      <span className="font-mono text-[11px] text-[#94A3B8]">{a.time}</span>
      <span className="font-bold text-[#1E293B]">{a.actor}</span>
      <span className="text-[#475569]">{a.action}</span>
      <span className="text-[#64748B]">{a.subject}</span>
      <span><span className={cn("rounded-pill px-2.5 py-0.5 text-[10.5px] font-extrabold", blocked ? "bg-[#FEF2F2] text-[#B91C1C]" : "bg-[#ECFDF5] text-emerald-700")}>{a.result}</span></span>
    </div>
  );
}

/* ============================ Compliance ============================ */
function ComplianceTab({ d }: { d: TrustSafetyData }) {
  const t = useTranslations("trust");
  const { toast } = useToast();
  return (
    <>
      <div className="mb-[18px] grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {d.certs.map((c) => <CertCard key={c.id} c={c} />)}
      </div>
      <div className="flex flex-wrap items-center gap-[18px] rounded-[16px] bg-[#0F172A] p-[22px] text-white">
        <div className="min-w-[240px] flex-1">
          <div className="font-heading text-[17px] font-bold">{t("trustCenterTitle")}</div>
          <p className="mt-1 text-[13px] leading-relaxed text-white/70">{t("trustCenterBody")}</p>
        </div>
        <button type="button" onClick={() => toast(t("toast.trustCenter"))} className="shrink-0 rounded-[11px] bg-white px-[22px] py-3 font-heading text-[14.5px] font-semibold text-[#0F172A]">{t("trustCenterCta")}</button>
      </div>
    </>
  );
}
function CertCard({ c }: { c: ComplianceCert }) {
  const Icon = CERT_ICON[c.icon] ?? ShieldCheck;
  return (
    <Card>
      <div className="mb-2 flex items-center justify-between">
        <span className="grid size-10 place-items-center rounded-[11px]" style={{ background: c.iconBg }}><Icon className="size-5" style={{ color: c.iconColor }} /></span>
        <span className={cn("rounded-pill px-2.5 py-0.5 text-[10.5px] font-extrabold", c.statusKind === "certified" ? "bg-[#ECFDF5] text-emerald-700" : "bg-[#F1F5F9] text-[#64748B]")}>{c.status}</span>
      </div>
      <div className="text-sm font-extrabold text-[#1E293B]">{c.name}</div>
      <div className="mt-0.5 text-xs text-[#94A3B8]">{c.detail}</div>
    </Card>
  );
}

/* ============================ shared ============================ */
function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]", className)}>{children}</div>;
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
function DRow({ k, v, vClass, border }: { k: string; v: string; vClass?: string; border?: boolean }) {
  return (
    <div className={cn("flex justify-between py-1.5 text-[12.5px]", border && "border-t border-[#F4F5F8]")}>
      <span className="text-[#64748B]">{k}</span><span className={cn("font-bold text-[#1E293B]", vClass)}>{v}</span>
    </div>
  );
}
function Toggle({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange}
      className={cn("relative h-6 w-[42px] shrink-0 rounded-pill transition-colors", on ? "bg-primary" : "bg-[#CBD5E1]")}>
      <span className={cn("absolute top-0.5 size-5 rounded-full bg-white transition-all", on ? "right-0.5" : "left-0.5")} />
    </button>
  );
}

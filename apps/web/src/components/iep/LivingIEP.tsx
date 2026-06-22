"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ChevronLeft, Download, PenLine, Brain, Check, TrendingUp, Plus, Search, X,
  BookOpen, Calculator, MessageCircle, Heart, AlertTriangle, ShieldCheck, Lock,
} from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type {
  LivingIEP as LivingIEPData, IEPPlaafpArea, IEPProposal, IEPGoalDetail,
  IEPAccommodation, IEPSigner, GoalBankItem, IEPPlaafpIcon,
} from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PermissionDenied } from "@/components/states/PermissionDenied";

const TABS = ["plaafp", "goals", "accom", "services", "meetings", "sign"] as const;
type Tab = (typeof TABS)[number];

const PLAAFP_ICON: Record<IEPPlaafpIcon, React.ComponentType<{ className?: string }>> = {
  reading: BookOpen, math: Calculator, speech: MessageCircle, social: Heart,
};
const GOAL_TINT: Record<string, string> = {
  on_track: "#10B981", monitor: "#D97706", off_track: "#EF4444",
};
const STATUS_BADGE: Record<string, string> = {
  on_track: "text-[#0D7E72] bg-[#E6F7F4]", monitor: "text-[#B45309] bg-[#FEF7E6]", off_track: "text-[#B91C1C] bg-[#FEECEB]",
};

const ReadOnlyCtx = React.createContext(false);
const useReadOnly = () => React.useContext(ReadOnlyCtx);

export function LivingIEP({
  learnerId,
  backHref = "/teacher/iep",
  readOnly = false,
}: {
  learnerId: string;
  backHref?: string;
  readOnly?: boolean;
}) {
  const t = useTranslations("iep");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const r = useResult(() => api.getLivingIep(learnerId), [learnerId]);
  const [tab, setTab] = React.useState<Tab>("plaafp");
  const [amending, setAmending] = React.useState(false);

  // Local, editable copies seeded from the fetched record so optimistic adds
  // (accommodations / suggested goals) render immediately without mutating the
  // server response. Re-seed whenever a fresh record loads.
  const [accommodations, setAccommodations] = React.useState<IEPAccommodation[]>([]);
  const [goals, setGoals] = React.useState<IEPGoalDetail[]>([]);
  React.useEffect(() => {
    if (r.status === "success" && r.data) {
      setAccommodations(r.data.accommodations);
      setGoals(r.data.goals);
    }
  }, [r.status, r.data]);

  // Every successful child-record read hits the append-only audit log (Phase E).
  React.useEffect(() => {
    if (r.status === "success" && r.data) {
      void api.auditLog({ action: "view_iep", subjectId: learnerId, resource: "iep" });
    }
  }, [r.status, r.data, learnerId]);

  if (r.status === "loading") return <div className="mx-auto max-w-[1280px] p-7"><Loading label={tc("states.loading")} /></div>;
  if (r.status === "error") {
    return (
      <div className="mx-auto max-w-[1280px] p-7">
        <ErrorState title={t("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />
      </div>
    );
  }
  if (!r.data) {
    return (
      <div className="mx-auto max-w-[760px] p-7">
        <PermissionDenied title={t("states.denyTitle")} body={t("states.denyBody")} actionLabel={t("back")} actionHref={backHref} icon={<Lock className="size-7" aria-hidden />} />
      </div>
    );
  }
  const iep = r.data;

  return (
    <ReadOnlyCtx.Provider value={readOnly}>
    <div className="-mx-5 -my-7 min-h-screen bg-[#F7F8FB] sm:-mx-6 sm:-my-8">
      {/* ===== header ===== */}
      <header className="border-b border-[#ECECF3] bg-white">
        <div className="mx-auto max-w-[1280px] px-7 py-3.5">
          <Link href={backHref} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[#94A3B8] hover:text-[#475569]">
            <ChevronLeft className="size-4" aria-hidden /> {t("back")}
          </Link>
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid size-[54px] shrink-0 place-items-center rounded-full font-heading text-lg font-bold text-white" style={{ background: iep.avatarColor }}>{iep.initials}</span>
            <div className="min-w-[200px] flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-bold text-[#0F172A]">{iep.learnerName} · {t("iepSuffix")}</h1>
                <span className="rounded-pill bg-[#F3EEFE] px-2.5 py-[3px] text-[11px] font-extrabold text-primary">{t("statusActive", { year: iep.schoolYear })}</span>
                <span className="rounded-pill bg-[#FEF7E6] px-2.5 py-[3px] text-[11px] font-extrabold text-[#B45309]">{t("reviewBadge", { n: iep.reviewInDays })}</span>
                {readOnly && <span className="inline-flex items-center gap-1 rounded-pill bg-[#F1F5F9] px-2.5 py-[3px] text-[11px] font-extrabold text-[#64748B]"><Lock className="size-3" aria-hidden /> {t("readOnly")}</span>}
              </div>
              <p className="mt-0.5 text-[13px] text-[#94A3B8]">{t("subtitle", { grade: iep.grade, cm: iep.caseManager, date: iep.nextReview })}</p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link href={`/learners/${iep.learnerId}/progress`} className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#E2E8F0] bg-white px-4 py-2.5 text-[13px] font-extrabold text-[#475569] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                <TrendingUp className="size-[15px]" aria-hidden /> {t("progressLink")}
              </Link>
              <button type="button" onClick={() => { void api.exportIep(iep.learnerId); toast(t("toast.exported"), { tone: "success" }); }} className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#E2E8F0] bg-white px-4 py-2.5 text-[13px] font-extrabold text-[#475569] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                <Download className="size-[15px]" aria-hidden /> {t("exportPdf")}
              </button>
              {!readOnly && (
                <button type="button" onClick={() => setAmending(true)} className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-primary px-[18px] py-2.5 text-[13px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                  <PenLine className="size-[15px]" aria-hidden /> {t("amend")}
                </button>
              )}
            </div>
          </div>
          {/* tabs */}
          <div role="tablist" aria-label={t("iepSuffix")} className="mt-3.5 flex gap-1 overflow-x-auto">
            {TABS.map((id) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={cn("shrink-0 whitespace-nowrap rounded-[10px] px-4 py-2.5 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  tab === id ? "bg-primary text-white" : "text-[#64748B] hover:bg-[#F1F5F9]")}>
                {t(`tabs.${id}`)}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-7 pb-16 pt-6">
        <LivingBanner iep={iep} onDiscuss={() => setTab("meetings")} />
        {tab === "plaafp" && <PlaafpTab iep={iep} />}
        {tab === "goals" && <GoalsTab iep={iep} goals={goals} onAddGoal={(g) => setGoals((prev) => [...prev, g])} />}
        {tab === "accom" && <AccomTab iep={iep} accommodations={accommodations} onAddAccom={(a) => setAccommodations((prev) => [...prev, a])} />}
        {tab === "services" && <ServicesTab iep={iep} />}
        {tab === "meetings" && <MeetingsTab iep={iep} />}
        {tab === "sign" && <SignTab iep={iep} />}
      </main>

      <Modal open={amending} onClose={() => setAmending(false)} title={t("amend")}
        footer={<button type="button" onClick={() => { toast(t("toast.amendStarted"), { tone: "success" }); setAmending(false); }} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple">{t("amend")}</button>}>
        <textarea rows={4} className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
      </Modal>
    </div>
    </ReadOnlyCtx.Provider>
  );
}

/* ============================ living banner + agreement ============================ */
function LivingBanner({ iep, onDiscuss }: { iep: LivingIEPData; onDiscuss: () => void }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const proposal = iep.proposal;
  const [agreed, setAgreed] = React.useState(proposal?.agreed ?? 0);
  const [done, setDone] = React.useState(proposal?.status === "agreed");

  const onAgree = () => {
    if (!proposal) return;
    const next = agreed + 1;
    if (next >= proposal.needed) {
      setAgreed(proposal.needed);
      setDone(true);
      void api.agreeProposal(iep.learnerId, proposal.id);
      void api.auditLog({ action: "agree_proposal", subjectId: iep.learnerId, resource: `iep/proposal/${proposal.id}` });
    } else {
      setAgreed(next);
      void api.agreeProposal(iep.learnerId, proposal.id);
    }
  };

  return (
    <div className="mb-5 rounded-[18px] border border-[#E4DDF4] bg-[linear-gradient(120deg,#F3EEFE,#EAF7F4)] px-[22px] py-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="relative grid size-11 shrink-0 place-items-center rounded-[13px] bg-white shadow-[0_4px_12px_rgba(124,58,237,0.12)]">
            <Brain className="size-[22px] text-primary" aria-hidden />
            <span className="absolute -right-1 -top-1 size-[13px] rounded-full border-2 border-white bg-emerald-500" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="font-heading text-[17px] font-bold text-[#1F1B16]">{t("banner.title")}</div>
              <span className="inline-flex items-center gap-1.5 rounded-pill bg-[#ECFDF5] px-2.5 py-[3px] text-[11px] font-extrabold text-emerald-600">
                <span className="size-[7px] rounded-full bg-emerald-500" /> {t("banner.live")}
              </span>
            </div>
            <p className="mt-1 max-w-[560px] text-[13px] leading-relaxed text-[#6B6256]">{t("banner.body", { name: iep.learnerName.split(" ")[0] })}</p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#94A3B8]">{t("banner.lastUpdate")}</div>
          <div className="text-[13px] font-extrabold text-[#0F172A]">{iep.lastAutoUpdate.at}</div>
          <div className="text-[11.5px] text-[#94A3B8]">{t("banner.from", { source: iep.lastAutoUpdate.source })}</div>
        </div>
      </div>

      {proposal && !done && (
        <div className="mt-4 flex flex-wrap items-center gap-3.5 rounded-[14px] border border-[#E4DDF4] bg-white px-[17px] py-[15px]">
          <span className="grid size-[34px] shrink-0 place-items-center rounded-[10px] bg-[#F3EEFE]"><TrendingUp className="size-[17px] text-primary" aria-hidden /></span>
          <div className="min-w-[240px] flex-1">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-primary">{t("proposal.eyebrow")}</div>
            <div className="mt-0.5 text-[13.5px] font-bold text-[#1E293B]">{proposal.title}</div>
            <div className="mt-0.5 text-[12px] text-[#94A3B8]">{proposal.rationale}</div>
          </div>
          {readOnly ? (
            <span className="text-[11.5px] font-bold text-[#64748B]">{t("proposal.agreeCount", { n: agreed, m: proposal.needed })}</span>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-[11.5px] font-bold text-[#64748B]">{t("proposal.agreeCount", { n: agreed, m: proposal.needed })}</span>
              <button type="button" onClick={onAgree} className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-primary px-4 py-2.5 text-[12.5px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                <Check className="size-3.5" strokeWidth={2.6} aria-hidden /> {t("proposal.agree")}
              </button>
              <button type="button" onClick={() => { onDiscuss(); toast(t("tabs.meetings")); }} className="rounded-[10px] border border-[#E2E8F0] bg-white px-[15px] py-2.5 text-[12.5px] font-extrabold text-[#475569] hover:bg-[#F8FAFC]">{t("proposal.discuss")}</button>
            </div>
          )}
        </div>
      )}

      {proposal && done && (
        <div className="mt-4 flex items-center gap-2.5 rounded-[14px] border border-[#C7F0DE] bg-[#ECFDF5] px-[17px] py-3.5">
          <Check className="size-[18px] shrink-0 text-emerald-600" strokeWidth={2.4} aria-hidden />
          <div className="text-[13px] font-bold text-emerald-700">{t("agreedDone")}</div>
        </div>
      )}
    </div>
  );
}

/* ============================ tab: PLAAFP ============================ */
function PlaafpTab({ iep }: { iep: LivingIEPData }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const [editing, setEditing] = React.useState<IEPPlaafpArea | null>(null);
  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-3.5">
        <div className="flex gap-3 rounded-[16px] border border-[#E0E7FF] bg-[#EEF2FF] px-[18px] py-4">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#4F46E5]" aria-hidden />
          <p className="text-[13px] leading-relaxed text-[#3730A3]">{t("plaafp.banner")}</p>
        </div>
        {iep.plaafp.map((p) => <PlaafpCard key={p.id} p={p} onEdit={() => setEditing(p)} />)}
      </div>
      <div className="flex flex-col gap-3.5 lg:sticky lg:top-[150px]">
        <Card>
          <CardTitle>{t("plaafp.completeness")}</CardTitle>
          <div className="flex items-center gap-3">
            <Ring pct={iep.completeness.pct} />
            <div className="text-[12.5px] leading-relaxed text-[#64748B]">{t("plaafp.completenessNote", { complete: iep.completeness.complete, total: iep.completeness.total })}</div>
          </div>
        </Card>
        <Card>
          <CardTitle>{t("plaafp.eligibility")}</CardTitle>
          <dl className="flex flex-col gap-2 text-[13px]">
            <Row k={t("plaafp.primary")} v={iep.eligibility.primary} />
            <Row k={t("plaafp.secondary")} v={iep.eligibility.secondary} />
            <Row k={t("plaafp.reevalDue")} v={iep.eligibility.reevalDue} />
          </dl>
        </Card>
      </div>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={t("plaafp.edit")}
        footer={<button type="button" onClick={() => { toast(t("plaafp.edit"), { tone: "success" }); setEditing(null); }} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple">{t("plaafp.edit")}</button>}>
        {editing && (
          <div className="flex flex-col gap-2">
            <div className="font-heading text-[15px] font-bold text-ink">{editing.area}</div>
            <textarea rows={4} defaultValue={editing.text} className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          </div>
        )}
      </Modal>
    </div>
  );
}
function PlaafpCard({ p, onEdit }: { p: IEPPlaafpArea; onEdit: () => void }) {
  const t = useTranslations("iep");
  const readOnly = useReadOnly();
  const Icon = PLAAFP_ICON[p.icon];
  return (
    <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5 font-heading text-[15px] font-bold text-[#0F172A]">
          <span className="grid size-[30px] place-items-center rounded-[9px] bg-[#F3EEFE]"><Icon className="size-4 text-primary" /></span>{p.area}
        </div>
        {!readOnly && <button type="button" onClick={onEdit} className="text-xs font-extrabold text-primary hover:underline">{t("plaafp.edit")}</button>}
      </div>
      <p className="mb-3 text-[13.5px] leading-relaxed text-[#475569]">{p.text}</p>
      <div className="flex flex-wrap gap-1.5">
        {p.evidence.map((e) => (
          <span key={e} className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#F1F5F9] px-2.5 py-1 text-[11px] font-extrabold text-[#475569]">
            <Check className="size-[11px] text-primary" strokeWidth={2.5} aria-hidden />{e}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ============================ tab: GOALS + bank drawer ============================ */
function GoalsTab({
  iep,
  goals,
  onAddGoal,
}: {
  iep: LivingIEPData;
  goals: IEPGoalDetail[];
  onAddGoal: (g: IEPGoalDetail) => void;
}) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const [bankOpen, setBankOpen] = React.useState(false);

  const addSuggested = () => {
    const first = iep.learnerName.split(" ")[0];
    const g: IEPGoalDetail = {
      id: `suggested-${Date.now()}`,
      domain: t("banner.title"),
      standard: "AIVO",
      status: "Draft",
      statusKind: "monitor",
      text: `Given targeted support, ${first} will make measurable progress toward this AIVO-suggested goal, demonstrating mastery across 3 of 4 consecutive probes.`,
      pct: 0,
      baseline: "—",
      target: "—",
      measure: "—",
      probes: "—",
      objectives: 0,
    };
    onAddGoal(g);
    void api.auditLog({ action: "add_goal", subjectId: iep.learnerId, resource: `iep/goal/${g.id}` });
    toast(t("toast.goalAdded"), { tone: "success" });
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="font-heading text-lg font-bold text-[#0F172A]">{t("goals.title")}</div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={addSuggested} className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              <Brain className="size-[15px]" aria-hidden /> Add suggested goal
            </button>
            <button type="button" onClick={() => setBankOpen(true)} className="inline-flex items-center gap-1.5 rounded-[11px] border-[1.5px] border-[#DDD6FE] bg-white px-4 py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              <Plus className="size-[15px]" aria-hidden /> {t("goals.addFromBank")}
            </button>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3">
        {goals.map((g) => <GoalCard key={g.id} g={g} />)}
      </div>
      {bankOpen && <GoalBankDrawer onClose={() => setBankOpen(false)} />}
    </>
  );
}
function GoalCard({ g }: { g: IEPGoalDetail }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const tint = GOAL_TINT[g.statusKind];
  const [logging, setLogging] = React.useState(false);
  const [viewingObj, setViewingObj] = React.useState(false);
  const [reporting, setReporting] = React.useState(false);
  const [score, setScore] = React.useState("");
  return (
    <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="rounded-[7px] bg-[#F3EEFE] px-2.5 py-[3px] text-[11px] font-extrabold text-[#6D28D9]">{g.domain}</span>
            <span className="rounded-[7px] bg-[#E6F7F4] px-2.5 py-[3px] text-[11px] font-extrabold text-[#0D7E72]">{g.standard}</span>
            <span className={cn("rounded-[7px] px-2.5 py-[3px] text-[11px] font-extrabold", STATUS_BADGE[g.statusKind])}>{g.status}</span>
          </div>
          <div className="text-[14.5px] font-bold leading-relaxed text-[#1E293B]">{g.text}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-heading text-2xl font-bold" style={{ color: tint }}>{g.pct}%</div>
          <div className="text-[11px] text-[#94A3B8]">{t("goals.toMastery")}</div>
        </div>
      </div>
      <div className="mb-3 h-2 overflow-hidden rounded-pill bg-[#F1F5F9]">
        <div className="h-full rounded-pill" style={{ width: `${g.pct}%`, background: tint }} />
      </div>
      <div className="flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
        <span><b className="text-[#1E293B]">{t("goals.baseline")}:</b> {g.baseline}</span>
        <span><b className="text-[#1E293B]">{t("goals.target")}:</b> {g.target}</span>
        <span><b className="text-[#1E293B]">{t("goals.measure")}:</b> {g.measure}</span>
        <span><b className="text-[#1E293B]">{t("goals.probes")}:</b> {g.probes}</span>
      </div>
      {!readOnly && (
        <div className="mt-3.5 flex flex-wrap gap-2">
          <MiniBtn label={t("goals.logProgress")} onClick={() => setLogging(true)} />
          <MiniBtn label={t("goals.viewObjectives", { n: g.objectives })} onClick={() => setViewingObj(true)} />
          <MiniBtn label={t("goals.progressReport")} onClick={() => setReporting(true)} />
        </div>
      )}
      <Modal open={logging} onClose={() => setLogging(false)} title={t("goals.logProgress")}
        footer={<button type="button" onClick={() => { toast(t("toast.logged"), { tone: "success" }); setLogging(false); }} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple">{t("goals.logProgress")}</button>}>
        <label className="block"><span className="mb-1 block text-xs font-bold text-muted-faint">{t("goals.measure")}</span><input type="number" value={score} onChange={(e) => setScore(e.target.value)} className="w-full rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" /></label>
      </Modal>
      <Modal open={viewingObj} onClose={() => setViewingObj(false)} title={t("goals.viewObjectives", { n: g.objectives })}>
        <div className="text-[13.5px] leading-relaxed text-ink">{g.text}</div>
      </Modal>
      <Modal open={reporting} onClose={() => setReporting(false)} title={t("goals.progressReport")}>
        <div className="flex flex-col gap-1.5 text-[13px] text-muted">
          <div><b className="text-ink">{t("goals.baseline")}:</b> {g.baseline}</div>
          <div><b className="text-ink">{t("goals.target")}:</b> {g.target}</div>
          <div><b className="text-ink">{t("goals.measure")}:</b> {g.measure}</div>
        </div>
      </Modal>
    </div>
  );
}
function GoalBankDrawer({ onClose }: { onClose: () => void }) {
  const t = useTranslations("iep");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const bank = useResult(() => api.listGoalBank(), []);
  const [added, setAdded] = React.useState<Set<string>>(new Set());
  const add = (b: GoalBankItem) => { setAdded((s) => new Set(s).add(b.id)); void api.auditLog({ action: "add_goal", subjectId: "", resource: `goalbank/${b.id}` }); toast(t("toast.goalAdded"), { tone: "success" }); };
  return (
    <>
      <button type="button" aria-label={t("goals.close")} onClick={onClose} className="fixed inset-0 z-50 bg-[#0F172A]/40" />
      <div role="dialog" aria-label={t("goals.bankTitle")} className="fixed inset-y-0 right-0 z-[51] flex w-[480px] max-w-full flex-col bg-white shadow-[-20px_0_50px_rgba(15,23,42,0.18)]">
        <div className="border-b border-[#EEF0F4] px-6 py-[22px]">
          <div className="flex items-center justify-between">
            <div className="font-heading text-lg font-bold text-[#0F172A]">{t("goals.bankTitle")}</div>
            <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-[9px] bg-[#F1F5F9] text-[#64748B] hover:bg-[#E2E8F0]"><X className="size-4" aria-hidden /></button>
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-[11px] border border-[#EEF0F4] bg-[#F8FAFC] px-3 py-2.5 text-[13px] text-[#94A3B8]">
            <Search className="size-[15px]" aria-hidden /> {t("goals.bankSearch")}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {bank.status === "loading" && <Loading label={tc("states.loading")} />}
          {bank.status === "error" && <ErrorState title={tc("states.errorTitle")} onRetry={bank.reload} retryLabel={tc("actions.tryAgain")} />}
          {bank.status === "success" && (
            <div className="flex flex-col gap-2.5">
              {bank.data!.map((b) => (
                <div key={b.id} className="rounded-[13px] border border-[#EEF0F4] p-3.5">
                  <div className="mb-1.5 flex gap-1.5">
                    <span className="rounded-[6px] bg-[#F3EEFE] px-2 py-0.5 text-[10.5px] font-extrabold text-[#6D28D9]">{b.domain}</span>
                    <span className="rounded-[6px] bg-[#E6F7F4] px-2 py-0.5 text-[10.5px] font-extrabold text-[#0D7E72]">{b.standard}</span>
                  </div>
                  <div className="mb-2.5 text-[13px] leading-relaxed text-[#1E293B]">{b.text}</div>
                  <button type="button" disabled={added.has(b.id)} onClick={() => add(b)} className={cn("rounded-[9px] px-3.5 py-1.5 text-xs font-extrabold text-white", added.has(b.id) ? "bg-emerald-500" : "bg-primary hover:bg-primary-dark")}>
                    {added.has(b.id) ? t("goals.added") : t("goals.addToIep")}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/* ============================ tab: ACCOMMODATIONS ============================ */
function AccomTab({
  iep,
  accommodations,
  onAddAccom,
}: {
  iep: LivingIEPData;
  accommodations: IEPAccommodation[];
  onAddAccom: (a: IEPAccommodation) => void;
}) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const [name, setName] = React.useState("");

  const add = () => {
    const value = name.trim();
    if (!value) return;
    onAddAccom({ id: `accom-${Date.now()}`, name: value, detail: "Added by teacher · pushed live to the Brain Clone", enabled: true });
    void api.auditLog({ action: "add_accommodation", subjectId: iep.learnerId, resource: `iep/accommodation/${value}` });
    setName("");
    toast("Accommodation added", { tone: "success" });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t("accom.title")}</CardTitle>
        <p className="-mt-2 mb-3.5 text-[12.5px] text-[#94A3B8]">{t("accom.subtitle", { name: iep.learnerName.split(" ")[0] })}</p>
        <div>{accommodations.map((a) => <AccomRow key={a.id} a={a} />)}</div>
        {!readOnly && (
          <div className="mt-3.5 flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") add(); }}
              placeholder="Add an accommodation…"
              aria-label="Add accommodation"
              className="h-[42px] flex-1 rounded-[11px] border-[1.5px] border-[#E2E8F0] bg-white px-3.5 text-[13.5px] text-[#1E293B] outline-none placeholder:text-[#94A3B8] focus:border-primary focus:ring-4 focus:ring-primary/15"
            />
            <button type="button" onClick={add} disabled={!name.trim()} className="inline-flex shrink-0 items-center gap-1.5 rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              <Plus className="size-[15px]" aria-hidden /> Add accommodation
            </button>
          </div>
        )}
      </Card>
      <div className="flex flex-col gap-4">
        <Card>
          <CardTitle>{t("accom.modifications")}</CardTitle>
          <p className="-mt-2 mb-3.5 text-[12.5px] text-[#94A3B8]">{t("accom.modSubtitle")}</p>
          <div className="flex flex-col gap-2.5">
            {iep.modifications.map((m) => (
              <div key={m} className="flex items-center gap-2.5 text-[13.5px] font-semibold text-[#1E293B]">
                <span className="size-[7px] shrink-0 rounded-full bg-primary" /> {m}
              </div>
            ))}
          </div>
        </Card>
        <div className="rounded-[16px] border border-[#F6E2B8] bg-[#FEF7E6] p-[18px]">
          <div className="mb-1.5 flex items-center gap-2 font-heading text-sm font-bold text-[#B45309]">
            <AlertTriangle className="size-[17px]" aria-hidden /> {t("accom.stateTitle")}
          </div>
          <p className="text-[12.5px] leading-relaxed text-[#8A6A2C]">{t("accom.stateNote")}</p>
        </div>
      </div>
    </div>
  );
}
function AccomRow({ a }: { a: IEPAccommodation }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const [on, setOn] = React.useState(a.enabled);
  return (
    <div className="flex items-center gap-3 border-b border-[#F4F5F8] py-2.5 last:border-0">
      <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-[#F3EEFE] text-primary"><Check className="size-4" strokeWidth={2.4} aria-hidden /></span>
      <div className="flex-1">
        <div className="text-[13.5px] font-extrabold text-[#1E293B]">{a.name}</div>
        <div className="text-xs text-[#94A3B8]">{a.detail}</div>
      </div>
      {readOnly ? (
        <span className={cn("rounded-pill px-2.5 py-0.5 text-[10.5px] font-extrabold", on ? "bg-[#ECFDF5] text-emerald-700" : "bg-[#F1F5F9] text-[#64748B]")}>{on ? t("on") : t("off")}</span>
      ) : (
        <button type="button" role="switch" aria-checked={on} aria-label={a.name} onClick={() => { setOn(!on); toast(a.name); }}
          className={cn("relative h-6 w-[42px] shrink-0 rounded-pill transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", on ? "bg-primary" : "bg-[#CBD5E1]")}>
          <span className={cn("absolute top-0.5 size-5 rounded-full bg-white transition-all", on ? "right-0.5" : "left-0.5")} />
        </button>
      )}
    </div>
  );
}

/* ============================ tab: SERVICES ============================ */
function ServicesTab({ iep }: { iep: LivingIEPData }) {
  const t = useTranslations("iep");
  const s = iep.serviceSummary;
  return (
    <>
      <div className="mb-[18px] grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <Kpi label={t("services.minutesPerWeek")} value={String(s.minutesPerWeek)} color="text-primary" />
        <Kpi label={t("services.delivered")} value={`${s.deliveredPct}%`} color="text-emerald-500" />
        <Kpi label={t("services.providers")} value={String(s.providers)} color="text-sky-500" />
        <Kpi label={t("services.medicaid")} value={s.medicaid} color="text-[#D97706]" />
      </div>
      <Card>
        <CardTitle>{t("services.tableTitle")}</CardTitle>
        <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr_0.8fr] gap-2.5 border-b border-[#EEF0F4] py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-[#94A3B8]">
          <span>{t("services.colService")}</span><span>{t("services.colFreq")}</span><span>{t("services.colSetting")}</span><span>{t("services.colProvider")}</span><span>{t("services.colDelivered")}</span>
        </div>
        {iep.services.map((x) => (
          <div key={x.id} className="grid grid-cols-[1.4fr_1fr_1fr_1fr_0.8fr] items-center gap-2.5 border-b border-[#F4F5F8] py-3 text-[13px] last:border-0">
            <span className="font-bold text-[#1E293B]">{x.name}</span>
            <span className="text-[#64748B]">{x.freq}</span>
            <span className="text-[#64748B]">{x.setting}</span>
            <span className="text-[#64748B]">{x.provider}</span>
            <span><span className={cn("rounded-pill px-2.5 py-[3px] text-[11px] font-extrabold", x.deliveredPct >= 90 ? "bg-[#ECFDF5] text-emerald-600" : "bg-[#FEF7E6] text-[#B45309]")}>{x.deliveredPct}%</span></span>
          </div>
        ))}
      </Card>
    </>
  );
}

/* ============================ tab: MEETINGS + PWN ============================ */
const MTAG: Record<string, string> = {
  upcoming: "text-[#6D28D9] bg-[#F3EEFE]", complete: "text-emerald-700 bg-[#ECFDF5]", archived: "text-[#64748B] bg-[#F1F5F9]",
};
function MeetingsTab({ iep }: { iep: LivingIEPData }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const [scheduling, setScheduling] = React.useState(false);
  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <div className="mb-3.5 flex items-center justify-between">
          <div className="font-heading text-base font-bold text-[#0F172A]">{t("meetings.title")}</div>
          {!readOnly && <button type="button" onClick={() => setScheduling(true)} className="rounded-[10px] bg-gradient-primary px-[15px] py-2.5 text-[12.5px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("meetings.schedule")}</button>}
        </div>
        {iep.meetings.map((m) => (
          <div key={m.id} className="flex gap-3.5 border-b border-[#F4F5F8] py-3.5 last:border-0">
            <div className="w-[46px] shrink-0 text-center">
              <div className="text-[10px] font-extrabold text-[#94A3B8]">{m.mon}</div>
              <div className="font-heading text-[19px] font-bold text-[#1E293B]">{m.day}</div>
            </div>
            <div className="flex-1">
              <div className="text-[13.5px] font-extrabold text-[#1E293B]">{m.title}</div>
              <div className="text-[12.5px] text-[#94A3B8]">{m.detail}</div>
            </div>
            <span className={cn("self-center whitespace-nowrap rounded-pill px-2.5 py-1 text-[11px] font-extrabold", MTAG[m.tagKind])}>{m.tag}</span>
          </div>
        ))}
      </Card>
      <div className="flex flex-col gap-3.5">
        {!readOnly && (
          <Card>
            <CardTitle>{t("meetings.pwnTitle")}</CardTitle>
            <p className="-mt-1.5 mb-3 text-[12.5px] leading-relaxed text-[#64748B]">{t("meetings.pwnBody")}</p>
            <button type="button" onClick={() => { void api.generatePwn(iep.learnerId); toast(t("toast.pwnGenerated"), { tone: "success" }); }} className="w-full rounded-[10px] border border-[#DDD6FE] bg-white py-2.5 text-[12.5px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("meetings.pwnCta")}</button>
          </Card>
        )}
        <Card>
          <CardTitle>{t("meetings.complianceTitle")}</CardTitle>
          <div className="flex flex-col gap-2.5 text-[12.5px]">
            <Compliance ok label={t("meetings.c1")} />
            <Compliance ok label={t("meetings.c2")} />
            <Compliance label={t("meetings.c3")} />
          </div>
        </Card>
      </div>

      <Modal open={scheduling} onClose={() => setScheduling(false)} title={t("meetings.schedule")}
        footer={<button type="button" onClick={() => { toast(t("toast.scheduled"), { tone: "success" }); setScheduling(false); }} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple">{t("meetings.schedule")}</button>}>
        <div className="flex flex-col gap-3">
          <input className="w-full rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          <input type="date" className="w-full rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        </div>
      </Modal>
    </div>
  );
}
function Compliance({ ok, label }: { ok?: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn("grid size-[18px] shrink-0 place-items-center rounded-full text-[10px] font-extrabold", ok ? "bg-[#ECFDF5] text-emerald-600" : "bg-[#FEF7E6] text-[#B45309]")}>
        {ok ? <Check className="size-3" strokeWidth={3} aria-hidden /> : "!"}
      </span>
      <span className="text-[#475569]">{label}</span>
    </div>
  );
}

/* ============================ tab: SIGNATURES ============================ */
function SignTab({ iep }: { iep: LivingIEPData }) {
  const t = useTranslations("iep");
  const signedCount = iep.signers.filter((s) => s.signed).length;
  return (
    <div className="max-w-[760px]">
      <Card className="mb-4">
        <div className="mb-1.5 flex items-center justify-between">
          <div className="font-heading text-[17px] font-bold text-[#0F172A]">{t("sign.title")}</div>
          <span className="rounded-pill bg-[#FEF7E6] px-2.5 py-1 text-[11px] font-extrabold text-[#B45309]">{t("sign.count", { signed: signedCount, total: iep.signers.length })}</span>
        </div>
        <p className="mb-4 text-[13px] text-[#94A3B8]">{t("sign.body")}</p>
        {iep.signers.map((s) => <SignerRow key={s.id} s={s} iepId={iep.learnerId} />)}
      </Card>
      <div className="flex items-center gap-3 rounded-[14px] border border-[#DBEAFE] bg-[#EFF6FF] px-[18px] py-[15px]">
        <Lock className="size-5 shrink-0 text-[#2563EB]" aria-hidden />
        <div className="text-[12.5px] leading-relaxed text-[#1E40AF]">{t("sign.legal", { langs: iep.signLangs })}</div>
      </div>
    </div>
  );
}
function SignerRow({ s, iepId }: { s: IEPSigner; iepId: string }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const [requested, setRequested] = React.useState(false);
  return (
    <div className="mb-2.5 flex items-center gap-3.5 rounded-[13px] border border-[#F1F5F9] px-4 py-3.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: s.avatarColor }}>{s.initials}</span>
      <div className="flex-1">
        <div className="text-[13.5px] font-extrabold text-[#1E293B]">{s.name}</div>
        <div className="text-xs text-[#94A3B8]">{s.role}</div>
      </div>
      {s.signed ? (
        <div className="text-right">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-600"><Check className="size-3.5" strokeWidth={2.4} aria-hidden /> {t("sign.signed")}</div>
          <div className="text-[11px] text-[#94A3B8]">{s.date}</div>
        </div>
      ) : readOnly ? (
        <span className="rounded-pill bg-[#FEF7E6] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#B45309]">{t("sign.pending")}</span>
      ) : (
        <button type="button" disabled={requested} onClick={() => { setRequested(true); void api.requestSignature(iepId, s.id); toast(t("toast.sigRequested"), { tone: "success" }); }}
          className={cn("rounded-[9px] px-4 py-2 text-[12.5px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", requested ? "bg-emerald-500" : "bg-primary hover:bg-primary-dark")}>
          {requested ? t("sign.requested") : t("sign.request")}
        </button>
      )}
    </div>
  );
}

/* ============================ shared bits ============================ */
function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]", className)}>{children}</div>;
}
function CardTitle({ children }: { children: React.ReactNode }) {
  return <div className="mb-3 font-heading text-[15px] font-bold text-[#0F172A]">{children}</div>;
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><span className="text-[#64748B]">{k}</span><span className="font-bold text-[#1E293B]">{v}</span></div>;
}
function MiniBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="rounded-[9px] border border-[#EEF0F4] bg-[#F8FAFC] px-3.5 py-2 text-[12.5px] font-extrabold text-[#475569] hover:bg-[#F1F5F9]">{label}</button>;
}
function Kpi({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-4">
      <div className="text-xs font-extrabold text-[#94A3B8]">{label}</div>
      <div className={cn("mt-0.5 font-heading text-2xl font-bold", color)}>{value}</div>
    </div>
  );
}
function Ring({ pct }: { pct: number }) {
  const C = 2 * Math.PI * 24;
  return (
    <div className="relative size-14 shrink-0">
      <svg width="56" height="56" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r="24" fill="none" stroke="#F1F5F9" strokeWidth="7" />
        <circle cx="28" cy="28" r="24" fill="none" stroke="#10B981" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} transform="rotate(-90 28 28)" />
      </svg>
      <div className="absolute inset-0 grid place-items-center font-heading text-[15px] font-bold text-[#0F172A]">{pct}%</div>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  ChevronLeft, Download, PenLine, Brain, Check, TrendingUp, Plus, Search, X,
  BookOpen, Calculator, MessageCircle, Heart, AlertTriangle, ShieldCheck, Lock, ClipboardCheck,
} from "lucide-react";
import * as api from "@/lib/api";
import type { IepGateCheck, IepTeamMemberState } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { apiUrl } from "@/lib/api/wire/base";
import { useFocusTrap, focusTrapDialogProps } from "@/lib/a11y/useFocusTrap";
import { useLearnerReadingPrefs } from "@/hooks/useLearnerReadingPrefs";
import type {
  LivingIEP as LivingIEPData, IEPPlaafpArea, IEPGoalDetail,
  IEPAccommodation, IEPSigner, GoalBankItem, IEPPlaafpIcon,
} from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { LifecyclePill, PRE_DRAFT_STATES } from "./lifecycle";
import { ActivationPanel } from "./ActivationPanel";
import { TeamReviewTab } from "./TeamReviewTab";
import { VersionsTab } from "./VersionsTab";
import { SectionComments } from "./SectionComments";

const TABS = ["plaafp", "goals", "accom", "services", "meetings", "team", "versions", "sign"] as const;
type Tab = (typeof TABS)[number];
// The ADR 0010 tabs are new vocabulary with no legacy message keys — literal
// labels, like the codebase's other post-i18n staff surfaces.
const NEW_TAB_LABELS: Partial<Record<Tab, string>> = { team: "Team review", versions: "Versions" };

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
// A reload of the whole IEP record (used after any persisting mutation so the UI reflects the DB).
const ReloadCtx = React.createContext<() => void>(() => {});
const useReload = () => React.useContext(ReloadCtx);

export function LivingIEP({
  learnerId,
  backHref = "/teacher/iep",
  readOnly = false,
  currentUserId,
}: {
  learnerId: string;
  backHref?: string;
  readOnly?: boolean;
  /** The signed-in person id — signatures are personal legal acts, so the Sign affordance renders only on the caller's own row. */
  currentUserId?: string;
}) {
  const t = useTranslations("iep");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const r = useResult(() => api.getLivingIep(learnerId), [learnerId]);
  // ADR 0010: lifecycle state + current version + server-computed approval
  // chain, and the activation-gate report (also feeds the meetings compliance
  // card — never hardcoded).
  const team = useResult(() => api.getIepTeam(learnerId), [learnerId]);
  const gate = useResult(() => api.getActivationGate(learnerId), [learnerId]);
  // Stamp the learner's persisted reading preferences (dyslexia-friendly font,
  // larger text, looser spacing) — sourced from the shared accessibility
  // contract — onto the IEP shell so the record renders the way the learner
  // reads everywhere else.
  const readingPrefVars = useLearnerReadingPrefs(learnerId);
  const [tab, setTab] = React.useState<Tab>("plaafp");
  const [amending, setAmending] = React.useState(false);
  const [amendText, setAmendText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  // Persisting mutations refresh the record AND the lifecycle/gate read models.
  const reloadAll = React.useCallback(() => {
    r.reload(); team.reload(); gate.reload();
  }, [r.reload, team.reload, gate.reload]); // eslint-disable-line react-hooks/exhaustive-deps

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
  // Lifecycle truth comes from the ADR 0010 read model; the legacy 3-value
  // status is only a fallback while it loads. Unknown states render verbatim —
  // never coerced to Active.
  const lifecycleState = (team.status === "success" ? team.data?.lifecycleState : undefined) ?? iep.status;
  const versionId = (team.status === "success" ? team.data?.currentVersionId : undefined) || null;
  const approval = team.status === "success" ? (team.data?.approval ?? null) : null;
  const gateReport = gate.status === "success" ? (gate.data ?? null) : null;

  const onExport = async () => {
    const res = await api.exportIep(iep.learnerId);
    if (res.status === "success" && res.data?.url) {
      window.open(apiUrl(res.data.url), "_blank", "noopener");
      toast(t("toast.exported"), { tone: "success" });
    } else {
      toast(t("toast.saveError"), { tone: "error" });
    }
  };

  const onAmend = async () => {
    const summary = amendText.trim();
    if (!summary) return;
    setBusy(true);
    const res = await api.amendIep(iep.learnerId, summary);
    setBusy(false);
    if (res.status === "success") {
      toast(t("toast.amendStarted"), { tone: "success" });
      setAmending(false); setAmendText("");
      reloadAll();
    } else {
      toast(t("toast.saveError"), { tone: "error" });
    }
  };

  return (
    <ReadOnlyCtx.Provider value={readOnly}>
    <ReloadCtx.Provider value={reloadAll}>
    <div className="-mx-5 -my-7 min-h-screen bg-[#F7F8FB] sm:-mx-6 sm:-my-8" style={readingPrefVars as React.CSSProperties}>
      {/* ===== header ===== */}
      <header className="border-b border-[#ECECF3] bg-white">
        <div className="mx-auto max-w-[1280px] px-7 py-3.5">
          <Link href={backHref} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-extrabold text-slate-400 hover:text-slate-600">
            <ChevronLeft className="size-4" aria-hidden /> {t("back")}
          </Link>
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid size-[54px] shrink-0 place-items-center rounded-full font-heading text-lg font-bold text-white" style={{ background: iep.avatarColor }}>{iep.initials}</span>
            <div className="min-w-[200px] flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-bold text-slate-900">{iep.learnerName} · {t("iepSuffix")}</h1>
                <LifecyclePill state={lifecycleState} />
                <span className="rounded-pill bg-[#FEF7E6] px-2.5 py-[3px] text-[11px] font-extrabold text-[#B45309]">{t("reviewBadge", { n: iep.reviewInDays })}</span>
                {readOnly && <span className="inline-flex items-center gap-1 rounded-pill bg-slate-100 px-2.5 py-[3px] text-[11px] font-extrabold text-slate-500"><Lock className="size-3" aria-hidden /> {t("readOnly")}</span>}
              </div>
              <p className="mt-0.5 text-[13px] text-slate-400">{t("subtitle", { grade: iep.grade, cm: iep.caseManager, date: iep.nextReview })}</p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link href={`/learners/${iep.learnerId}/progress`} className="inline-flex items-center gap-1.5 rounded-[11px] border border-slate-200 bg-white px-4 py-2.5 text-[13px] font-extrabold text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                <TrendingUp className="size-[15px]" aria-hidden /> {t("progressLink")}
              </Link>
              <button type="button" onClick={() => void onExport()} className="inline-flex items-center gap-1.5 rounded-[11px] border border-slate-200 bg-white px-4 py-2.5 text-[13px] font-extrabold text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                <Download className="size-[15px]" aria-hidden /> {t("exportPdf")}
              </button>
              {PRE_DRAFT_STATES.has(lifecycleState) && (
                <Link href={`/learners/${iep.learnerId}/iep/readiness`} className="inline-flex items-center gap-1.5 rounded-[11px] border-[1.5px] border-violet-200 bg-white px-4 py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                  <ClipboardCheck className="size-[15px]" aria-hidden /> Readiness &amp; generation
                </Link>
              )}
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
                  tab === id ? "bg-primary text-white" : "text-slate-500 hover:bg-slate-100")}>
                {NEW_TAB_LABELS[id] ?? t(`tabs.${id}`)}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-7 pb-16 pt-6">
        <LivingBanner iep={iep} onDiscuss={() => setTab("meetings")} />
        {tab === "plaafp" && <PlaafpTab iep={iep} versionId={versionId} />}
        {tab === "goals" && <GoalsTab iep={iep} versionId={versionId} />}
        {tab === "accom" && <AccomTab iep={iep} versionId={versionId} />}
        {tab === "services" && <ServicesTab iep={iep} versionId={versionId} />}
        {tab === "meetings" && <MeetingsTab iep={iep} gateChecks={gateReport?.checks} />}
        {tab === "team" && (
          team.status === "loading" ? <Loading label={tc("states.loading")} />
          : team.status === "error" ? <ErrorState title={t("states.errorTitle")} onRetry={team.reload} retryLabel={tc("actions.tryAgain")} />
          : <TeamReviewTab learnerId={iep.learnerId} versionId={versionId} approval={approval} readOnly={readOnly} onChanged={reloadAll} />
        )}
        {tab === "versions" && <VersionsTab learnerId={iep.learnerId} />}
        {tab === "sign" && (
          <SignTab iep={iep} currentUserId={currentUserId} teamMembers={approval?.members}
            activation={!readOnly && (
              <ActivationPanel learnerId={iep.learnerId} gate={gateReport} loading={gate.status === "loading"} onActivated={reloadAll} />
            )} />
        )}
      </main>

      <Modal open={amending} onClose={() => setAmending(false)} title={t("amend")}
        footer={<button type="button" disabled={busy || !amendText.trim()} onClick={() => void onAmend()} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">{t("amend")}</button>}>
        <textarea rows={4} value={amendText} onChange={(e) => setAmendText(e.target.value)} placeholder={t("meetings.pwnBody")} className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
      </Modal>
    </div>
    </ReloadCtx.Provider>
    </ReadOnlyCtx.Provider>
  );
}

/* ============================ living banner + agreement ============================ */
function LivingBanner({ iep, onDiscuss }: { iep: LivingIEPData; onDiscuss: () => void }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const reload = useReload();
  const proposal = iep.proposal;
  const [agreed, setAgreed] = React.useState(proposal?.agreed ?? 0);
  const [done, setDone] = React.useState(proposal?.status === "agreed");

  const onAgree = async () => {
    if (!proposal) return;
    const res = await api.agreeProposal(iep.learnerId, proposal.id);
    void api.auditLog({ action: "agree_proposal", subjectId: iep.learnerId, resource: `iep/proposal/${proposal.id}` });
    if (res.status === "success" && res.data) {
      setAgreed(res.data.agreed);
      if (res.data.applied || res.data.status === "agreed" || res.data.agreed >= proposal.needed) { setDone(true); reload(); }
    }
  };

  return (
    <div className="mb-5 rounded-[18px] border border-[#E4DDF4] bg-[linear-gradient(120deg,var(--brand-wash),#EAF7F4)] px-[22px] py-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="relative grid size-11 shrink-0 place-items-center rounded-[13px] bg-white shadow-[0_4px_12px_rgb(var(--brand-600-rgb)/0.12)]">
            <Brain className="size-[22px] text-primary" aria-hidden />
            <span className="absolute -right-1 -top-1 size-[13px] rounded-full border-2 border-white bg-emerald-500" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="font-heading text-[17px] font-bold text-[var(--learner-warm-ink)]">{t("banner.title")}</div>
              <span className="inline-flex items-center gap-1.5 rounded-pill bg-[#ECFDF5] px-2.5 py-[3px] text-[11px] font-extrabold text-emerald-600">
                <span className="size-[7px] rounded-full bg-emerald-500" /> {t("banner.live")}
              </span>
            </div>
            <p className="mt-1 max-w-[560px] text-[13px] leading-relaxed text-[#6B6256]">{t("banner.body", { name: iep.learnerName.split(" ")[0] })}</p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">{t("banner.lastUpdate")}</div>
          <div className="text-[13px] font-extrabold text-slate-900">{iep.lastAutoUpdate.at}</div>
          <div className="text-[11.5px] text-slate-400">{t("banner.from", { source: iep.lastAutoUpdate.source })}</div>
        </div>
      </div>

      {proposal && !done && (
        <div className="mt-4 flex flex-wrap items-center gap-3.5 rounded-[14px] border border-[#E4DDF4] bg-white px-[17px] py-[15px]">
          <span className="grid size-[34px] shrink-0 place-items-center rounded-[10px] bg-brand-wash"><TrendingUp className="size-[17px] text-primary" aria-hidden /></span>
          <div className="min-w-[240px] flex-1">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-primary">{t("proposal.eyebrow")}</div>
            <div className="mt-0.5 text-[13.5px] font-bold text-slate-800">{proposal.title}</div>
            <div className="mt-0.5 text-[12px] text-slate-400">{proposal.rationale}</div>
          </div>
          {readOnly ? (
            <span className="text-[11.5px] font-bold text-slate-500">{t("proposal.agreeCount", { n: agreed, m: proposal.needed })}</span>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-[11.5px] font-bold text-slate-500">{t("proposal.agreeCount", { n: agreed, m: proposal.needed })}</span>
              <button type="button" onClick={() => void onAgree()} className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-primary px-4 py-2.5 text-[12.5px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                <Check className="size-3.5" strokeWidth={2.6} aria-hidden /> {t("proposal.agree")}
              </button>
              <button type="button" onClick={() => { onDiscuss(); toast(t("tabs.meetings")); }} className="rounded-[10px] border border-slate-200 bg-white px-[15px] py-2.5 text-[12.5px] font-extrabold text-slate-600 hover:bg-slate-50">{t("proposal.discuss")}</button>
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
function PlaafpTab({ iep, versionId }: { iep: LivingIEPData; versionId: string | null }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const reload = useReload();
  const [editing, setEditing] = React.useState<IEPPlaafpArea | null>(null);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const openEdit = (p: IEPPlaafpArea) => { setEditing(p); setText(p.text); };
  const onSave = async () => {
    if (!editing || !text.trim()) return;
    setBusy(true);
    const res = await api.editIepPlaafp(iep.learnerId, editing.id, text);
    setBusy(false);
    if (res.status === "success") { toast(t("toast.plaafpSaved"), { tone: "success" }); setEditing(null); reload(); }
    else toast(t("toast.saveError"), { tone: "error" });
  };

  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-3.5">
        <div className="flex gap-3 rounded-[16px] border border-[#E0E7FF] bg-[#EEF2FF] px-[18px] py-4">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#4F46E5]" aria-hidden />
          <p className="text-[13px] leading-relaxed text-[#3730A3]">{t("plaafp.banner")}</p>
        </div>
        {iep.plaafp.map((p) => <PlaafpCard key={p.id} p={p} onEdit={() => openEdit(p)} />)}
        <SectionComments learnerId={iep.learnerId} versionId={versionId} sectionKey="plaafp" readOnly={readOnly} onRecordChanged={reload} />
      </div>
      <div className="flex flex-col gap-3.5 lg:sticky lg:top-[150px]">
        <Card>
          <CardTitle>{t("plaafp.completeness")}</CardTitle>
          <div className="flex items-center gap-3">
            <Ring pct={iep.completeness.pct} />
            <div className="text-[12.5px] leading-relaxed text-slate-500">{t("plaafp.completenessNote", { complete: iep.completeness.complete, total: iep.completeness.total })}</div>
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
        footer={<button type="button" disabled={busy || !text.trim()} onClick={() => void onSave()} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">{t("plaafp.edit")}</button>}>
        {editing && (
          <div className="flex flex-col gap-2">
            <div className="font-heading text-[15px] font-bold text-ink">{editing.area}</div>
            <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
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
        <div className="flex items-center gap-2.5 font-heading text-[15px] font-bold text-slate-900">
          <span className="grid size-[30px] place-items-center rounded-[9px] bg-brand-wash"><Icon className="size-4 text-primary" /></span>{p.area}
        </div>
        {!readOnly && <button type="button" onClick={onEdit} className="text-xs font-extrabold text-primary hover:underline">{t("plaafp.edit")}</button>}
      </div>
      <p className="mb-3 text-[13.5px] leading-relaxed text-slate-600">{p.text}</p>
      <div className="flex flex-wrap gap-1.5">
        {p.evidence.map((e) => (
          <span key={e} className="inline-flex items-center gap-1.5 rounded-[7px] bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold text-slate-600">
            <Check className="size-[11px] text-primary" strokeWidth={2.5} aria-hidden />{e}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ============================ tab: GOALS + bank drawer ============================ */
function GoalsTab({ iep, versionId }: { iep: LivingIEPData; versionId: string | null }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const reload = useReload();
  const [bankOpen, setBankOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // A blank measurable-goal scaffold the teacher edits afterwards. Honest
  // labelling: this is a static template, NOT an AI suggestion.
  const addFromTemplate = async () => {
    const first = iep.learnerName.split(" ")[0];
    setBusy(true);
    const res = await api.addIepGoal(iep.learnerId, {
      domain: "General",
      standard: "Template",
      text: `Given targeted support, ${first} will make measurable progress toward this goal, demonstrating mastery across 3 of 4 consecutive probes.`,
    });
    setBusy(false);
    if (res.status === "success") { toast(t("toast.goalAdded"), { tone: "success" }); reload(); }
    else toast(t("toast.saveError"), { tone: "error" });
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="font-heading text-lg font-bold text-slate-900">{t("goals.title")}</div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2.5">
            <button type="button" disabled={busy} onClick={() => void addFromTemplate()} className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              <Plus className="size-[15px]" aria-hidden /> Add goal from template
            </button>
            <button type="button" onClick={() => setBankOpen(true)} className="inline-flex items-center gap-1.5 rounded-[11px] border-[1.5px] border-violet-200 bg-white px-4 py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              <Plus className="size-[15px]" aria-hidden /> {t("goals.addFromBank")}
            </button>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3">
        {iep.goals.map((g) => <GoalCard key={g.id} g={g} learnerId={iep.learnerId} versionId={versionId} />)}
      </div>
      <SectionComments learnerId={iep.learnerId} versionId={versionId} sectionKey="goals" readOnly={readOnly} onRecordChanged={reload} />
      {bankOpen && <GoalBankDrawer learnerId={iep.learnerId} onClose={() => setBankOpen(false)} onAdded={reload} />}
    </>
  );
}
function GoalCard({ g, learnerId, versionId }: { g: IEPGoalDetail; learnerId: string; versionId: string | null }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const reload = useReload();
  const tint = GOAL_TINT[g.statusKind];
  const [logging, setLogging] = React.useState(false);
  const [viewingObj, setViewingObj] = React.useState(false);
  const [reporting, setReporting] = React.useState(false);
  const [suggesting, setSuggesting] = React.useState(false);
  const [score, setScore] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const onLog = async () => {
    const value = Number(score);
    if (score.trim() === "" || Number.isNaN(value)) return;
    setBusy(true);
    const res = await api.logIepGoalProgress(learnerId, g.id, value, note);
    setBusy(false);
    if (res.status === "success") { toast(t("toast.logged"), { tone: "success" }); setLogging(false); setScore(""); setNote(""); reload(); }
    else toast(t("toast.saveError"), { tone: "error" });
  };

  return (
    <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="rounded-[7px] bg-brand-wash px-2.5 py-[3px] text-[11px] font-extrabold text-violet-700">{g.domain}</span>
            <span className="rounded-[7px] bg-[#E6F7F4] px-2.5 py-[3px] text-[11px] font-extrabold text-[#0D7E72]">{g.standard}</span>
            <span className={cn("rounded-[7px] px-2.5 py-[3px] text-[11px] font-extrabold", STATUS_BADGE[g.statusKind])}>{g.status}</span>
          </div>
          <div className="text-[14.5px] font-bold leading-relaxed text-slate-800">{g.text}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-heading text-2xl font-bold" style={{ color: tint }}>{g.pct}%</div>
          <div className="text-[11px] text-slate-400">{t("goals.toMastery")}</div>
        </div>
      </div>
      <div className="mb-3 h-2 overflow-hidden rounded-pill bg-slate-100">
        <div className="h-full rounded-pill" style={{ width: `${g.pct}%`, background: tint }} />
      </div>
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
        <span><b className="text-slate-800">{t("goals.baseline")}:</b> {g.baseline}</span>
        <span><b className="text-slate-800">{t("goals.target")}:</b> {g.target}</span>
        <span><b className="text-slate-800">{t("goals.measure")}:</b> {g.measure}</span>
        <span><b className="text-slate-800">{t("goals.probes")}:</b> {g.probes}</span>
      </div>
      {!readOnly && (
        <div className="mt-3.5 flex flex-wrap gap-2">
          <MiniBtn label={t("goals.logProgress")} onClick={() => setLogging(true)} />
          <MiniBtn label={t("goals.viewObjectives", { n: g.objectives })} onClick={() => setViewingObj(true)} />
          <MiniBtn label={t("goals.progressReport")} onClick={() => setReporting(true)} />
          {versionId && <MiniBtn label="Suggest edit" onClick={() => setSuggesting(true)} />}
        </div>
      )}
      {suggesting && versionId && (
        <SuggestGoalEditModal g={g} learnerId={learnerId} versionId={versionId} onClose={() => setSuggesting(false)} />
      )}
      <Modal open={logging} onClose={() => setLogging(false)} title={t("goals.logProgress")}
        footer={<button type="button" disabled={busy || score.trim() === ""} onClick={() => void onLog()} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">{t("goals.logProgress")}</button>}>
        <div className="flex flex-col gap-3">
          <label className="block"><span className="mb-1 block text-xs font-bold text-muted-faint">{t("goals.measure")}</span><input type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} className="w-full rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" /></label>
          <label className="block"><span className="mb-1 block text-xs font-bold text-muted-faint">{t("goals.logNote")}</span><input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" /></label>
        </div>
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
/** Structured-field suggested edit (ADR 0010): posts a typed set_goal_field
 *  patch as a suggest_edit comment — a reviewer accepts it into a NEW immutable
 *  version; nothing changes until then. */
const SUGGESTABLE_GOAL_FIELDS = [
  { field: "target", label: "Target" },
  { field: "text", label: "Goal text" },
  { field: "baseline", label: "Baseline" },
  { field: "measure", label: "Measure" },
  { field: "criteria", label: "Criteria" },
] as const;
type SuggestableGoalField = (typeof SUGGESTABLE_GOAL_FIELDS)[number]["field"];

function SuggestGoalEditModal({ g, learnerId, versionId, onClose }: { g: IEPGoalDetail; learnerId: string; versionId: string; onClose: () => void }) {
  const { toast } = useToast();
  const reload = useReload();
  const [field, setField] = React.useState<SuggestableGoalField>("target");
  const [to, setTo] = React.useState("");
  const [why, setWhy] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  // The current live value doubles as the patch's optimistic `from` — the
  // criteria field is not part of the goal read model, so it carries no `from`.
  const currentOf: Partial<Record<SuggestableGoalField, string>> = {
    text: g.text, baseline: g.baseline, target: g.target, measure: g.measure,
  };
  const current = currentOf[field];

  const submit = async () => {
    if (!to.trim() || !why.trim()) return;
    setBusy(true);
    const res = await api.addIepComment(learnerId, {
      versionId,
      sectionKey: "goals",
      itemRef: g.id,
      kind: "suggest_edit",
      body: why.trim(),
      suggestedPatch: [{ op: "set_goal_field", goalId: g.id, field, ...(current !== undefined ? { from: current } : {}), to: to.trim() }],
    });
    setBusy(false);
    if (res.status === "success") { toast("Suggested edit posted for review.", { tone: "success" }); onClose(); reload(); }
    else toast(res.error?.message ?? "The suggestion could not be posted.", { tone: "error" });
  };

  return (
    <Modal open onClose={onClose} title="Suggest an edit"
      description={`${g.domain} · ${g.standard} — the change applies only when a reviewer accepts it as a new version.`}
      footer={
        <button type="button" disabled={busy || !to.trim() || !why.trim()} onClick={() => void submit()}
          className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">
          Post suggested edit
        </button>
      }>
      <div className="flex flex-col gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-faint">Field</span>
          <select value={field} onChange={(e) => { setField(e.target.value as SuggestableGoalField); setTo(""); }}
            className="h-11 w-full rounded-[10px] border border-subtle bg-surface px-3 text-[13px] font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {SUGGESTABLE_GOAL_FIELDS.map((f) => <option key={f.field} value={f.field}>{f.label}</option>)}
          </select>
        </label>
        {current !== undefined && (
          <div className="rounded-[10px] bg-slate-50 px-3 py-2 text-[12.5px] text-slate-500">
            <b className="text-slate-800">Current:</b> {current || "—"}
          </div>
        )}
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-faint">Proposed value</span>
          <textarea rows={2} value={to} onChange={(e) => setTo(e.target.value)}
            className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-faint">Why (shared with the team)</span>
          <textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)}
            className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        </label>
      </div>
    </Modal>
  );
}

function GoalBankDrawer({ learnerId, onClose, onAdded }: { learnerId: string; onClose: () => void; onAdded: () => void }) {
  const t = useTranslations("iep");
  const tc = useTranslations("common");
  const { toast } = useToast();
  // Real server-side search: the input drives listGoalBank(query) (debounced).
  const [query, setQuery] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const bank = useResult(() => api.listGoalBank(debounced || undefined), [debounced]);
  const [added, setAdded] = React.useState<Set<string>>(new Set());
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const add = async (b: GoalBankItem) => {
    setBusyId(b.id);
    const res = await api.addIepGoal(learnerId, { domain: b.domain, standard: b.standard, text: b.text, goalBankId: b.id });
    setBusyId(null);
    if (res.status === "success") {
      setAdded((prev) => new Set(prev).add(b.id));
      void api.auditLog({ action: "add_goal", subjectId: learnerId, resource: `goalbank/${b.id}` });
      toast(t("toast.goalAdded"), { tone: "success" });
      onAdded();
    } else toast(t("toast.saveError"), { tone: "error" });
  };
  // Focus trap: focus moves into the drawer on open, cycles within it, Escape
  // closes it, and focus is restored to the trigger on close. Paired with
  // aria-modal so assistive tech treats the rest of the page as inert.
  const drawerRef = useFocusTrap<HTMLDivElement>({ active: true, onClose });
  return (
    <>
      <button type="button" aria-label={t("goals.close")} onClick={onClose} className="fixed inset-0 z-50 bg-slate-900/40" />
      <div ref={drawerRef} {...focusTrapDialogProps(t("goals.bankTitle"))} className="fixed inset-y-0 right-0 z-[51] flex w-[480px] max-w-full flex-col bg-white shadow-[-20px_0_50px_rgba(15,23,42,0.18)]">
        <div className="border-b border-[#EEF0F4] px-6 py-[22px]">
          <div className="flex items-center justify-between">
            <div className="font-heading text-lg font-bold text-slate-900">{t("goals.bankTitle")}</div>
            <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-[9px] bg-slate-100 text-slate-500 hover:bg-slate-200"><X className="size-4" aria-hidden /></button>
          </div>
          <label className="mt-3 flex items-center gap-2 rounded-[11px] border border-[#EEF0F4] bg-slate-50 px-3 py-2.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
            <Search className="size-[15px] shrink-0 text-slate-400" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={t("goals.bankSearch")} aria-label={t("goals.bankSearch")}
              className="w-full bg-transparent text-[13px] text-slate-800 outline-none placeholder:text-slate-400" />
          </label>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {bank.status === "loading" && <Loading label={tc("states.loading")} />}
          {bank.status === "error" && <ErrorState title={tc("states.errorTitle")} onRetry={bank.reload} retryLabel={tc("actions.tryAgain")} />}
          {bank.status === "success" && (
            <div className="flex flex-col gap-2.5">
              {bank.data!.map((b) => (
                <div key={b.id} className="rounded-[13px] border border-[#EEF0F4] p-3.5">
                  <div className="mb-1.5 flex gap-1.5">
                    <span className="rounded-[6px] bg-brand-wash px-2 py-0.5 text-[10.5px] font-extrabold text-violet-700">{b.domain}</span>
                    <span className="rounded-[6px] bg-[#E6F7F4] px-2 py-0.5 text-[10.5px] font-extrabold text-[#0D7E72]">{b.standard}</span>
                  </div>
                  <div className="mb-2.5 text-[13px] leading-relaxed text-slate-800">{b.text}</div>
                  <button type="button" disabled={added.has(b.id) || busyId === b.id} onClick={() => void add(b)} className={cn("rounded-[9px] px-3.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-70", added.has(b.id) ? "bg-emerald-500" : "bg-primary hover:bg-primary-dark")}>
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
function AccomTab({ iep, versionId }: { iep: LivingIEPData; versionId: string | null }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const reload = useReload();
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const add = async () => {
    const value = name.trim();
    if (!value) return;
    setBusy(true);
    const res = await api.addIepAccommodation(iep.learnerId, { name: value, detail: t("accom.addDetail") });
    setBusy(false);
    if (res.status === "success") { setName(""); toast(t("toast.accomAdded"), { tone: "success" }); reload(); }
    else toast(t("toast.saveError"), { tone: "error" });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t("accom.title")}</CardTitle>
        <p className="-mt-2 mb-3.5 text-[12.5px] text-slate-400">{t("accom.subtitle", { name: iep.learnerName.split(" ")[0] })}</p>
        <div>{iep.accommodations.map((a) => <AccomRow key={a.id} a={a} learnerId={iep.learnerId} />)}</div>
        {!readOnly && (
          <div className="mt-3.5 flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void add(); }}
              placeholder={t("accom.placeholder")}
              aria-label={t("accom.add")}
              className="h-[42px] flex-1 rounded-[11px] border-[1.5px] border-slate-200 bg-white px-3.5 text-[13.5px] text-slate-800 outline-none placeholder:text-slate-400 focus:border-primary focus:ring-4 focus:ring-primary/15"
            />
            <button type="button" onClick={() => void add()} disabled={!name.trim() || busy} className="inline-flex shrink-0 items-center gap-1.5 rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              <Plus className="size-[15px]" aria-hidden /> {t("accom.add")}
            </button>
          </div>
        )}
      </Card>
      <div className="flex flex-col gap-4">
        <Card>
          <CardTitle>{t("accom.modifications")}</CardTitle>
          <p className="-mt-2 mb-3.5 text-[12.5px] text-slate-400">{t("accom.modSubtitle")}</p>
          <div className="flex flex-col gap-2.5">
            {iep.modifications.map((m) => (
              <div key={m} className="flex items-center gap-2.5 text-[13.5px] font-semibold text-slate-800">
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
      <div className="lg:col-span-2">
        <SectionComments learnerId={iep.learnerId} versionId={versionId} sectionKey="accommodations" readOnly={readOnly} onRecordChanged={reload} />
      </div>
    </div>
  );
}
function AccomRow({ a, learnerId }: { a: IEPAccommodation; learnerId: string }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const reload = useReload();
  const [on, setOn] = React.useState(a.enabled);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { setOn(a.enabled); }, [a.enabled]);

  const toggle = async () => {
    const next = !on;
    setOn(next); // optimistic
    setBusy(true);
    const res = await api.toggleIepAccommodation(learnerId, a.id, next);
    setBusy(false);
    if (res.status === "success") { toast(t("toast.accomToggled"), { tone: "success" }); reload(); }
    else { setOn(!next); toast(t("toast.saveError"), { tone: "error" }); }
  };

  return (
    <div className="flex items-center gap-3 border-b border-[#F4F5F8] py-2.5 last:border-0">
      <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-brand-wash text-primary"><Check className="size-4" strokeWidth={2.4} aria-hidden /></span>
      <div className="flex-1">
        <div className="text-[13.5px] font-extrabold text-slate-800">{a.name}</div>
        <div className="text-xs text-slate-400">{a.detail}</div>
      </div>
      {readOnly ? (
        <span className={cn("rounded-pill px-2.5 py-0.5 text-[10.5px] font-extrabold", on ? "bg-[#ECFDF5] text-emerald-700" : "bg-slate-100 text-slate-500")}>{on ? t("on") : t("off")}</span>
      ) : (
        <button type="button" role="switch" aria-checked={on} aria-label={a.name} disabled={busy} onClick={() => void toggle()}
          className={cn("relative h-6 w-[42px] shrink-0 rounded-pill transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60", on ? "bg-primary" : "bg-slate-300")}>
          <span className={cn("absolute top-0.5 size-5 rounded-full bg-white transition-all", on ? "right-0.5" : "left-0.5")} />
        </button>
      )}
    </div>
  );
}

/* ============================ tab: SERVICES ============================ */
function ServicesTab({ iep, versionId }: { iep: LivingIEPData; versionId: string | null }) {
  const t = useTranslations("iep");
  const readOnly = useReadOnly();
  const reload = useReload();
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
        <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr_0.8fr] gap-2.5 border-b border-[#EEF0F4] py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-400">
          <span>{t("services.colService")}</span><span>{t("services.colFreq")}</span><span>{t("services.colSetting")}</span><span>{t("services.colProvider")}</span><span>{t("services.colDelivered")}</span>
        </div>
        {iep.services.map((x) => (
          <div key={x.id} className="grid grid-cols-[1.4fr_1fr_1fr_1fr_0.8fr] items-center gap-2.5 border-b border-[#F4F5F8] py-3 text-[13px] last:border-0">
            <span className="font-bold text-slate-800">{x.name}</span>
            <span className="text-slate-500">{x.freq}</span>
            <span className="text-slate-500">{x.setting}</span>
            <span className="text-slate-500">{x.provider}</span>
            <span><span className={cn("rounded-pill px-2.5 py-[3px] text-[11px] font-extrabold", x.deliveredPct >= 90 ? "bg-[#ECFDF5] text-emerald-600" : "bg-[#FEF7E6] text-[#B45309]")}>{x.deliveredPct}%</span></span>
          </div>
        ))}
      </Card>
      <SectionComments learnerId={iep.learnerId} versionId={versionId} sectionKey="services" readOnly={readOnly} onRecordChanged={reload} />
    </>
  );
}

/* ============================ tab: MEETINGS + PWN ============================ */
const MTAG: Record<string, string> = {
  upcoming: "text-violet-700 bg-brand-wash", complete: "text-emerald-700 bg-[#ECFDF5]", archived: "text-slate-500 bg-slate-100",
};
function MeetingsTab({ iep, gateChecks }: { iep: LivingIEPData; gateChecks: IepGateCheck[] | undefined }) {
  const t = useTranslations("iep");
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const reload = useReload();
  // Meeting-adjacent compliance derives from the REAL activation-gate report —
  // never a hardcoded checklist.
  const compliance = (gateChecks ?? []).filter((c) => ["meeting_recorded", "signatures_valid", "consent_recorded"].includes(c.key));
  const [scheduling, setScheduling] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [date, setDate] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const onSchedule = async () => {
    if (!title.trim() || !date) return;
    setBusy(true);
    const res = await api.scheduleIepMeeting(iep.learnerId, { title: title.trim(), scheduledFor: new Date(date).toISOString() });
    setBusy(false);
    if (res.status === "success") { toast(t("toast.scheduled"), { tone: "success" }); setScheduling(false); setTitle(""); setDate(""); reload(); }
    else toast(t("toast.saveError"), { tone: "error" });
  };

  const onPwn = async () => {
    const res = await api.generatePwn(iep.learnerId);
    if (res.status === "success") { toast(t("toast.pwnGenerated"), { tone: "success" }); reload(); }
    else toast(t("toast.saveError"), { tone: "error" });
  };

  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <div className="mb-3.5 flex items-center justify-between">
          <div className="font-heading text-base font-bold text-slate-900">{t("meetings.title")}</div>
          {!readOnly && <button type="button" onClick={() => setScheduling(true)} className="rounded-[10px] bg-gradient-primary px-[15px] py-2.5 text-[12.5px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("meetings.schedule")}</button>}
        </div>
        {iep.meetings.map((m) => (
          <div key={m.id} className="flex gap-3.5 border-b border-[#F4F5F8] py-3.5 last:border-0">
            <div className="w-[46px] shrink-0 text-center">
              <div className="text-[10px] font-extrabold text-slate-400">{m.mon}</div>
              <div className="font-heading text-[19px] font-bold text-slate-800">{m.day}</div>
            </div>
            <div className="flex-1">
              <div className="text-[13.5px] font-extrabold text-slate-800">{m.title}</div>
              <div className="text-[12.5px] text-slate-400">{m.detail}</div>
            </div>
            <span className={cn("self-center whitespace-nowrap rounded-pill px-2.5 py-1 text-[11px] font-extrabold", MTAG[m.tagKind])}>{m.tag}</span>
          </div>
        ))}
      </Card>
      <div className="flex flex-col gap-3.5">
        {!readOnly && (
          <Card>
            <CardTitle>{t("meetings.pwnTitle")}</CardTitle>
            <p className="-mt-1.5 mb-3 text-[12.5px] leading-relaxed text-slate-500">{t("meetings.pwnBody")}</p>
            <button type="button" onClick={() => void onPwn()} className="w-full rounded-[10px] border border-violet-200 bg-white py-2.5 text-[12.5px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("meetings.pwnCta")}</button>
          </Card>
        )}
        {compliance.length > 0 && (
          <Card>
            <CardTitle>{t("meetings.complianceTitle")}</CardTitle>
            <div className="flex flex-col gap-2.5 text-[12.5px]">
              {compliance.map((c) => <Compliance key={c.key} ok={c.passed} label={c.label} detail={c.detail} />)}
            </div>
          </Card>
        )}
      </div>

      <Modal open={scheduling} onClose={() => setScheduling(false)} title={t("meetings.schedule")}
        footer={<button type="button" disabled={busy || !title.trim() || !date} onClick={() => void onSchedule()} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">{t("meetings.schedule")}</button>}>
        <div className="flex flex-col gap-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("meetings.title")} className="w-full rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        </div>
      </Modal>
    </div>
  );
}
function Compliance({ ok, label, detail }: { ok?: boolean; label: string; detail?: string }) {
  return (
    <div className="flex items-start gap-2">
      <span className={cn("mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full text-[10px] font-extrabold", ok ? "bg-[#ECFDF5] text-emerald-600" : "bg-[#FEF7E6] text-[#B45309]")}>
        {ok ? <Check className="size-3" strokeWidth={3} aria-hidden /> : "!"}
      </span>
      <span className="text-slate-600">
        {label}
        {detail && <span className="block text-[11.5px] text-slate-400">{detail}</span>}
      </span>
    </div>
  );
}

/* ============================ tab: SIGNATURES ============================ */
function SignTab({ iep, currentUserId, teamMembers, activation }: {
  iep: LivingIEPData;
  currentUserId?: string;
  teamMembers: IepTeamMemberState[] | undefined;
  activation: React.ReactNode;
}) {
  const t = useTranslations("iep");
  const signedCount = iep.signers.filter((s) => s.signed).length;
  // Signatures are personal legal acts (the server rejects signing for anyone
  // else): the caller's own roster row is identified through the team read
  // model — the signer contract carries no personId, and both rows render the
  // same people-directory name.
  const myName = currentUserId ? teamMembers?.find((m) => m.personId === currentUserId)?.name : undefined;
  return (
    <div className="max-w-[760px]">
      <Card className="mb-4">
        <div className="mb-1.5 flex items-center justify-between">
          <div className="font-heading text-[17px] font-bold text-slate-900">{t("sign.title")}</div>
          <span className="rounded-pill bg-[#FEF7E6] px-2.5 py-1 text-[11px] font-extrabold text-[#B45309]">{t("sign.count", { signed: signedCount, total: iep.signers.length })}</span>
        </div>
        <p className="mb-4 text-[13px] text-slate-400">{t("sign.body")}</p>
        {iep.signers.map((s) => <SignerRow key={s.id} s={s} learnerId={iep.learnerId} mine={myName !== undefined && s.name === myName} />)}
      </Card>
      <div className="mb-4 flex items-center gap-3 rounded-[14px] border border-[#DBEAFE] bg-[#EFF6FF] px-[18px] py-[15px]">
        <Lock className="size-5 shrink-0 text-[#2563EB]" aria-hidden />
        <div className="text-[12.5px] leading-relaxed text-[#1E40AF]">{t("sign.legal", { langs: iep.signLangs })}</div>
      </div>
      {activation}
    </div>
  );
}
function SignerRow({ s, learnerId, mine }: { s: IEPSigner; learnerId: string; mine: boolean }) {
  const t = useTranslations("iep");
  const errorText = useErrorText();
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const reload = useReload();
  const [signing, setSigning] = React.useState(false);
  const [typedName, setTypedName] = React.useState(s.name);
  const [busy, setBusy] = React.useState(false);

  const onSign = async () => {
    if (!typedName.trim()) return;
    setBusy(true);
    const res = await api.captureIepSignature(learnerId, s.id, typedName.trim(), t("sign.consent"));
    setBusy(false);
    if (res.status === "success") { toast(t("sign.signed"), { tone: "success" }); setSigning(false); reload(); }
    else toast(errorText(res.error, t("toast.saveError")), { tone: "error" });
  };

  const onRequest = async () => {
    setBusy(true);
    const res = await api.requestSignature(learnerId, s.id);
    setBusy(false);
    if (res.status === "success") toast(t("toast.sigRequested"), { tone: "success" });
    else toast(errorText(res.error, t("toast.saveError")), { tone: "error" });
  };

  return (
    <div className="mb-2.5 flex items-center gap-3.5 rounded-[13px] border border-slate-100 px-4 py-3.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: s.avatarColor }}>{s.initials}</span>
      <div className="flex-1">
        <div className="text-[13.5px] font-extrabold text-slate-800">{s.name}</div>
        <div className="text-xs text-[#94A3B8]">{s.role}</div>
      </div>
      {s.signed ? (
        <div className="text-right">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-600"><Check className="size-3.5" strokeWidth={2.4} aria-hidden /> {t("sign.signed")}</div>
          <div className="text-[11px] text-slate-400">{s.date}</div>
        </div>
      ) : mine ? (
        // Only the caller's OWN row gets a sign affordance — the server rejects
        // signatures captured for anyone else.
        <button type="button" onClick={() => setSigning(true)}
          className="rounded-[9px] bg-primary px-4 py-2 text-[12.5px] font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          {t("sign.sign")}
        </button>
      ) : readOnly ? (
        <span className="rounded-pill bg-[#FEF7E6] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#B45309]">{t("sign.pending")}</span>
      ) : (
        <button type="button" disabled={busy} onClick={() => void onRequest()}
          className="rounded-[9px] border border-violet-200 bg-white px-4 py-2 text-[12.5px] font-extrabold text-primary hover:bg-primary/5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          {t("sign.request")}
        </button>
      )}
      <Modal open={signing} onClose={() => setSigning(false)} title={t("sign.captureTitle")}
        footer={<button type="button" disabled={busy || !typedName.trim()} onClick={() => void onSign()} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">{t("sign.sign")}</button>}>
        <div className="flex flex-col gap-3">
          <p className="text-[13px] leading-relaxed text-muted">{t("sign.captureBody")}</p>
          <input value={typedName} onChange={(e) => setTypedName(e.target.value)} placeholder={t("sign.typedNamePlaceholder")} aria-label={t("sign.typedNamePlaceholder")} className="w-full rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          <p className="text-[12px] leading-relaxed text-muted-faint">{t("sign.consent")}</p>
        </div>
      </Modal>
    </div>
  );
}

/* ============================ shared bits ============================ */
function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]", className)}>{children}</div>;
}
function CardTitle({ children }: { children: React.ReactNode }) {
  return <div className="mb-3 font-heading text-[15px] font-bold text-slate-900">{children}</div>;
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><span className="text-slate-500">{k}</span><span className="font-bold text-slate-800">{v}</span></div>;
}
function MiniBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="rounded-[9px] border border-[#EEF0F4] bg-slate-50 px-3.5 py-2 text-[12.5px] font-extrabold text-slate-600 hover:bg-slate-100">{label}</button>;
}
function Kpi({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-4">
      <div className="text-xs font-extrabold text-slate-400">{label}</div>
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
      <div className="absolute inset-0 grid place-items-center font-heading text-[15px] font-bold text-slate-900">{pct}%</div>
    </div>
  );
}

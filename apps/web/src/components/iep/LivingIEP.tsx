"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  ChevronLeft, Download, PenLine, Check, TrendingUp, Plus, Search, X,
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
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { LifecyclePill, PRE_DRAFT_STATES } from "./lifecycle";
import { ActivationPanel } from "./ActivationPanel";
import { TeamReviewTab } from "./TeamReviewTab";
import { VersionsTab } from "./VersionsTab";
import { SectionComments } from "./SectionComments";
import { StaffPage, StaffPageHeader, StaffSection, STAFF_PRIMARY_BUTTON, STAFF_SECONDARY_BUTTON } from "@/components/staff-iep/ui/StaffPage";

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
    <StaffPage className="min-h-screen bg-[#FAF8F4]" style={readingPrefVars as React.CSSProperties}>
      <StaffPageHeader
        className="[&>div:last-child]:flex-col min-[1280px]:[&>div:last-child]:flex-row"
        title={<span className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-full font-heading text-base font-bold text-white" style={{ background: iep.avatarColor }}>{iep.initials}</span><span className="min-w-0">{iep.learnerName} · {t("iepSuffix")}</span></span>}
        purpose={t("subtitle", { grade: iep.grade, cm: iep.caseManager, date: iep.nextReview })}
        back={{ href: backHref, label: t("back") }}
        meta={<div className="flex flex-wrap items-center gap-2"><LifecyclePill state={lifecycleState} /><span className="rounded-full bg-[#FEF7E6] px-2.5 py-[3px] text-xs font-bold text-[#B45309]">{t("reviewBadge", { n: iep.reviewInDays })}</span>{readOnly && <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-[3px] text-xs font-bold text-slate-700"><Lock className="size-3" aria-hidden /> {t("readOnly")}</span>}</div>}
        actions={<>
          <Link href={`/learners/${iep.learnerId}/progress`} className={STAFF_SECONDARY_BUTTON}><TrendingUp className="size-4" aria-hidden /> {t("progressLink")}</Link>
          <button type="button" onClick={() => void onExport()} className={STAFF_SECONDARY_BUTTON}><Download className="size-4" aria-hidden /> {t("exportPdf")}</button>
          {PRE_DRAFT_STATES.has(lifecycleState) && <Link href={`/learners/${iep.learnerId}/iep/readiness`} className={STAFF_SECONDARY_BUTTON}><ClipboardCheck className="size-4" aria-hidden /> Readiness &amp; generation</Link>}
          {!readOnly && <button type="button" onClick={() => setAmending(true)} className={STAFF_PRIMARY_BUTTON}><PenLine className="size-4" aria-hidden /> {t("amend")}</button>}
        </>}
      />
      <div role="tablist" aria-label={t("iepSuffix")} className="flex gap-1 overflow-x-auto border-b border-default">
        {TABS.map((id) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={cn("shrink-0 whitespace-nowrap px-4 py-2.5 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
              tab === id ? "bg-action text-action-fg" : "text-ink-2 hover:bg-surface-hover")}>
            {NEW_TAB_LABELS[id] ?? t(`tabs.${id}`)}
          </button>
        ))}
      </div>

      <main className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 min-[834px]:px-6">
        <LivingBanner iep={iep} onDiscuss={() => setTab("meetings")} />
        <StaffSection>
        {tab === "plaafp" && <PlaafpTab iep={iep} versionId={versionId} />}
        {tab === "goals" && <GoalsTab iep={iep} versionId={versionId} />}
        {tab === "accom" && <AccomTab key={currentUserId} iep={iep} versionId={versionId} />}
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
        </StaffSection>
      </main>

      <Modal open={amending} onClose={() => setAmending(false)} title={t("amend")}
        footer={<button type="button" disabled={busy || !amendText.trim()} onClick={() => void onAmend()} className="w-full  bg-action px-4 py-2.5  font-bold text-white  disabled:opacity-60">{t("amend")}</button>}>
        <textarea rows={4} value={amendText} onChange={(e) => setAmendText(e.target.value)} placeholder={t("meetings.pwnBody")} className="w-full resize-y  border border-subtle bg-surface px-3.5 py-2.5  text-ink outline-none focus-visible:ring-2 focus-visible:outline-action" />
      </Modal>
    </StaffPage>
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
    <div className="mb-5 rounded-lg border border-default bg-card px-4 py-5 min-[834px]:px-5">
      <dl className="flex flex-wrap items-baseline justify-between gap-2">
        <dt className="font-bold text-ink">{t("banner.lastUpdate")}</dt>
        <dd className="text-sm text-ink-2">
          <span className="font-bold">{iep.lastAutoUpdate.at}</span>{" "}
          {iep.lastAutoUpdate.source && t("banner.from", { source: iep.lastAutoUpdate.source })}
        </dd>
      </dl>

      {proposal && !done && (
        <div className="mt-4 flex flex-wrap items-center gap-3.5 rounded-md border border-default bg-card px-4 py-4">
          <span className="grid size-[34px] shrink-0 place-items-center rounded-md bg-action/10"><TrendingUp className="size-[17px] text-ink-2" aria-hidden /></span>
          <div className="min-w-[240px] flex-1">
            <div className="text-xs font-bold uppercase tracking-wide text-ink-2">{t("proposal.eyebrow")}</div>
            <div className="mt-0.5  font-bold text-slate-800">{proposal.title}</div>
            <div className="mt-0.5  text-slate-700">{proposal.rationale}</div>
          </div>
          {readOnly ? (
            <span className="text-xs font-bold text-slate-700">{t("proposal.agreeCount", { n: agreed, m: proposal.needed })}</span>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700">{t("proposal.agreeCount", { n: agreed, m: proposal.needed })}</span>
              <button type="button" onClick={() => void onAgree()} className="inline-flex items-center gap-1.5  bg-action px-4 py-2.5  font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
                <Check className="size-3.5" strokeWidth={2.6} aria-hidden /> {t("proposal.agree")}
              </button>
              <button type="button" onClick={() => { onDiscuss(); toast(t("tabs.meetings")); }} className="rounded-md border border-slate-200 bg-white px-[15px] py-2.5  font-bold text-slate-600 hover:bg-slate-50">{t("proposal.discuss")}</button>
            </div>
          )}
        </div>
      )}

      {proposal && done && (
        <div className="mt-4 flex items-center gap-2.5  border border-[#C7F0DE] bg-[#ECFDF5] px-[17px] py-3.5">
          <Check className="size-[18px] shrink-0 text-emerald-800" strokeWidth={2.4} aria-hidden />
          <div className="text-sm font-bold text-emerald-700">{t("agreedDone")}</div>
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
    <div className="grid min-w-0 grid-cols-1 items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_320px] [&_select]:max-w-full">
      <div className="flex flex-col gap-3.5">
        <div className="flex gap-3  border border-[#E0E7FF] bg-[#EEF2FF] px-[18px] py-4">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#4F46E5]" aria-hidden />
          <p className="text-sm leading-relaxed text-[#3730A3]">{t("plaafp.banner")}</p>
        </div>
        {iep.plaafp.map((p) => <PlaafpCard key={p.id} p={p} onEdit={() => openEdit(p)} />)}
        <SectionComments learnerId={iep.learnerId} versionId={versionId} sectionKey="plaafp" readOnly={readOnly} onRecordChanged={reload} />
      </div>
      <div className="flex flex-col gap-3.5 lg:sticky lg:top-[150px]">
        <Card>
          <CardTitle>{t("plaafp.completeness")}</CardTitle>
          <div className="flex items-center gap-3">
            <Ring pct={iep.completeness.pct} />
            <div className="text-xs leading-relaxed text-slate-700">{t("plaafp.completenessNote", { complete: iep.completeness.complete, total: iep.completeness.total })}</div>
          </div>
        </Card>
        <Card>
          <CardTitle>{t("plaafp.eligibility")}</CardTitle>
          <dl className="flex flex-col gap-2 text-sm">
            <Row k={t("plaafp.primary")} v={iep.eligibility.primary} />
            <Row k={t("plaafp.secondary")} v={iep.eligibility.secondary} />
            <Row k={t("plaafp.reevalDue")} v={iep.eligibility.reevalDue} />
          </dl>
        </Card>
      </div>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={t("plaafp.edit")}
        footer={<button type="button" disabled={busy || !text.trim()} onClick={() => void onSave()} className="w-full  bg-action px-4 py-2.5  font-bold text-white  disabled:opacity-60">{t("plaafp.edit")}</button>}>
        {editing && (
          <div className="flex flex-col gap-2">
            <div className="font-heading text-base font-bold text-ink">{editing.area}</div>
            <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className="w-full resize-y  border border-subtle bg-surface px-3.5 py-2.5  text-ink outline-none focus-visible:ring-2 focus-visible:outline-action" />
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
    <div className="rounded-lg border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5 font-heading  font-bold text-slate-900">
          <span className="grid size-[30px] place-items-center  bg-action/10"><Icon className="size-4 text-ink-2" /></span>{p.area}
        </div>
        {!readOnly && <button type="button" onClick={onEdit} className="text-xs font-bold text-ink-2 hover:underline">{t("plaafp.edit")}</button>}
      </div>
      <p className="mb-3  leading-relaxed text-slate-600">{p.text}</p>
      <div className="flex flex-wrap gap-1.5">
        {p.evidence.map((e) => (
          <span key={e} className="inline-flex items-center gap-1.5 rounded-sm bg-slate-100 px-2.5 py-1  font-bold text-slate-600">
            <Check className="size-[11px] text-ink-2" strokeWidth={2.5} aria-hidden />{e}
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
        <div className="font-heading  font-bold text-slate-900">{t("goals.title")}</div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2.5">
            <button type="button" disabled={busy} onClick={() => void addFromTemplate()} className="inline-flex items-center gap-1.5  bg-action px-4 py-2.5  font-bold text-white  disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
              <Plus className="size-[15px]" aria-hidden /> Add goal from template
            </button>
            <button type="button" onClick={() => setBankOpen(true)} className="inline-flex items-center gap-1.5  border border-default bg-white px-4 py-2.5  font-bold text-ink-2 hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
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
    <div className="rounded-lg border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="rounded-sm bg-action/10 px-2.5 py-[3px]  font-bold text-ink-2">{g.domain}</span>
            <span className="rounded-sm bg-[#E6F7F4] px-2.5 py-[3px]  font-bold text-[#0D7E72]">{g.standard}</span>
            <span className={cn("rounded-sm px-2.5 py-[3px]  font-bold", STATUS_BADGE[g.statusKind])}>{g.status}</span>
          </div>
          <div className="text-sm font-bold leading-relaxed text-slate-800">{g.text}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-heading  font-bold" style={{ color: tint }}>{g.pct}%</div>
          <div className="text-xs text-slate-700">{t("goals.toMastery")}</div>
        </div>
      </div>
      <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full" style={{ width: `${g.pct}%`, background: tint }} />
      </div>
      <div className="flex flex-wrap items-center gap-4  text-slate-700">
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
        footer={<button type="button" disabled={busy || score.trim() === ""} onClick={() => void onLog()} className="w-full  bg-action px-4 py-2.5  font-bold text-white  disabled:opacity-60">{t("goals.logProgress")}</button>}>
        <div className="flex flex-col gap-3">
          <label className="block"><span className="mb-1 block  font-bold text-muted-faint">{t("goals.measure")}</span><input type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} className="w-full  border border-subtle bg-surface px-3.5 py-2.5  text-ink outline-none focus-visible:ring-2 focus-visible:outline-action" /></label>
          <label className="block"><span className="mb-1 block  font-bold text-muted-faint">{t("goals.logNote")}</span><input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="w-full  border border-subtle bg-surface px-3.5 py-2.5  text-ink outline-none focus-visible:ring-2 focus-visible:outline-action" /></label>
        </div>
      </Modal>
      <Modal open={viewingObj} onClose={() => setViewingObj(false)} title={t("goals.viewObjectives", { n: g.objectives })}>
        <div className="text-sm leading-relaxed text-ink">{g.text}</div>
      </Modal>
      <Modal open={reporting} onClose={() => setReporting(false)} title={t("goals.progressReport")}>
        <div className="flex flex-col gap-1.5  text-muted">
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
          className="w-full rounded-md bg-action px-4 py-2.5 text-sm font-bold text-white  disabled:opacity-60">
          Post suggested edit
        </button>
      }>
      <div className="flex flex-col gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-faint">Field</span>
          <select value={field} onChange={(e) => { setField(e.target.value as SuggestableGoalField); setTo(""); }}
            className="h-11 w-full rounded-md border border-subtle bg-surface px-3 text-sm font-bold text-ink outline-none focus-visible:ring-2 focus-visible:outline-action">
            {SUGGESTABLE_GOAL_FIELDS.map((f) => <option key={f.field} value={f.field}>{f.label}</option>)}
          </select>
        </label>
        {current !== undefined && (
          <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <b className="text-slate-800">Current:</b> {current || "—"}
          </div>
        )}
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-faint">Proposed value</span>
          <textarea rows={2} value={to} onChange={(e) => setTo(e.target.value)}
            className="w-full resize-y rounded-md border border-subtle bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:outline-action" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-faint">Why (shared with the team)</span>
          <textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)}
            className="w-full resize-y rounded-md border border-subtle bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:outline-action" />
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
            <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200"><X className="size-4" aria-hidden /></button>
          </div>
          <label className="mt-3 flex items-center gap-2 rounded-md border border-[#EEF0F4] bg-slate-50 px-3 py-2.5 focus-within:border-action focus-within:ring-2 focus-within:ring-action focus-within:ring-offset-2">
            <Search className="size-[15px] shrink-0 text-slate-700" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={t("goals.bankSearch")} aria-label={t("goals.bankSearch")}
              className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-700" />
          </label>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {bank.status === "loading" && <Loading label={tc("states.loading")} />}
          {bank.status === "error" && <ErrorState title={tc("states.errorTitle")} onRetry={bank.reload} retryLabel={tc("actions.tryAgain")} />}
          {bank.status === "success" && (
            <div className="flex flex-col gap-2.5">
              {bank.data!.map((b) => (
                <div key={b.id} className="rounded-lg border border-[#EEF0F4] p-3.5">
                  <div className="mb-1.5 flex gap-1.5">
                    <span className="rounded-sm bg-action/10 px-2 py-0.5 text-xs font-bold text-ink-2">{b.domain}</span>
                    <span className="rounded-sm bg-[#E6F7F4] px-2 py-0.5 text-xs font-bold text-[#0D7E72]">{b.standard}</span>
                  </div>
                  <div className="mb-2.5 text-sm leading-relaxed text-slate-800">{b.text}</div>
                  <button type="button" disabled={added.has(b.id) || busyId === b.id} onClick={() => void add(b)} className={cn("rounded-md px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-70", added.has(b.id) ? "bg-emerald-500" : "bg-action hover:bg-action-hover")}>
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
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t("accom.title")}</CardTitle>
        <p className="-mt-2 mb-3.5 text-xs text-slate-700">{t("accom.subtitle", { name: iep.learnerName.split(" ")[0] })}</p>
        <div>
          {iep.accommodations.map((a) => (
            <AccomRow key={a.id} a={a} learnerId={iep.learnerId} learnerName={iep.learnerName} versionId={versionId} />
          ))}
        </div>
        {!readOnly && (
          <div className="mt-3.5 flex flex-wrap gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void add(); }}
              placeholder={t("accom.placeholder")}
              aria-label={t("accom.add")}
              className="h-[42px] min-w-0 flex-auto rounded-md border-[1.5px] border-slate-200 bg-white px-3.5 text-sm text-slate-800 placeholder:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
            <button type="button" onClick={() => void add()} disabled={!name.trim() || busy} className="inline-flex min-w-0 max-w-full items-center gap-1.5 [overflow-wrap:anywhere] rounded-md bg-action px-4 py-2.5 text-sm font-bold text-white  disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
              <Plus className="size-[15px]" aria-hidden /> {t("accom.add")}
            </button>
          </div>
        )}
      </Card>
      <div className="flex flex-col gap-4">
        <Card>
          <CardTitle>{t("accom.modifications")}</CardTitle>
          <p className="-mt-2 mb-3.5 text-xs text-slate-700">{t("accom.modSubtitle")}</p>
          <div className="flex flex-col gap-2.5">
            {iep.modifications.map((m) => (
              <div key={m} className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
                <span className="size-[7px] shrink-0 rounded-full bg-action" /> {m}
              </div>
            ))}
          </div>
        </Card>
        <div className="rounded-lg border border-[#F6E2B8] bg-[#FEF7E6] p-[18px]">
          <div className="mb-1.5 flex items-center gap-2 font-heading text-sm font-bold text-[#B45309]">
            <AlertTriangle className="size-[17px]" aria-hidden /> {t("accom.stateTitle")}
          </div>
          <p className="text-xs leading-relaxed text-[#8A6A2C]">{t("accom.stateNote")}</p>
        </div>
      </div>
      <div className="lg:col-span-2">
        <SectionComments learnerId={iep.learnerId} versionId={versionId} sectionKey="accommodations" readOnly={readOnly} onRecordChanged={reload} />
      </div>
    </div>
  );
}
function AccomRow({ a, learnerId, learnerName, versionId }: {
  a: IEPAccommodation;
  learnerId: string;
  learnerName: string;
  versionId: string | null;
}) {
  const t = useTranslations("iep");
  const tc = useTranslations("common");
  const errorText = useErrorText();
  const { toast } = useToast();
  const readOnly = useReadOnly();
  const reload = useReload();
  const [on, setOn] = React.useState(a.enabled);
  const [busy, setBusy] = React.useState(false);
  // A null reason means the confirmation is closed. Opening always starts blank.
  const [reason, setReason] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const reasonField = React.useRef<HTMLTextAreaElement>(null);
  const request = React.useRef<symbol | null>(null);

  // A refresh can return a new object for an unchanged row. Reconcile the
  // switch, but keep the draft and any pending save for that same change.
  React.useEffect(() => { setOn(a.enabled); }, [a]);

  // Invalidate only when the change being confirmed or its scope changes.
  React.useEffect(() => {
    setReason(null);
    setError(null);
    setBusy(false);
    return () => { request.current = null; };
  }, [a.id, a.name, a.detail, a.enabled, learnerId, learnerName, versionId, readOnly]);

  const cancel = () => {
    if (request.current) return;
    setReason(null);
    setError(null);
  };

  const save = async (next: boolean) => {
    const trimmed = reason?.trim();
    if (readOnly || request.current || next === on || (!next && !trimmed)) return;
    const token = Symbol();
    request.current = token;
    setBusy(true);
    setError(null);
    const failed = (message: string) => {
      if (next) toast(message, { tone: "error" });
      else setError(message);
    };
    try {
      const result = next
        ? await api.toggleIepAccommodation(learnerId, a.id, true)
        : await api.toggleIepAccommodation(learnerId, a.id, false, trimmed);
      if (request.current !== token) return;
      const saved = result.data?.accommodation;
      if (result.status !== "success" || saved?.id !== a.id || saved.enabled !== next) {
        failed(errorText(result.error, t("toast.saveError")));
        return;
      }
      setOn(saved.enabled);
      setReason(null);
      toast(t("toast.accomToggled"), { tone: "success" });
      reload();
    } catch {
      if (request.current === token) failed(t("toast.saveError"));
    } finally {
      if (request.current === token) {
        request.current = null;
        setBusy(false);
      }
    }
  };

  return (
    <div className="flex items-center gap-3 border-b border-[#F4F5F8] py-2.5 last:border-0">
      <span className="grid size-[34px] shrink-0 place-items-center rounded-md bg-action/10 text-ink-2"><Check className="size-4" strokeWidth={2.4} aria-hidden /></span>
      <div className="min-w-0 flex-1 break-words">
        <div className="text-sm font-bold text-slate-800">{a.name}</div>
        <div className="text-xs text-slate-700">{a.detail}</div>
      </div>
      {readOnly ? (
        <span className={cn("rounded-chip px-2.5 py-0.5 text-xs font-bold", on ? "bg-[#ECFDF5] text-emerald-700" : "bg-slate-100 text-slate-700")}>{on ? t("on") : t("off")}</span>
      ) : (
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={a.name}
          aria-busy={busy}
          disabled={busy}
          onClick={(event) => {
            if (!on) return void save(true);
            event.currentTarget.focus();
            setReason("");
          }}
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-60"
        >
          <span aria-hidden className={cn("relative h-6 w-[42px] rounded-full transition-colors", on ? "bg-action" : "bg-slate-300")}>
            <span className={cn("absolute top-0.5 size-5 rounded-full bg-white transition-all", on ? "end-0.5" : "start-0.5")} />
          </span>
        </button>
      )}
      <Modal
        open={!readOnly && on && reason !== null}
        onClose={cancel}
        closeLabel={tc("actions.close")}
        hideClose={busy}
        initialFocus={reasonField}
        title={t("accom.offTitle", { accommodation: a.name, learner: learnerName })}
        description={t("accom.offEffect")}
        footer={
          <>
            <Button type="button" variant="secondary" disabled={busy} onClick={cancel}>
              {tc("actions.cancel")}
            </Button>
            <Button type="button" variant="dark" loading={busy} disabled={!reason?.trim()} onClick={() => void save(false)}>
              {busy ? t("accom.saving") : t("accom.offConfirm")}
            </Button>
          </>
        }
      >
        <label className="block font-bold text-ink">
          {t("accom.offReason")}
          <textarea
            ref={reasonField}
            required
            readOnly={busy}
            rows={3}
            value={reason ?? ""}
            onChange={(event) => setReason(event.target.value)}
            className="mt-2 w-full resize-y rounded-md border border-default bg-card px-3 py-2 text-base font-normal text-ink focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        {error && <p role="alert" className="mt-2 text-ink">{error}</p>}
      </Modal>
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
        <Kpi label={t("services.minutesPerWeek")} value={String(s.minutesPerWeek)} color="text-ink-2" />
        <Kpi label={t("services.delivered")} value={`${s.deliveredPct}%`} color="text-emerald-500" />
        <Kpi label={t("services.providers")} value={String(s.providers)} color="text-sky-500" />
        <Kpi label={t("services.medicaid")} value={s.medicaid} color="text-[#D97706]" />
      </div>
      <Card>
        <CardTitle>{t("services.tableTitle")}</CardTitle>
        <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr_0.8fr] gap-2.5 border-b border-[#EEF0F4] py-2.5 text-xs font-bold uppercase tracking-wide text-slate-700">
          <span>{t("services.colService")}</span><span>{t("services.colFreq")}</span><span>{t("services.colSetting")}</span><span>{t("services.colProvider")}</span><span>{t("services.colDelivered")}</span>
        </div>
        {iep.services.map((x) => (
          <div key={x.id} className="grid grid-cols-[1.4fr_1fr_1fr_1fr_0.8fr] items-center gap-2.5 border-b border-[#F4F5F8] py-3 text-sm last:border-0">
            <span className="font-bold text-slate-800">{x.name}</span>
            <span className="text-slate-700">{x.freq}</span>
            <span className="text-slate-700">{x.setting}</span>
            <span className="text-slate-700">{x.provider}</span>
            <span><span className={cn("rounded-chip px-2.5 py-[3px] text-xs font-bold", x.deliveredPct >= 90 ? "bg-[#ECFDF5] text-emerald-800" : "bg-[#FEF7E6] text-[#B45309]")}>{x.deliveredPct}%</span></span>
          </div>
        ))}
      </Card>
      <SectionComments learnerId={iep.learnerId} versionId={versionId} sectionKey="services" readOnly={readOnly} onRecordChanged={reload} />
    </>
  );
}

/* ============================ tab: MEETINGS + PWN ============================ */
const MTAG: Record<string, string> = {
  upcoming: "text-ink-2 bg-action/10", complete: "text-emerald-700 bg-[#ECFDF5]", archived: "text-slate-700 bg-slate-100",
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
          {!readOnly && <button type="button" onClick={() => setScheduling(true)} className="rounded-md bg-action px-[15px] py-2.5 text-xs font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("meetings.schedule")}</button>}
        </div>
        {iep.meetings.map((m) => (
          <div key={m.id} className="flex gap-3.5 border-b border-[#F4F5F8] py-3.5 last:border-0">
            <div className="w-[46px] shrink-0 text-center">
              <div className="text-xs font-bold text-slate-700">{m.mon}</div>
              <div className="font-heading text-lg font-bold text-slate-800">{m.day}</div>
            </div>
            <div className="flex-1">
              <div className="text-sm font-bold text-slate-800">{m.title}</div>
              <div className="text-xs text-slate-700">{m.detail}</div>
            </div>
            <span className={cn("self-center whitespace-nowrap rounded-chip px-2.5 py-1 text-xs font-bold", MTAG[m.tagKind])}>{m.tag}</span>
          </div>
        ))}
      </Card>
      <div className="flex flex-col gap-3.5">
        {!readOnly && (
          <Card>
            <CardTitle>{t("meetings.pwnTitle")}</CardTitle>
            <p className="-mt-1.5 mb-3 text-xs leading-relaxed text-slate-700">{t("meetings.pwnBody")}</p>
            <button type="button" onClick={() => void onPwn()} className="w-full rounded-md border border-default bg-white py-2.5 text-xs font-bold text-ink-2 hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("meetings.pwnCta")}</button>
          </Card>
        )}
        {compliance.length > 0 && (
          <Card>
            <CardTitle>{t("meetings.complianceTitle")}</CardTitle>
            <div className="flex flex-col gap-2.5 text-xs">
              {compliance.map((c) => <Compliance key={c.key} ok={c.passed} label={c.label} detail={c.detail} />)}
            </div>
          </Card>
        )}
      </div>

      <Modal open={scheduling} onClose={() => setScheduling(false)} title={t("meetings.schedule")}
        footer={<button type="button" disabled={busy || !title.trim() || !date} onClick={() => void onSchedule()} className="w-full rounded-md bg-action px-4 py-2.5 text-sm font-bold text-white  disabled:opacity-60">{t("meetings.schedule")}</button>}>
        <div className="flex flex-col gap-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("meetings.title")} className="w-full rounded-md border border-subtle bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:outline-action" />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border border-subtle bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:outline-action" />
        </div>
      </Modal>
    </div>
  );
}
function Compliance({ ok, label, detail }: { ok?: boolean; label: string; detail?: string }) {
  return (
    <div className="flex items-start gap-2">
      <span className={cn("mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full text-xs font-bold", ok ? "bg-[#ECFDF5] text-emerald-800" : "bg-[#FEF7E6] text-[#B45309]")}>
        {ok ? <Check className="size-3" strokeWidth={3} aria-hidden /> : "!"}
      </span>
      <span className="text-slate-600">
        {label}
        {detail && <span className="block text-xs text-slate-700">{detail}</span>}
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
          <div className="font-heading text-lg font-bold text-slate-900">{t("sign.title")}</div>
          <span className="rounded-chip bg-[#FEF7E6] px-2.5 py-1 text-xs font-bold text-[#B45309]">{t("sign.count", { signed: signedCount, total: iep.signers.length })}</span>
        </div>
        <p className="mb-4 text-sm text-slate-700">{t("sign.body")}</p>
        {iep.signers.map((s) => <SignerRow key={s.id} s={s} learnerId={iep.learnerId} mine={myName !== undefined && s.name === myName} />)}
      </Card>
      <div className="mb-4 flex items-center gap-3 rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] px-[18px] py-[15px]">
        <Lock className="size-5 shrink-0 text-[#2563EB]" aria-hidden />
        <div className="text-xs leading-relaxed text-[#1E40AF]">{t("sign.legal", { langs: iep.signLangs })}</div>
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
    <div className="mb-2.5 flex items-center gap-3.5  border border-slate-100 px-4 py-3.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full  font-bold text-white" style={{ background: s.avatarColor }}>{s.initials}</span>
      <div className="flex-1">
        <div className="text-sm font-bold text-slate-800">{s.name}</div>
        <div className="text-xs text-[#94A3B8]">{s.role}</div>
      </div>
      {s.signed ? (
        <div className="text-right">
          <div className="flex items-center gap-1.5  font-bold text-emerald-800"><Check className="size-3.5" strokeWidth={2.4} aria-hidden /> {t("sign.signed")}</div>
          <div className="text-xs text-slate-700">{s.date}</div>
        </div>
      ) : mine ? (
        // Only the caller's OWN row gets a sign affordance — the server rejects
        // signatures captured for anyone else.
        <button type="button" onClick={() => setSigning(true)}
          className="rounded-md bg-action px-4 py-2 text-xs font-bold text-white hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
          {t("sign.sign")}
        </button>
      ) : readOnly ? (
        <span className="rounded-chip bg-[#FEF7E6] px-2.5 py-0.5 text-xs font-bold text-[#B45309]">{t("sign.pending")}</span>
      ) : (
        <button type="button" disabled={busy} onClick={() => void onRequest()}
          className="rounded-md border border-default bg-white px-4 py-2 text-xs font-bold text-ink-2 hover:bg-surface-hover disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
          {t("sign.request")}
        </button>
      )}
      <Modal open={signing} onClose={() => setSigning(false)} title={t("sign.captureTitle")}
        footer={<button type="button" disabled={busy || !typedName.trim()} onClick={() => void onSign()} className="w-full rounded-md bg-action px-4 py-2.5 text-sm font-bold text-white  disabled:opacity-60">{t("sign.sign")}</button>}>
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-relaxed text-muted">{t("sign.captureBody")}</p>
          <input value={typedName} onChange={(e) => setTypedName(e.target.value)} placeholder={t("sign.typedNamePlaceholder")} aria-label={t("sign.typedNamePlaceholder")} className="w-full rounded-md border border-subtle bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:outline-action" />
          <p className="text-xs leading-relaxed text-muted-faint">{t("sign.consent")}</p>
        </div>
      </Modal>
    </div>
  );
}

/* ============================ shared bits ============================ */
function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-lg border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]", className)}>{children}</div>;
}
function CardTitle({ children }: { children: React.ReactNode }) {
  return <div className="mb-3 font-heading text-base font-bold text-slate-900">{children}</div>;
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex flex-wrap justify-between gap-x-4 gap-y-1"><dt className="text-slate-700">{k}</dt><dd className="font-bold text-slate-800">{v}</dd></div>;
}
function MiniBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="rounded-md border border-[#EEF0F4] bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100">{label}</button>;
}
function Kpi({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-lg border border-[#EEF0F4] bg-white p-4">
      <div className="text-xs font-bold text-slate-700">{label}</div>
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
      <div className="absolute inset-0 grid place-items-center font-heading text-base font-bold text-slate-900">{pct}%</div>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronDown, Search, Plus, GripVertical, Check, Clock, X } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type {
  ContentStudioData, ContentLesson, ContentEditor, ActivityStep, ContentStandardTag, ReviewItem, ReviewCheck, ContentStatusKind, StepKind, EnterpriseKpi,
} from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

const LESSON_ID = "lesson";
/** Activity-step kinds cycle as new steps are appended, so each added row gets a sensible type. */
const STEP_CYCLE: { kind: StepKind; type: string }[] = [
  { kind: "warmup", type: "Warm-up" }, { kind: "teach", type: "Teach" },
  { kind: "practice", type: "Practice" }, { kind: "check", type: "Check" },
];

const TABS = ["library", "editor", "review"] as const;
type Tab = (typeof TABS)[number];

const STATUS_BADGE: Record<ContentStatusKind, string> = {
  published: "text-emerald-700 bg-[#ECFDF5]", review: "text-[#B45309] bg-[#FEF7E6]", draft: "text-[#6D28D9] bg-[#F3EEFE]",
};
const STEP_BADGE: Record<StepKind, string> = {
  warmup: "text-[#0D7E72] bg-[#E6F7F4]", teach: "text-[#6D28D9] bg-[#F3EEFE]",
  practice: "text-[#2563EB] bg-[#EFF6FF]", check: "text-[#B45309] bg-[#FEF7E6]",
};
const ITEM_TYPES = ["choice", "match", "order", "speak", "cause"] as const;

export function ContentStudio() {
  const t = useTranslations("content");
  const tc = useTranslations("common");
  const r = useResult(() => api.getContentStudio(), []);
  const [tab, setTab] = React.useState<Tab>("library");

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
        {tab === "library" && <LibraryTab d={d} onOpen={() => setTab("editor")} />}
        {tab === "editor" && <EditorTab editor={d.editor} />}
        {tab === "review" && <ReviewTab queue={d.reviewQueue} />}
      </main>
    </div>
  );
}

/* ============================ Library ============================ */
function LibraryTab({ d, onOpen }: { d: ContentStudioData; onOpen: () => void }) {
  const t = useTranslations("content");
  const tl = useTranslations("content.library");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [creating, setCreating] = React.useState(false);
  const createLesson = async () => {
    setCreating(true);
    const result = await api.createLesson();
    setCreating(false);
    if (result.status !== "success") {
      toast(tc("states.errorTitle"), { tone: "error" });
      return;
    }
    toast(t("toast.created"), { tone: "success" });
    onOpen();
  };
  return (
    <>
      <div className="mb-[18px] grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {d.kpis.map((k) => <Kpi key={k.label} k={k} />)}
      </div>
      <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-[11px] border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-[13px] text-[#94A3B8]">
          <Search className="size-[15px]" aria-hidden /> {tl("search")}
        </div>
        <span className="inline-flex items-center gap-2 rounded-[11px] border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-[13px] font-bold text-[#475569]">
          {tl("allTutors")} <ChevronDown className="size-3.5 text-[#94A3B8]" aria-hidden />
        </span>
        <button type="button" onClick={createLesson} disabled={creating}
          className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-primary px-[18px] py-2.5 text-[13px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60">
          <Plus className="size-[15px]" aria-hidden /> {tl("newLesson")}
        </button>
      </div>
      <div className="rounded-[16px] border border-[#EEF0F4] bg-white px-5 py-1.5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
        <div className="grid grid-cols-[2fr_1fr_1.1fr_0.9fr_0.8fr] gap-3 border-b border-[#EEF0F4] py-3 text-[11px] font-extrabold uppercase tracking-wide text-[#94A3B8]">
          <span>{tl("colLesson")}</span><span>{tl("colTutor")}</span><span>{tl("colStandard")}</span><span>{tl("colLevel")}</span><span>{tl("colStatus")}</span>
        </div>
        {d.lessons.map((l) => <LessonRow key={l.id} l={l} onOpen={onOpen} />)}
      </div>
    </>
  );
}
function LessonRow({ l, onOpen }: { l: ContentLesson; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen}
      className="grid w-full grid-cols-[2fr_1fr_1.1fr_0.9fr_0.8fr] items-center gap-3 border-b border-[#F4F5F8] py-3.5 text-left text-[13px] last:border-0 hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <span className="font-bold text-[#1E293B]">{l.title}</span>
      <span className="text-[#64748B]"><span className="font-bold" style={{ color: l.tutorColor }}>{l.tutor}</span> · {l.subject}</span>
      <span className="font-mono text-xs text-primary">{l.standard}</span>
      <span><span className="rounded-[6px] bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-extrabold text-[#475569]">{l.level}</span></span>
      <span><span className={cn("rounded-pill px-2.5 py-0.5 text-[10.5px] font-extrabold", STATUS_BADGE[l.statusKind])}>{l.status}</span></span>
    </button>
  );
}

/* ============================ Editor ============================ */
function EditorTab({ editor }: { editor: ContentEditor }) {
  const t = useTranslations("content.editor");
  const tt = useTranslations("content.toast");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [title, setTitle] = React.useState(editor.title);
  const [objective, setObjective] = React.useState(editor.objective);
  const [item, setItem] = React.useState<(typeof ITEM_TYPES)[number]>("match");
  const [steps, setSteps] = React.useState<ActivityStep[]>(editor.steps);
  const [standards, setStandards] = React.useState<ContentStandardTag[]>(editor.standards);
  const [addingStandard, setAddingStandard] = React.useState(false);

  const addStep = async () => {
    const r = await api.addActivityStep(LESSON_ID);
    if (r.status !== "success") { toast(tc("states.errorTitle"), { tone: "error" }); return; }
    const id = r.data!.id;
    setSteps((prev) => {
      const slot = STEP_CYCLE[prev.length % STEP_CYCLE.length];
      return [...prev, { id, n: prev.length + 1, type: slot.type, kind: slot.kind, text: t("addStep") }];
    });
    toast(tt("stepAdded"), { tone: "success" });
  };

  const addStandard = async (code: string) => {
    const r = await api.addStandard(code);
    if (r.status !== "success") { toast(tc("states.errorTitle"), { tone: "error" }); return; }
    setStandards((prev) => [...prev, { label: code, kind: "standard" }]);
    toast(tt("standardAdded"), { tone: "success" });
    setAddingStandard(false);
  };

  const submit = async () => {
    const r = await api.submitLessonForReview(LESSON_ID);
    if (r.status === "success") toast(t("submit"), { tone: "success" });
    else toast(tc("states.errorTitle"), { tone: "error" });
  };

  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_330px]">
      <div className="flex flex-col gap-3.5">
        <Card className="p-[22px]">
          <FieldLabel>{t("lessonTitle")}</FieldLabel>
          <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label={t("lessonTitle")}
            className="-mx-1 mb-4 w-full rounded-[8px] border-none px-1 font-heading text-[22px] font-bold text-[#0F172A] outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          <FieldLabel>{t("objective")}</FieldLabel>
          <textarea rows={2} value={objective} onChange={(e) => setObjective(e.target.value)}
            className="w-full resize-y rounded-[12px] border border-[#E2E8F0] p-3 text-sm text-[#1E293B] outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        </Card>

        <Card className="p-[22px]">
          <div className="mb-3.5 flex items-center justify-between">
            <div className="font-heading text-[15px] font-bold text-[#0F172A]">{t("activitySteps")}</div>
            <button type="button" onClick={addStep} className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#EEF0F4] bg-[#F8FAFC] px-3 py-1.5 text-xs font-extrabold text-[#475569] hover:bg-[#F1F5F9]">
              <Plus className="size-3.5" aria-hidden /> {t("addStep")}
            </button>
          </div>
          {steps.map((s) => <StepRow key={s.id} s={s} />)}
        </Card>

        <Card className="p-[22px]">
          <div className="font-heading text-[15px] font-bold text-[#0F172A]">{t("assessmentTitle")}</div>
          <p className="mb-3.5 mt-1 text-[12.5px] text-[#94A3B8]">{t("assessmentSub")}</p>
          <div className="flex flex-wrap gap-2">
            {ITEM_TYPES.map((id) => (
              <button key={id} type="button" onClick={() => setItem(id)}
                className={cn("rounded-[10px] border-[1.5px] px-3.5 py-2.5 text-[12.5px] font-extrabold",
                  item === id ? "border-primary bg-[#F6F1FE] text-[#6D28D9]" : "border-[#E2E8F0] bg-white text-[#475569]")}>
                {t(`itemTypes.${id}`)}
              </button>
            ))}
          </div>
        </Card>
      </div>

      <div className="flex flex-col gap-3.5 lg:sticky lg:top-[150px]">
        <Card>
          <div className="mb-3 font-heading text-sm font-bold text-[#0F172A]">{t("tutorSurface")}</div>
          <div className="mb-2.5 flex items-center gap-2.5 rounded-[12px] border border-[#F1F5F9] px-3 py-2.5">
            <span className="text-xl">{editor.tutorEmoji}</span>
            <div className="flex-1">
              <div className="text-[13.5px] font-extrabold text-[#1E293B]">{editor.tutorName}</div>
              <div className="text-[11.5px] text-[#94A3B8]">{editor.tutorSubject}</div>
            </div>
            <ChevronDown className="size-[15px] text-[#94A3B8]" aria-hidden />
          </div>
          <div className="flex items-center justify-between py-1 text-[12.5px]">
            <span className="text-[#64748B]">{t("surface")}</span><span className="font-bold text-[#1E293B]">{editor.surface}</span>
          </div>
        </Card>

        <Card>
          <div className="font-heading text-sm font-bold text-[#0F172A]">{t("standardsTitle")}</div>
          <p className="mb-2.5 mt-1 text-[11.5px] text-[#94A3B8]">{t("standardsSub")}</p>
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {standards.map((sd) => (
              <span key={sd.label} className={cn("inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-[11px] font-extrabold",
                sd.kind === "iep" ? "bg-[#E6F7F4] text-[#0D7E72]" : "bg-[#F3EEFE] font-mono text-primary")}>
                {sd.label}<X className="size-[11px]" aria-hidden />
              </span>
            ))}
          </div>
          <button type="button" onClick={() => setAddingStandard(true)} className="w-full rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] py-2.5 text-xs font-extrabold text-primary hover:bg-[#F3EEFE]">{t("addStandard")}</button>
        </Card>

        <Card>
          <div className="mb-2.5 font-heading text-sm font-bold text-[#0F172A]">{t("levelsTitle")}</div>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => {
              const active = editor.activeLevels.includes(n);
              return <span key={n} className={cn("flex-1 rounded-[9px] py-2 text-center text-xs font-extrabold", active ? "bg-[#F3EEFE] text-[#6D28D9]" : "bg-[#F1F5F9] text-[#CBD5E1]")}>L{n}</span>;
            })}
          </div>
          <p className="mt-2.5 text-[11px] leading-snug text-[#94A3B8]">{t("levelsNote")}</p>
        </Card>

        <div className="flex flex-col gap-2">
          <button type="button" onClick={submit}
            className="w-full rounded-[12px] bg-gradient-primary py-3 font-heading text-[15px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("submit")}</button>
          <button type="button" onClick={() => toast(tt("previewing"))} className="w-full rounded-[12px] border border-[#E2E8F0] bg-white py-3 text-sm font-extrabold text-[#475569] hover:bg-[#F8FAFC]">{t("preview")}</button>
        </div>
      </div>

      {addingStandard && <AddStandardModal onClose={() => setAddingStandard(false)} onAdd={addStandard} />}
    </div>
  );
}
function StepRow({ s }: { s: ActivityStep }) {
  return (
    <div className="flex items-start gap-3 border-b border-[#F4F5F8] py-3 last:border-0">
      <span className="grid size-7 shrink-0 place-items-center rounded-[8px] bg-[#F3EEFE] text-xs font-extrabold text-primary">{s.n}</span>
      <div className="flex-1">
        <span className={cn("mb-1 inline-block rounded-[6px] px-1.5 py-0.5 text-[10px] font-extrabold", STEP_BADGE[s.kind])}>{s.type}</span>
        <div className="text-[13.5px] leading-relaxed text-[#1E293B]">{s.text}</div>
      </div>
      <GripVertical className="mt-1 size-4 shrink-0 cursor-grab text-[#CBD5E1]" aria-hidden />
    </div>
  );
}
function AddStandardModal({ onClose, onAdd }: { onClose: () => void; onAdd: (code: string) => void | Promise<void> }) {
  const t = useTranslations("content.editor");
  const tc = useTranslations("common");
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const submit = async () => {
    const trimmed = code.trim();
    if (!trimmed) return;
    setBusy(true);
    await onAdd(trimmed);
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t("addStandard").replace(/^\+\s*/, "")}
      description={t("standardsSub")}
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={submit} disabled={busy || !code.trim()}>{tc("actions.add")}</Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose}>{tc("actions.cancel")}</Button>
        </>
      }
    >
      <div className="text-left">
        <Label htmlFor="standard-code">{t("standardsTitle")}</Label>
        <Input id="standard-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. CCSS.MATH.3.NBT.A.2" autoFocus
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void submit(); } }} />
      </div>
    </Modal>
  );
}

/* ============================ Review queue ============================ */
function ReviewTab({ queue }: { queue: ReviewItem[] }) {
  const t = useTranslations("content.review");
  return (
    <>
      <div className="mb-4 flex gap-3 rounded-[14px] border border-[#DBEAFE] bg-[#EFF6FF] px-[18px] py-[15px]">
        <Check className="mt-0.5 size-5 shrink-0 text-[#2563EB]" aria-hidden />
        <div className="text-[13px] leading-relaxed text-[#1E40AF]">{t("banner")}</div>
      </div>
      <div className="flex flex-col gap-3">
        {queue.map((r) => <ReviewCard key={r.id} r={r} />)}
      </div>
    </>
  );
}
function ReviewCard({ r }: { r: ReviewItem }) {
  const t = useTranslations("content.review");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [published, setPublished] = React.useState(false);
  const [checks, setChecks] = React.useState<ReviewCheck[]>(r.checks);
  const [reviewing, setReviewing] = React.useState(false);
  const [publishing, setPublishing] = React.useState(false);

  /** Reviewer sign-off: register the submission, then pass each pending curriculum/a11y check. */
  const runReview = async () => {
    setReviewing(true);
    const sub = await api.submitLessonForReview(r.id);
    const map: Record<string, "curriculum" | "accessibility"> = {};
    checks.forEach((c) => {
      const label = c.label.toLowerCase();
      map[c.label] = label.includes("access") || label.includes("a11y") || label.includes("aac") || label.includes("symbol") ? "accessibility" : "curriculum";
    });
    const results = await Promise.all(checks.map((c) => api.reviewLessonCheck(r.id, map[c.label], true)));
    setReviewing(false);
    if (sub.status === "success" && results.every((x) => x.status === "success")) {
      setChecks((prev) => prev.map((c) => ({ ...c, ok: true })));
      toast(t("review"), { tone: "success" });
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };

  const publish = async () => {
    setPublishing(true);
    const result = await api.publishLesson(r.id);
    if (result.status !== "success" || result.data?.published === false) {
      setPublishing(false);
      toast(tc("states.errorTitle"), { tone: "error" });
      return;
    }
    const audit = await api.auditLog({ action: "publish_lesson", subjectId: r.id, resource: "content" });
    setPublishing(false);
    if (audit.status !== "success") {
      toast(tc("states.errorTitle"), { tone: "error" });
      return;
    }
    setPublished(true);
    toast(t("published"), { tone: "success" });
  };

  return (
    <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-[18px] shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[200px] flex-1">
          <div className="mb-1 flex items-center gap-2">
            <span className="rounded-[6px] bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-extrabold" style={{ color: r.tutorColor }}>{r.tutor}</span>
            <span className="font-mono text-[11px] text-primary">{r.standard}</span>
          </div>
          <div className="text-sm font-extrabold text-[#1E293B]">{r.title}</div>
          <div className="mt-0.5 text-xs text-[#94A3B8]">{t("submittedBy", { author: r.author, when: r.when })}</div>
        </div>
        <div className="flex items-center gap-2">
          <div className="mr-1.5 flex flex-col gap-1.5">
            {checks.map((c) => <CheckRow key={c.label} c={c} />)}
          </div>
          <button type="button" disabled={reviewing} onClick={runReview} className="self-center rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 py-2 text-[12.5px] font-extrabold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-60">{t("review")}</button>
          <button type="button" disabled={published || publishing} onClick={publish}
            className={cn("self-center rounded-[10px] px-4 py-2 text-[12.5px] font-extrabold text-white", published ? "bg-emerald-600" : "bg-emerald-500 hover:bg-emerald-600")}>
            {published ? t("published") : t("publish")}
          </button>
        </div>
      </div>
    </div>
  );
}
function CheckRow({ c }: { c: ReviewCheck }) {
  return (
    <span className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: c.ok ? "#059669" : "#D97706" }}>
      {c.ok ? <Check className="size-3.5" strokeWidth={2.6} aria-hidden /> : <Clock className="size-3.5" aria-hidden />}{c.label}
    </span>
  );
}

/* ============================ shared ============================ */
function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-[16px] border border-[#EEF0F4] bg-white p-[18px] shadow-[0_4px_14px_rgba(15,23,42,0.03)]", className)}>{children}</div>;
}
function FieldLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">{children}</div>;
}
function Kpi({ k }: { k: EnterpriseKpi }) {
  return (
    <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-4">
      <div className="text-xs font-extrabold text-[#94A3B8]">{k.label}</div>
      <div className="mt-0.5 font-heading text-2xl font-bold" style={{ color: k.color }}>{k.value}</div>
    </div>
  );
}

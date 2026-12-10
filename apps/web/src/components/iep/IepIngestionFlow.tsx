"use client";

/**
 * IEP Ingestion flow (S1, WS7) — builds IepIngestion.dc.html against the
 * canonical assessment-svc document pipeline. The chosen file (.pdf, .txt, or
 * an image scan) uploads as REAL multipart through the BFF — no base64, no
 * client-side text reading. Server-side the upload is validated, malware-
 * scanned (fail-closed in production: infected ⇒ rejected, scanner down ⇒
 * upload held), stored, and deterministically extracted; scanned documents go
 * through the hardened OCR contract. Phases: upload → extracting → review
 * (per-item accept/edit/reject) → done (draft created). Nothing
 * auto-finalizes. Pipeline-state copy (scan held / infected / OCR
 * unavailable) comes verbatim from the server's honest error/extraction
 * messages, surfaced in the existing toast + banner slots.
 */
import * as React from "react";
import { browserReviewStore, OfficialReviewOwner } from "./OfficialReviewOwner";
import { usePendingOfficialReview } from "@/lib/onboarding/use-pending-official-review";
import { finishOfficialReview, matchesOfficialReview, readyForOfficialEvidence } from "@/lib/onboarding/official-record-review";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  ChevronLeft, Upload, FileText, Check, Pencil, X, ArrowRight, AlertTriangle, Lock,
} from "lucide-react";
import * as api from "@/lib/api";
import { importPrivateFamilyDraft, shareFamilyDraft } from "@/lib/api/iepCanonical";
import { documentedWeeklyMinutes, reviewedDate, suggestedReviewDate, type ReviewedImportSchedule } from "@/lib/iep/import-schedule";
import type { IepOfficialEvidenceResult } from "@/lib/api";
import type { IepIngestion, IepIngestionItem } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Spinner } from "@/components/states/Loading";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { classifyUploadOutcome, type UploadIssue } from "@/lib/onboarding/official-record-station";

type Phase = "upload" | "extracting" | "review" | "done";

const CONF_CHIP: Record<IepIngestionItem["confidence"], string> = {
  high: "bg-emerald-50 text-emerald-700",
  medium: "bg-amber-50 text-amber-700",
  low: "bg-orange-50 text-orange-700",
};
const CONF_KEY: Record<IepIngestionItem["confidence"], "conf.high" | "conf.medium" | "conf.low"> = {
  high: "conf.high", medium: "conf.medium", low: "conf.low",
};
const TYPE_CHIP: Record<IepIngestionItem["kind"], string> = {
  goal: "bg-action/10 text-action",
  service: "bg-teal-50 text-teal-700",
  accommodation: "bg-blue-50 text-blue-700",
  present_level: "bg-slate-100 text-slate-600",
};
const TYPE_KEY: Record<IepIngestionItem["kind"], "type.goal" | "type.service" | "type.accommodation" | "type.present_level"> = {
  goal: "type.goal", service: "type.service", accommodation: "type.accommodation", present_level: "type.present_level",
};

export function IepIngestionFlow({
  learnerId,
  backHref,
  variant = "page",
  finalizeVia = "draft",
  onFinalized,
}: {
  learnerId: string;
  backHref: string;
  /** "page": the standalone staff surface with its own header chrome.
   *  "embedded": no chrome — a host page (the onboarding official-record
   *  station) owns the heading, explanation, and completion state. */
  variant?: "page" | "embedded";
  /** "draft": web finalize → web-local DRAFT IEP (staff flow, unchanged).
   *  "officialRecord": assessment-svc's canonical finalize — reviewed claims
   *  become official-record evidence; guardian-capable, no draft IEP. */
  finalizeVia?: "draft" | "officialRecord" | "privateFamily";
  /** When provided, a successful finalize hands the final review state to the
   *  host instead of rendering the built-in done phase. */
  /**
   * Finalize callback. The SECOND argument is assessment-svc's own finalize
   * result — the canonical materialization counts — and is null for the
   * draft-IEP rail, which has no evidence result. A host that renders a
   * receipt must render it from THIS, not from the pre-finalize ingestion it
   * happens to be holding: the local `counts` are the last review state, not
   * what the ledger actually recorded (inserted vs replayed vs superseded).
   */
  onFinalized?: (ing: IepIngestion, evidence: IepOfficialEvidenceResult | null) => void;
}) {
  const t = useTranslations("iep.ingestion");
  const errorText = useErrorText();
  const submission = useTranslations("d1Routes.submission");
  const { toast } = useToast();
  const [phase, setPhase] = React.useState<Phase>("upload");
  const [ing, setIng] = React.useState<IepIngestion | null>(null);
  const [sourceText, setSourceText] = React.useState("");
  const official = finalizeVia === "officialRecord";
  const owner = React.useContext(OfficialReviewOwner);
  const pending = usePendingOfficialReview(api, browserReviewStore, learnerId, official ? owner : null);
  const actions = useTranslations("parent.journey.checklist.actions");
  const common = useTranslations("common.states");
  const privateFamily = finalizeVia === "privateFamily";
  const [savedDraftId, setSavedDraftId] = React.useState<string | null>(null);
  const [shared, setShared] = React.useState(false);
  const [denied, setDenied] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  // Persistent upload outcome (typed rejection / non-reviewable extraction) —
  // rendered inline on the upload phase so the honest state outlives a toast.
  const [issue, setIssue] = React.useState<UploadIssue | null>(null);

  async function resume() {
    setIssue(null);
    setPhase("extracting");
    const current = await pending.restore();
    if (!current) {
      setIssue({ kind: "error", serverMessage: common("errorBody") });
      setPhase("upload");
      return;
    }
    setIng(current);
    setSourceText(current.sourceText);
    setPhase("review");
  }

  async function submit(source: api.IepUploadSource, fileName: string) {
    if (!source.file && !source.text?.trim()) { toast(t("errors.empty"), { tone: "error" }); return; }
    setIssue(null);
    setPhase("extracting");
    const r = await api.createIepIngestion(learnerId, fileName, source, { privateFamily });
    if (r.status === "success" && r.data?.ingestion) {
      if (official && r.data.document?.scanStatus !== "clean") {
        setIssue({ kind: "error", serverMessage: t("errors.save") });
        setPhase("upload");
        return;
      }
      if (official && !matchesOfficialReview(r.data.ingestion, learnerId)) {
        setIssue({ kind: "error", serverMessage: null });
        setPhase("upload");
        return;
      }
      if (official) await pending.remember(r.data.ingestion.id);
      setIng(r.data.ingestion);
      setSourceText(r.data.ingestion.sourceText);
      setPhase("review");
      return;
    }
    const outcome = classifyUploadOutcome(r);
    if (outcome?.kind === "denied") { setDenied(true); setPhase("upload"); return; }
    // Typed rejections (magic_mismatch, pdf_encrypted, av_infected …) and
    // non-reviewable extraction states (no_text / ocr_required / unavailable)
    // stay visible inline; the extractionMessage renders VERBATIM.
    setIssue(outcome ?? { kind: "error", serverMessage: null });
    setPhase("upload");
  }

  async function decide(itemId: string, decision: IepIngestionItem["decision"], editedText?: string) {
    if (!ing || busy) return;
    setBusy(true);
    const r = await api.decideIngestionItem(ing.id, itemId, decision, editedText);
    if (official && ["FORBIDDEN", "UNAUTHENTICATED", "NOT_FOUND"].includes(r.error?.code ?? "")) {
      setDenied(true);
      await pending.clear(ing.id);
      setBusy(false);
      return;
    }
    setBusy(false);
    if (r.status === "success" && r.data && (!official || matchesOfficialReview(r.data, learnerId, ing.id))) setIng(r.data);
    else toast(errorText(r.error, t("errors.save")), { tone: "error" });
  }

  async function finish(schedule: ReviewedImportSchedule) {
    if (!ing || busy) return;
    setBusy(true);
    if (official) {
      const result = await finishOfficialReview(api, ing, learnerId);
      if (result.kind === "recorded" || result.kind === "denied") await pending.clear(ing.id);
      setBusy(false);
      if (result.kind === "recorded") {
        onFinalized?.(ing, result.evidence);
        setPhase("done");
      } else if (result.kind === "denied") {
        setDenied(true);
      } else {
        if (result.kind === "changed") {
          setIng(result.latest);
        }
        toast(result.kind === "changed" ? submission("refreshRequired") : t("errors.save"), { tone: "error" });
      }
      return;
    }
    if (privateFamily) {
      const result = await importPrivateFamilyDraft(learnerId, ing.id);
      setBusy(false);
      if (result.status === "success" && result.data) {
        setSavedDraftId(result.data.draft.id);
        setShared(Boolean(result.data.draft.sharedRequestId));
        setPhase("done");
      } else toast(errorText(result.error, t("errors.save")), { tone: "error" });
      return;
    }
    const r = await api.finalizeIepIngestion(ing.id, schedule);
    setBusy(false);
    if (r.status === "success") {
      if (onFinalized) onFinalized(ing, null);
      else setPhase("done");
      return;
    }
    toast(errorText(r.error, t("errors.finalize")), { tone: "error" });
  }

  async function share() {
    if (!savedDraftId || busy) return;
    setBusy(true);
    const result = await shareFamilyDraft(savedDraftId, { clientRequestId: `share-${savedDraftId}` });
    setBusy(false);
    if (result.status === "success") setShared(true);
    else toast(errorText(result.error, t("errors.save")), { tone: "error" });
  }

  if (denied) return <div className="p-6"><PermissionDenied title={t("denied")} /></div>;

  const stepIdx = phase === "done" ? 3 : phase === "review" ? 2 : 1;

  const body = (
    <>
      {phase === "upload" && pending.available && (
        <button type="button" className="rounded-md bg-action px-5 py-3 font-bold text-action-fg" onClick={() => void resume()}>
          {actions("resume")} · {t("step.review")}
        </button>
      )}
      {phase === "upload" && <UploadPhase onSubmit={submit} issue={issue} />}
      {phase === "extracting" && <ExtractingPhase />}
      {phase === "review" && ing && (
        <ReviewPhase key={ing.id} official={official} privateFamily={privateFamily} requireSchedule={finalizeVia === "draft"} ing={ing} sourceText={sourceText} busy={busy} onDecide={decide} onFinish={finish} />
      )}
      {phase === "done" && savedDraftId && (
        <section className="grid gap-3 rounded-lg border border-default bg-card p-6" aria-live="polite">
          <h2 className="font-heading text-xl font-bold text-ink">{t(shared ? "done.shared" : "done.privateTitle")}</h2>
          {!shared && <><p>{t("done.privateBody")}</p>
            <button className="justify-self-start rounded-md bg-action px-4 py-2 text-action-fg" disabled={busy} onClick={() => void share()}>{t("done.share")}</button></>}
          <Link href={backHref}>{t("back")}</Link>
        </section>
      )}
      {phase === "done" && !official && !privateFamily && ing && <DonePhase count={ing.counts.accepted} learnerHref={`/learners/${learnerId}/iep`} />}
    </>
  );

  if (variant === "embedded") {
    return (
      <div>
        {phase !== "done" && !official && (
          <div className="mb-4 flex justify-end">
            <Steps idx={stepIdx} labels={[t("step.upload"), t("step.review"), t("step.created")]} />
          </div>
        )}
        {body}
      </div>
    );
  }

  return (
    <div className="-mx-4 -my-7 min-h-screen bg-surface sm:-mx-6 sm:-my-8">
      <header className="border-b border-default bg-card">
        <div className="mx-auto max-w-[1300px] px-7 py-4">
          <Link href={backHref} className="mb-2.5 inline-flex items-center gap-1.5 rounded text-sm font-bold text-muted-faint hover:text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
            <ChevronLeft className="size-4" aria-hidden /> {t("back")}
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
              <p className="mt-0.5  text-muted-faint">{t("subtitle")}</p>
            </div>
            <Steps idx={stepIdx} labels={[t("step.upload"), t("step.review"), t("step.created")]} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1300px] px-7 pb-16 pt-6">{body}</main>
    </div>
  );
}

/** Inline, persistent upload-outcome banner: per-code copy for KNOWN typed
 * rejections, the server's message verbatim otherwise — never invented. */
function UploadIssueBanner({ issue }: { issue: UploadIssue }) {
  const t = useTranslations("iep.ingestion");
  let text: string;
  if (issue.kind === "not_reviewable") {
    // The server's extractionMessage travels VERBATIM; only a missing message
    // falls back to the generic extract copy.
    text = issue.message ?? t("errors.extract");
  } else if (issue.kind === "rejected") {
    text = issue.copyKey ? t(`reject.${issue.copyKey}`) : (issue.serverMessage ?? t("errors.extract"));
  } else if (issue.kind === "error") {
    text = issue.serverMessage ?? t("errors.extract");
  } else {
    // "denied" is handled by the flow's PermissionDenied screen before this
    // banner can render; keep an honest fallback anyway.
    text = t("denied");
  }
  return (
    <div role="alert" className="mt-3.5 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3.5">
      <AlertTriangle className="mt-px size-[19px] shrink-0 text-amber-600" aria-hidden />
      <div className="min-w-0 text-xs leading-relaxed text-amber-900">
        <p className="font-bold">{text}</p>
        {issue.kind === "not_reviewable" && (
          <p className="mt-1">{t("reject.pasteHint")}</p>
        )}
      </div>
    </div>
  );
}

function Steps({ idx, labels }: { idx: number; labels: string[] }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="progress">
      {labels.map((label, i) => {
        const n = i + 1;
        const state = n < idx ? "done" : n === idx ? "active" : "todo";
        return (
          <li key={label} className="flex min-w-0 flex-col items-center gap-1.5 text-center">
            <span aria-current={state === "active" ? "step" : undefined} className={cn(
              "grid size-6 place-items-center rounded-full text-xs font-bold",
              state === "done" && "bg-emerald-800 text-white",
              state === "active" && "bg-action text-action-fg",
              state === "todo" && "border-2 border-default bg-card text-muted-faint",
            )}>{state === "done" ? <Check className="size-3" aria-hidden /> : n}</span>
            <span className={cn("max-w-full whitespace-normal break-words text-xs font-bold", state === "todo" ? "text-muted-faint" : state === "done" ? "text-emerald-800" : "text-action")}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function UploadPhase({
  onSubmit,
  issue,
}: {
  onSubmit: (source: api.IepUploadSource, fileName: string) => void;
  issue: UploadIssue | null;
}) {
  const t = useTranslations("iep.ingestion");
  // A non-reviewable upload (no_text / ocr_required / unavailable) opens the
  // paste-text alternative straight away — the honest next step.
  const [pasting, setPasting] = React.useState(issue?.kind === "not_reviewable");
  const [text, setText] = React.useState("");
  const fileRef = React.useRef<HTMLInputElement>(null);

  function onFile(file: File | undefined) {
    if (!file) return;
    // The FILE goes up as multipart — the server validates, scans, stores,
    // and extracts. The client never reads or re-encodes the bytes.
    onSubmit({ file }, file.name);
  }

  return (
    <div className="mx-auto mt-6 max-w-[660px]">
      <input ref={fileRef} type="file" accept=".pdf,.txt,image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} aria-label={t("upload.choose")} />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="w-full rounded-lg border-2 border-dashed border-primary/30 bg-card px-8 py-12 text-center shadow-sm transition-colors hover:border-primary/50 hover:bg-action/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      >
        <span className="mx-auto mb-3.5 grid size-[62px] place-items-center rounded-2xl bg-action/10"><Upload className="size-7 text-action" aria-hidden /></span>
        <span className="block font-heading text-lg font-bold text-ink">{t("upload.drop")}</span>
        <span className="mt-1.5 block text-sm text-muted">{t("upload.hint")}</span>
        <span className="mt-4 inline-block rounded-md bg-action px-[22px] py-2.5 text-sm font-bold text-white ">{t("upload.choose")}</span>
      </button>

      {issue && <UploadIssueBanner issue={issue} />}

      <div className="mt-3.5 text-center">
        <button type="button" onClick={() => setPasting((v) => !v)} className="rounded text-sm font-bold text-action hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("upload.pasteToggle")}</button>
      </div>
      {pasting && (
        <div className="mt-3">
          <label htmlFor="iep-paste" className="sr-only">{t("upload.pasteToggle")}</label>
          <textarea id="iep-paste" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("upload.pastePlaceholder")} className="w-full rounded-lg border border-default bg-card p-3.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:outline-action" />
          <button type="button" onClick={() => onSubmit({ text }, "Pasted IEP.txt")} className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-action px-5 py-2.5 text-sm font-bold text-white  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("upload.extract")} <ArrowRight className="size-4" aria-hidden /></button>
        </div>
      )}

      <div className="mt-3.5 flex items-start gap-2.5 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3.5">
        <Lock className="mt-px size-[19px] shrink-0 text-blue-600" aria-hidden />
        <p className="text-xs leading-relaxed text-blue-900">{t("upload.secure")}</p>
      </div>
    </div>
  );
}

function ExtractingPhase() {
  const t = useTranslations("iep.ingestion");
  return (
    <div className="mx-auto mt-16 max-w-[520px] text-center" role="status" aria-live="polite">
      <div className="mx-auto mb-5 grid h-[150px] w-[120px] place-items-center overflow-hidden rounded-md border border-default bg-card shadow-lg motion-safe:animate-pulse">
        <FileText className="size-10 text-action/40" aria-hidden />
      </div>
      <div className="font-heading text-lg font-bold text-ink">{t("extracting.title")}</div>
      <p className="mt-1.5 flex items-center justify-center gap-2 text-sm text-muted"><Spinner className="size-4" /> {t("extracting.hint")}</p>
    </div>
  );
}

// Exported so the staff import-review route (`/staff/iep/import/:reviewId`)
// can compose this exact review step over an ingestion loaded by id —
// same per-item decision + finalize semantics, no fork.
export function ReviewPhase({
  ing, sourceText, busy, onDecide, onFinish, requireSchedule = false, privateFamily = false, official = false,
}: {
  ing: IepIngestion; sourceText: string; busy: boolean;
  onDecide: (id: string, d: IepIngestionItem["decision"], edited?: string) => void;
  onFinish: (schedule: ReviewedImportSchedule) => void;
  requireSchedule?: boolean; privateFamily?: boolean; official?: boolean;
}) {
  const t = useTranslations("iep.ingestion");
  const [reviewDate, setReviewDate] = React.useState(() => suggestedReviewDate(sourceText));
  const [weeklyMinutes, setWeeklyMinutes] = React.useState<Record<string, number>>({});
  const unresolved = ing.items.filter((item) =>
    item.kind === "service" && (item.decision === "accepted" || item.decision === "amended") &&
    documentedWeeklyMinutes(item.text) === null,
  );
  const scheduleReady = !requireSchedule || (reviewedDate(reviewDate) !== null && unresolved.every(({ id }) =>
    Number.isInteger(weeklyMinutes[id]) && weeklyMinutes[id] > 0 && weeklyMinutes[id] <= 10_080,
  ));
  const record = useTranslations("onboarding.officialRecord");
  const canFinish = official ? readyForOfficialEvidence(ing, ing.learnerId) : ing.counts.accepted > 0 && ing.counts.pending === 0 && scheduleReady;
  // Station 3 pin 4 allows EXACTLY one disabled control in the journey — this
  // Finalize — and only "with the reason in text beside it". Without the
  // sentence below it is just a dead button, which is the pattern the whole
  // design system removes, so the reason is rendered, not hidden in a title.
  const blockedReason = canFinish
    ? null
    : ing.counts.pending > 0
      ? t("review.finishBlocked", { count: ing.counts.pending })
      : ing.counts.accepted === 0 ? t("review.finishNoAccepted") : t("review.confirmSchedule");
  return (
    <>
      {requireSchedule && (
        <fieldset className="mb-4 grid gap-3 rounded-md border border-default bg-card p-4">
          <legend className="font-semibold text-ink">{t("review.confirmSchedule")}</legend>
          <label className="grid gap-1 text-sm">{t("review.documentDate")}
            <input className="max-w-xs rounded border border-default p-2" type="date" value={reviewDate} onChange={(event) => setReviewDate(event.target.value)} />
          </label>
          {unresolved.map((item) => (
            <label key={item.id} className="grid gap-1 text-sm">
              {t("review.verifiedMinutes", { service: item.text })}
              <input type="number" min={1} max={10_080} step={1} className="max-w-xs rounded border border-default p-2"
                value={weeklyMinutes[item.id] || ""} onChange={(event) => setWeeklyMinutes({ ...weeklyMinutes, [item.id]: Number(event.target.value) })} />
            </label>
          ))}
        </fieldset>
      )}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded-pill bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">{t("review.accepted", { count: ing.counts.accepted })}</span>
          <span className="rounded-pill bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">{t("review.pending", { count: ing.counts.pending })}</span>
          <span className="rounded-pill bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500">{t("review.rejected", { count: ing.counts.rejected })}</span>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {blockedReason ? (
            <p id="iep-finish-reason" className="text-xs font-bold text-journey-status-decision-fg">
              {blockedReason}
            </p>
          ) : null}
          <button type="button" onClick={() => onFinish({ reviewDate, weeklyMinutes })} disabled={!canFinish || busy} aria-disabled={!canFinish || busy}
            aria-describedby={blockedReason ? "iep-finish-reason" : undefined}
            className={cn("inline-flex items-center gap-1.5 rounded-md px-5 py-2.5 font-heading text-sm font-bold", canFinish && !busy ? "bg-action text-action-fg " : "cursor-not-allowed bg-default text-muted-faint")}>
            {official ? record("title") : t(privateFamily ? "review.savePrivate" : "review.create")} <ArrowRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <section aria-label={t("source.title")} className="sticky top-[140px] overflow-hidden rounded-2xl border border-default bg-card shadow-sm">
          <div className="flex items-center gap-2 border-b border-default px-4 py-3 text-sm font-bold text-muted"><FileText className="size-4 text-muted-faint" aria-hidden /> {ing.fileName}</div>
          {/* The GET ingestion route deliberately does NOT re-serve the stored
              text (iep-documents.ts: "the stored bytes never re-enter read
              paths here"), so a composed review — the staff import screen —
              has no source text to show. Say so rather than rendering an
              empty pane that reads as a failed load. */}
          {sourceText.trim().length > 0 ? (
            <pre className="max-h-[520px] overflow-y-auto whitespace-pre-wrap p-5 text-xs leading-relaxed text-slate-700">{sourceText}</pre>
          ) : (
            <p className="p-5 text-xs leading-relaxed text-muted">{t("source.unavailable")}</p>
          )}
        </section>

        <div className="flex flex-col gap-3">
          {ing.items.map((it) => <ReviewItem key={it.id} it={it} onDecide={onDecide} />)}
        </div>
      </div>
    </>
  );
}

function ReviewItem({
  it, onDecide,
}: {
  it: IepIngestionItem;
  onDecide: (id: string, d: IepIngestionItem["decision"], edited?: string) => void;
}) {
  const t = useTranslations("iep.ingestion");
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(it.text);
  const decided = it.decision !== "pending";
  const badge = it.decision === "accepted" ? t("badge.accepted") : it.decision === "amended" ? t("badge.amended") : it.decision === "rejected" ? t("badge.rejected") : "";

  return (
    <div className={cn("rounded-2xl border bg-card p-4 shadow-sm", it.decision === "rejected" ? "border-default opacity-60" : decided ? "border-emerald-200" : "border-default")}>
      <div className="mb-2 flex items-start justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("rounded-md px-2 py-0.5 text-xs font-bold", TYPE_CHIP[it.kind])}>{t(TYPE_KEY[it.kind])}</span>
          <span className={cn("rounded-md px-2 py-0.5 text-xs font-bold", CONF_CHIP[it.confidence])}>{t(CONF_KEY[it.confidence])}</span>
        </div>
        {decided && <span className="rounded-pill bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">{badge}</span>}
      </div>

      {editing ? (
        <>
          <label htmlFor={`edit-${it.id}`} className="sr-only">{t("item.edit")}</label>
          <textarea id={`edit-${it.id}`} rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} className="w-full resize-y rounded-md border border-primary/30 bg-action/10 p-2.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:outline-action" />
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={() => { onDecide(it.id, "amended", draft); setEditing(false); }} className="rounded-md bg-action px-4 py-2 text-xs font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("item.save")}</button>
            <button type="button" onClick={() => { setDraft(it.text); setEditing(false); }} className="rounded px-2.5 py-2 text-xs font-bold text-muted-faint focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("item.cancel")}</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm leading-snug text-ink">{it.text}</p>
          {it.flag && !decided && (
            <div className="mt-2.5 flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-700">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden /> {it.flag}
            </div>
          )}
          {!decided ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => onDecide(it.id, "accepted")} className="inline-flex items-center gap-1.5 rounded-md bg-emerald-800 px-4 py-2 text-xs font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"><Check className="size-3.5" aria-hidden /> {t("item.accept")}</button>
              <button type="button" onClick={() => { setDraft(it.text); setEditing(true); }} className="inline-flex items-center gap-1.5 rounded-md border border-default bg-card px-3.5 py-2 text-xs font-bold text-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"><Pencil className="size-3.5" aria-hidden /> {t("item.edit")}</button>
              <button type="button" onClick={() => onDecide(it.id, "rejected")} className="inline-flex items-center gap-1.5 rounded px-2.5 py-2 text-xs font-bold text-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"><X className="size-3.5" aria-hidden /> {t("item.reject")}</button>
            </div>
          ) : (
            <button type="button" onClick={() => onDecide(it.id, "pending")} className="mt-2 rounded text-xs font-bold text-muted-faint hover:text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("item.undo")}</button>
          )}
        </>
      )}
    </div>
  );
}

function DonePhase({ count, learnerHref }: { count: number; learnerHref: string }) {
  const t = useTranslations("iep.ingestion");
  return (
    <div className="mx-auto mt-12 max-w-[520px] rounded-lg border border-default bg-card px-8 py-10 text-center shadow-lg" role="status">
      <div className="mx-auto mb-3.5 grid size-[70px] place-items-center rounded-full bg-emerald-50"><Check className="size-9 text-emerald-500" aria-hidden /></div>
      <h2 className="font-heading text-xl font-bold text-ink">{t("done.title")}</h2>
      <p className="mx-auto mt-2 max-w-[40ch] text-sm leading-relaxed text-muted">{t("done.body", { count })}</p>
      <Link href={learnerHref} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-action px-6 py-3.5 font-heading text-base font-semibold text-white  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
        {t("done.open")} <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

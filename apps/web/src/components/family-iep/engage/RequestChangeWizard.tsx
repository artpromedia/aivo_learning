"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, LifeBuoy, MessageCircle, Puzzle, Target, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";
import { useRouter } from "next/navigation";
import {
  createFamilyRequest,
  getCanonicalFamilyOverview,
  isCanonicalNotEnabled,
  newClientRequestId,
} from "@/lib/api/iepCanonical";
import { useErrorText } from "@/lib/errors/useErrorText";
import { FamilyRequestList } from "./FamilyRequestList";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { FamilyAskAgent } from "@/components/iep-canonical/FamilyAskAgent";
import {
  REQUEST_TOPIC_KEYS,
  type RequestTopicKey,
  clearRequestDraft,
  loadRequestDraft,
  saveRequestDraft,
} from "./drafts";

/**
 * W5 §6.4 "Request a change" — the 3-step grammar (what to change → your
 * words/evidence → review) as an HONEST prepare-and-bring surface.
 *
 * Endpoint reality (recorded in backend-dependency-ledger.md): the canonical
 * plane has NO family-scoped change-request write. `POST
 * /plans/:planId/recommendations` accepts staff/service callers only (the
 * `parent_request` origin value exists in the contract but no route accepts
 * it), meeting creation is `requireStaffOnLearner`, and the legacy
 * `proposal/:id/agree` route is `iep:write` + retired at cutover. So this
 * wizard NEVER pretends to submit: the review step yields printable /
 * copyable content to bring to the team, plus the REAL governed-agent entry
 * (`FamilyAskAgent`, `parent_explanation` mode) for asking about it now.
 * Drafts stay on this device only, and the copy says so.
 */
const TOPIC_ICON: Record<RequestTopicKey, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  goal: Target,
  support: LifeBuoy,
  service: Puzzle,
  child: UserRound,
  meeting: CalendarDays,
  other: MessageCircle,
};

const TOPIC_LABEL_KEY: Record<RequestTopicKey, string> = {
  goal: "topicGoal",
  support: "topicSupport",
  service: "topicService",
  child: "topicChild",
  meeting: "topicMeeting",
  other: "topicOther",
};

const STEP_COUNT = 3;

export function RequestChangeWizard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.engage.request");
  const tc = useTranslations("familyIep.engage.common");

  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);

  const [step, setStep] = React.useState(0);
  const [topic, setTopic] = React.useState<RequestTopicKey | null>(null);
  const [concern, setConcern] = React.useState("");
  const [evidence, setEvidence] = React.useState("");
  const [validationMsg, setValidationMsg] = React.useState<string | null>(null);
  const [copyMsg, setCopyMsg] = React.useState<string | null>(null);
  const [clientRequestId, setClientRequestId] = React.useState<string | null>(null);
  const [clientRequestFor, setClientRequestFor] = React.useState<string | null>(null);
  const [sending, setSending] = React.useState(false);
  const [sendError, setSendError] = React.useState<string | null>(null);
  const router = useRouter();
  const errorText = useErrorText();
  const stepHeadingRef = React.useRef<HTMLHeadingElement | null>(null);
  const mountedRef = React.useRef(false);

  // Restore any on-device draft once.
  React.useEffect(() => {
    const draft = loadRequestDraft(learnerId);
    if (draft) {
      setTopic(draft.topic);
      setConcern(draft.concern);
      setEvidence(draft.evidence);
      setClientRequestId(draft.clientRequestId);
      setClientRequestFor(draft.clientRequestFor ?? null);
    }
    mountedRef.current = true;
  }, [learnerId]);

  // Persist locally on every change (after initial restore).
  React.useEffect(() => {
    if (!mountedRef.current) return;
    saveRequestDraft(learnerId, { topic, concern, evidence, clientRequestId, clientRequestFor });
  }, [learnerId, topic, concern, evidence, clientRequestId, clientRequestFor]);

  // Keyboard flow: on step change, move focus to the step heading.
  React.useEffect(() => {
    stepHeadingRef.current?.focus();
  }, [step]);

  if (overviewResult.status === "loading") {
    return (
      <div className="p-7">
        <Loading label={tc("loading")} />
      </div>
    );
  }
  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) return <NotEnabledState />;
    return (
      <div className="p-7">
        <ErrorState title={tc("errorTitle")} body={tc("errorBody")} onRetry={overviewResult.reload} />
      </div>
    );
  }
  const overview = overviewResult.data;
  if (!overview) return null;

  function goNext() {
    setCopyMsg(null);
    if (step === 0 && topic === null) {
      setValidationMsg(t("step1Hint"));
      return;
    }
    if (step === 1 && concern.trim() === "") {
      setValidationMsg(t("concernNeeded"));
      return;
    }
    setValidationMsg(null);
    setStep((s) => Math.min(s + 1, STEP_COUNT - 1));
  }
  function goBack() {
    setValidationMsg(null);
    setCopyMsg(null);
    setStep((s) => Math.max(s - 1, 0));
  }

  function composedText(): string {
    const lines = [t("printedHeading")];
    if (overview?.learnerName) lines.push(t("printedFor", { name: overview.learnerName }));
    if (topic) lines.push(`${t("reviewTopicLabel")}: ${t(TOPIC_LABEL_KEY[topic])}`);
    lines.push("", concern.trim());
    if (evidence.trim() !== "") lines.push("", `${t("reviewEvidenceLabel")}:`, evidence.trim());
    return lines.join("\n");
  }

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(composedText());
      setCopyMsg(t("copied"));
    } catch {
      setCopyMsg(t("copyFailed"));
    }
  }

  async function onSend() {
    if (!topic || concern.trim() === "" || sending || !overview) return;
    // One key per logical request, persisted with the draft before the first
    // attempt: a retry after a lost response replays the same request.
    // Reused only for the identical payload: an edit after a lost response is
    // a new request, not an idempotency conflict with the old one.
    const fp = JSON.stringify([topic, concern.trim(), evidence.trim(), overview.version?.id ?? null]);
    const key = clientRequestId && clientRequestFor === fp ? clientRequestId : newClientRequestId("fr");
    if (key !== clientRequestId) {
      setClientRequestId(key);
      setClientRequestFor(fp);
      saveRequestDraft(learnerId, { topic, concern, evidence, clientRequestId: key, clientRequestFor: fp });
    }
    setSending(true);
    setSendError(null);
    const result = await createFamilyRequest(learnerId, {
      clientRequestId: key,
      topic,
      concern: concern.trim(),
      ...(evidence.trim() !== "" ? { evidence: evidence.trim() } : {}),
      ...(overview.version?.id ? { versionId: overview.version.id } : {}),
    });
    setSending(false);
    const created = result.status === "success" ? result.data?.request : undefined;
    if (created?.id) {
      // The draft is cleared only once the service has persisted (or replayed) the request.
      clearRequestDraft(learnerId);
      router.push(`/family/${learnerId}/requests/${encodeURIComponent(created.id)}`);
      return;
    }
    const code = result.status === "error" ? result.error?.code : undefined;
    if (code === "no_iep_plan") setSendError(t("sendNoPlan"));
    else if (code === "idempotency_key_conflict") setSendError(t("sendKeyConflict"));
    else setSendError(errorText(result.status === "error" ? result.error : undefined, t("sendFailed")));
  }

  function onClearDraft() {
    clearRequestDraft(learnerId);
    setClientRequestId(null);
    setSendError(null);
    setTopic(null);
    setConcern("");
    setEvidence("");
    setValidationMsg(null);
    setCopyMsg(null);
    setStep(0);
  }

  const stepTitles = [t("step1Title"), t("step2Title"), t("step3Title")];

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-5 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
      <FamilyPageHeader
        title={t("title")}
        description={t("intro")}
        backHref={`/family/${learnerId}/iep`}
        backLabel={tc("backToPlan")}
      />

      <FamilyRequestList learnerId={learnerId} />

      {/* Honest progress: exactly the real number of steps. */}
      <div aria-label={t("stepLabel", { current: step + 1, total: STEP_COUNT })} role="img" className="flex gap-1.5">
        {Array.from({ length: STEP_COUNT }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className="h-[7px] rounded-full"
            style={{
              flex: i === step ? 2 : 1,
              backgroundColor: i < step ? "var(--success)" : i === step ? "var(--action-bg)" : "var(--border-subtle)",
            }}
          />
        ))}
      </div>

      <h2 ref={stepHeadingRef} tabIndex={-1} className="font-heading text-lg font-bold text-ink outline-none">
        {stepTitles[step]}
      </h2>

      {step === 0 && (
        <div className="flex flex-col gap-2.5">
          <p className="text-xs font-semibold text-muted">{t("step1Hint")}</p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {REQUEST_TOPIC_KEYS.map((key) => {
              const selected = topic === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setTopic(key);
                    setValidationMsg(null);
                  }}
                  className={`flex min-h-[56px] w-full items-center gap-2.5 rounded-md border px-4 py-3 text-left text-base font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action ${selected ? "border-action bg-canvas-cool" : "border-default bg-card"}`}
                >
                  {React.createElement(TOPIC_ICON[key], { className: "size-5 shrink-0 text-action", "aria-hidden": true })}
                  {t(TOPIC_LABEL_KEY[key])}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="flex flex-col gap-3">
          <p className="text-xs font-semibold text-muted">{t("step2Hint")}</p>
          <label className="flex flex-col gap-1.5 text-xs font-extrabold text-ink">
            {t("concernLabel")}
            <textarea
              value={concern}
              onChange={(e) => {
                setConcern(e.target.value);
                setValidationMsg(null);
              }}
              rows={5}
              placeholder={t("concernPlaceholder")}
              className="rounded-input border border-default bg-card p-3 text-sm font-semibold text-ink"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-extrabold text-ink">
            {t("evidenceLabel")}
            <textarea
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              rows={3}
              placeholder={t("evidencePlaceholder")}
              className="rounded-input border border-default bg-card p-3 text-sm font-semibold text-ink"
            />
          </label>
          <p className="rounded-input border border-subtle bg-surface px-3 py-2 text-xs font-bold text-ink-2">
            {t("draftNotice")}
          </p>
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-3.5">
          <section aria-label={t("step3Title")} className="flex flex-col gap-2.5 rounded-card border border-default bg-card p-4">
            <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("printedHeading")}</div>
            {overview.learnerName && (
              <div className="text-sm font-bold text-ink">{t("printedFor", { name: overview.learnerName })}</div>
            )}
            {topic && (
              <div className="text-sm font-bold text-ink">
                <span className="text-muted">{t("reviewTopicLabel")}: </span>
                {t(TOPIC_LABEL_KEY[topic])}
              </div>
            )}
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("reviewConcernLabel")}</div>
              <p className="mt-1 whitespace-pre-wrap rounded-input bg-surface p-3 text-sm font-semibold leading-relaxed text-ink">
                {concern.trim()}
              </p>
            </div>
            {evidence.trim() !== "" && (
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("reviewEvidenceLabel")}</div>
                <p className="mt-1 whitespace-pre-wrap rounded-input bg-surface p-3 text-sm font-semibold leading-relaxed text-ink">
                  {evidence.trim()}
                </p>
              </div>
            )}
          </section>

          <p className="text-xs font-semibold leading-relaxed text-ink-2">{t("sendNote")}</p>
          {sendError && (
            <p role="alert" className="text-xs font-bold text-error" data-send-error>
              {sendError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void onSend()}
              disabled={sending}
              aria-busy={sending}
              className="min-h-[48px] rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {sending ? t("sending") : t("sendAction")}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[48px] rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool"
            >
              {t("printAction")}
            </button>
            <button
              type="button"
              onClick={() => void onCopy()}
              className="min-h-[48px] rounded-pill border border-default bg-card px-4 text-sm font-extrabold text-ink-2"
            >
              {t("copyAction")}
            </button>
            <button
              type="button"
              onClick={onClearDraft}
              className="min-h-[48px] rounded-pill border border-default bg-card px-4 text-sm font-extrabold text-muted"
            >
              {t("clearDraft")}
            </button>
          </div>
          {copyMsg && (
            <p role="status" className="text-xs font-bold text-ink-2">
              {copyMsg}
            </p>
          )}

          <section className="flex flex-col gap-2 rounded-card border border-default bg-card p-4">
            <h3 className="text-sm font-extrabold text-ink">{tc("askTitle")}</h3>
            <p className="text-xs font-semibold leading-relaxed text-ink-2">{tc("askBody")}</p>
            <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version?.id ?? null} />
          </section>
        </div>
      )}

      {validationMsg && (
        <p role="alert" className="text-xs font-bold text-error">
          {validationMsg}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {step > 0 && (
          <button
            type="button"
            onClick={goBack}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool"
          >
            <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />{t("back")}
          </button>
        )}
        {step < STEP_COUNT - 1 && (
          <button
            type="button"
            onClick={goNext}
            className="min-h-[44px] rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {step === 0 ? t("continue") : t("review")}
          </button>
        )}
      </div>
    </div>
  );
}

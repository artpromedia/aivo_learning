"use client";

/**
 * W5 §6.5 "Track my request" (`/family/:learnerId/requests/:requestId`) over
 * the B06 canonical family-request resource.
 *
 *   - Everything shown is read from `GET /family-requests/:id` (request +
 *     append-only history). After every write the resource is re-read, so the
 *     page only ever shows what the service persisted.
 *   - Mutations send `expectedVersion`; a 409 `stale_version` or
 *     `illegal_transition` re-reads and explains instead of retrying blindly.
 *     Each action attempt carries one `clientRequestId`, reused on retry.
 *   - Family actions follow the server's state machine: reply while open,
 *     amend only before review starts, withdraw while open.
 *   - A request is not consent, not a signature, and not a plan change.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { FamilyCanonicalErrorState, FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";
import {
  familyRequestPlainStatus,
  isAccessRevokedError,
  isServiceUnavailableError,
  isSessionExpiredError,
} from "@/components/family-iep/home/familyHomeState";
import {
  getFamilyRequest,
  isCanonicalNotEnabled,
  isOpenFamilyRequestState,
  newClientRequestId,
  transitionFamilyRequest,
  type FamilyRequestAction,
  type FamilyRequestTransitionInput,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Loading } from "@/components/states/Loading";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { fmtDateTime, isPermissionDenied } from "@/components/family-iep/decide/shared";
import { WritingAssistPanel } from "@/components/iep/WritingAssistPanel";

const KNOWN_KINDS = new Set([
  "submitted",
  "amended",
  "family_reply",
  "withdrawn",
  "acknowledged",
  "review_started",
  "staff_response",
  "closed",
]);

export function FamilyRequestTracker({ learnerId, requestId }: { learnerId: string; requestId: string }) {
  const t = useTranslations("familyIep.engage.track");
  const tc = useTranslations("familyIep.engage.common");
  const errorText = useErrorText();
  const result = useResult(() => getFamilyRequest(requestId), [requestId], {
    identity: [learnerId, requestId],
  });

  const [replyText, setReplyText] = React.useState("");
  const [amending, setAmending] = React.useState(false);
  const [amendConcern, setAmendConcern] = React.useState("");
  const [amendEvidence, setAmendEvidence] = React.useState("");
  const [busy, setBusy] = React.useState<FamilyRequestAction | null>(null);
  const [notice, setNotice] = React.useState<{ tone: "ok" | "error"; text: string } | null>(null);
  // One idempotency key per pending action; cleared once the service confirms it.
  const pendingKeys = React.useRef<Record<string, string>>({});

  React.useEffect(() => {
    setReplyText("");
    setAmending(false);
    setAmendConcern("");
    setAmendEvidence("");
    setBusy(null);
    setNotice(null);
    pendingKeys.current = {};
  }, [learnerId, requestId]);

  const header = (
    <FamilyPageHeader title={t("title")} backHref={`/family/${learnerId}/request`} backLabel={t("backToRequests")} />
  );

  if (result.status === "loading") {
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-5 px-4 py-6 sm:px-6">
        {header}
        <Loading label={tc("loading")} />
      </div>
    );
  }
  const detail = result.status === "success" ? result.data : undefined;
  if (result.status === "error" || !detail || detail.request.learnerId !== learnerId) {
    const err = result.status === "error" ? result.error : undefined;
    if (err && isCanonicalNotEnabled(err)) return <NotEnabledState />;
    const missing = err ? err.code === "family_request_not_found" || err.code === "SVC_404" : true;
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-5 px-4 py-6 sm:px-6">
        {header}
        {err && isSessionExpiredError(err) ? (
          <FamilyCanonicalErrorState error={err} fallbackTitle={tc("errorTitle")} />
        ) : err && isPermissionDenied(err) ? (
          <div role="alert" data-error-kind="access-denied" className="rounded-card border border-default bg-surface p-4">
            <h2 className="text-sm font-extrabold text-ink">{t("deniedTitle")}</h2>
            <p className="mt-1 text-sm font-semibold text-ink-2">{t("deniedBody")}</p>
          </div>
        ) : missing && (!err || !isServiceUnavailableError(err)) ? (
          <div role="status" className="rounded-card border border-default bg-surface p-4">
            <h2 className="text-sm font-extrabold text-ink">{t("notFoundTitle")}</h2>
            <p className="mt-1 text-sm font-semibold text-ink-2">{t("notFoundBody")}</p>
          </div>
        ) : (
          <FamilyCanonicalErrorState
            error={err}
            fallbackTitle={tc("errorTitle")}
            fallbackBody={tc("errorBody")}
            onRetry={result.reload}
          />
        )}
      </div>
    );
  }

  const { request, history } = detail;
  const open = isOpenFamilyRequestState(request.state);
  const canAmend = request.state === "submitted" || request.state === "acknowledged";
  const awaitingSchoolResponse =
    request.state === "submitted" || request.state === "acknowledged" || request.state === "in_review";

  async function act(action: FamilyRequestAction, input: Omit<FamilyRequestTransitionInput, "expectedVersion" | "clientRequestId">) {
    if (busy) return;
    // One key per (action, payload): a lost response replays the same write,
    // but an edited reply is a new write, never a replay of the old text.
    const slot = `${action}:${JSON.stringify(input)}`;
    const key = pendingKeys.current[slot] ?? newClientRequestId(`fr-${action}`);
    pendingKeys.current[slot] = key;
    setBusy(action);
    setNotice(null);
    const res = await transitionFamilyRequest(request.id, action, {
      ...input,
      expectedVersion: request.version,
      clientRequestId: key,
    });
    setBusy(null);
    if (res.status === "success") {
      delete pendingKeys.current[slot];
      if (action === "reply") setReplyText("");
      if (action === "amend") setAmending(false);
      setNotice({ tone: "ok", text: t("saved") });
      result.reload();
      return;
    }
    if (isAccessRevokedError(res.error)) {
      delete pendingKeys.current[slot];
      setReplyText("");
      setAmending(false);
      result.reload();
      return;
    }
    if (isSessionExpiredError(res.error)) {
      setNotice({ tone: "error", text: "Your session has expired. Please sign in again and retry." });
      return;
    }
    const code = res.error?.code;
    if (code === "stale_version" || code === "illegal_transition") {
      delete pendingKeys.current[slot];
      setNotice({ tone: "error", text: t(code === "stale_version" ? "staleVersion" : "illegalTransition") });
      result.reload();
      return;
    }
    setNotice({ tone: "error", text: errorText(res.error, t("actionFailed")) });
  }

  const kindLabel = (kind: string) => t(`kind_${KNOWN_KINDS.has(kind) ? kind : "other"}`);

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-5 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
      {header}

      <section className="rounded-card border border-default bg-card p-4" data-request-state={request.state}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-ink">
            {t("referenceLine", { reference: request.reference })}
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-pill border border-default px-2.5 py-0.5 text-xs font-extrabold text-ink">
              {t(`state_${request.state}`)}
            </span>
            {awaitingSchoolResponse && (
              <span
                data-plain-status="awaiting_school_response"
                className="rounded-pill border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-900"
              >
                {familyRequestPlainStatus(request.state)}
              </span>
            )}
          </div>
        </div>
        <p className="mt-1 text-xs font-semibold text-ink-2">
          {t("sentLine", { date: fmtDateTime(request.createdAt) ?? request.createdAt, topic: t(`topic_${request.topic}`) })}
        </p>
        {!request.routed && open && <p className="mt-1 text-xs font-semibold text-ink-2">{t("notRouted")}</p>}
        <div className="mt-3 text-xs font-extrabold uppercase tracking-wide text-muted">{t("concernLabel")}</div>
        <p className="mt-1 whitespace-pre-wrap rounded-input bg-surface p-3 text-sm font-semibold text-ink">{request.concern}</p>
        {request.evidence.trim() !== "" && (
          <>
            <div className="mt-3 text-xs font-extrabold uppercase tracking-wide text-muted">{t("evidenceLabel")}</div>
            <p className="mt-1 whitespace-pre-wrap rounded-input bg-surface p-3 text-sm font-semibold text-ink">{request.evidence}</p>
          </>
        )}
        <p className="mt-3 text-xs font-semibold text-ink-2">{t("notConsent")}</p>
      </section>

      <section aria-labelledby="family-request-history" className="rounded-card border border-default bg-card p-4">
        <h2 id="family-request-history" className="text-sm font-extrabold text-ink">
          {t("historyTitle")}
        </h2>
        <ol className="mt-2 space-y-2">
          {history.map((e) => (
            <li key={e.seq} className="text-sm" data-request-event={e.kind}>
              <div className="text-xs font-bold text-ink-2">
                {kindLabel(e.kind)} · {e.actorSide === "staff" ? t("bySchool") : t("byYou")} ·{" "}
                {fmtDateTime(e.createdAt) ?? e.createdAt}
              </div>
              {e.body && <p className="mt-0.5 whitespace-pre-wrap font-semibold text-ink">{e.body}</p>}
            </li>
          ))}
        </ol>
      </section>

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`text-xs font-bold ${notice.tone === "error" ? "text-error" : "text-ink-2"}`}>
          {notice.text}
        </p>
      )}

      {open && (
        <section className="flex flex-col gap-2 rounded-card border border-default bg-card p-4">
          <label htmlFor="family-request-reply" className="text-sm font-extrabold text-ink">
            {t("replyLabel")}
          </label>
          <textarea
            id="family-request-reply"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            maxLength={4000}
            rows={3}
            className="rounded-input border border-default bg-card p-3 text-sm text-ink"
          />
          <WritingAssistPanel
            learnerId={learnerId}
            purpose="family_reply"
            recipientLabel="School IEP team (added to this tracked request thread)"
            currentText={replyText}
            onApplyText={setReplyText}
            threadRequestId={request.id}
            baseVersionId={request.versionId ?? null}
            testIdPrefix="family-reply-assist"
          />
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={busy !== null || replyText.trim() === ""}
              onClick={() => void act("reply", { body: replyText.trim() })}
              className="min-h-[44px] rounded-sm bg-action px-4 text-sm font-semibold text-action-fg disabled:opacity-60"
            >
              {busy === "reply" ? t("sending") : t("replyAction")}
            </button>
            {canAmend && !amending && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  setAmendConcern(request.concern);
                  setAmendEvidence(request.evidence);
                  setAmending(true);
                }}
                className="min-h-[44px] rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink"
              >
                {t("amendAction")}
              </button>
            )}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                if (window.confirm(t("withdrawConfirm"))) void act("withdraw", {});
              }}
              className="min-h-[44px] rounded-sm border border-default bg-card px-4 text-sm font-semibold text-error"
            >
              {busy === "withdraw" ? t("sending") : t("withdrawAction")}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink"
            >
              {t("printAction")}
            </button>
          </div>
        </section>
      )}

      {open && canAmend && amending && (
        <section className="flex flex-col gap-2 rounded-card border border-default bg-card p-4">
          <label htmlFor="family-request-amend-concern" className="text-sm font-extrabold text-ink">
            {t("concernLabel")}
          </label>
          <textarea
            id="family-request-amend-concern"
            value={amendConcern}
            onChange={(e) => setAmendConcern(e.target.value)}
            maxLength={4000}
            rows={4}
            className="rounded-input border border-default bg-card p-3 text-sm text-ink"
          />
          <label htmlFor="family-request-amend-evidence" className="text-sm font-extrabold text-ink">
            {t("evidenceLabel")}
          </label>
          <textarea
            id="family-request-amend-evidence"
            value={amendEvidence}
            onChange={(e) => setAmendEvidence(e.target.value)}
            maxLength={4000}
            rows={3}
            className="rounded-input border border-default bg-card p-3 text-sm text-ink"
          />
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={busy !== null || amendConcern.trim() === ""}
              onClick={() => void act("amend", { concern: amendConcern.trim(), evidence: amendEvidence.trim() })}
              className="min-h-[44px] rounded-sm bg-action px-4 text-sm font-semibold text-action-fg disabled:opacity-60"
            >
              {busy === "amend" ? t("sending") : t("amendSave")}
            </button>
            <button
              type="button"
              onClick={() => setAmending(false)}
              className="min-h-[44px] rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink"
            >
              {t("cancel")}
            </button>
          </div>
        </section>
      )}

      {!open && (
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-[44px] rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink"
        >
          {t("printAction")}
        </button>
      )}
    </div>
  );
}

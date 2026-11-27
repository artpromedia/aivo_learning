"use client";

/**
 * Staff inbox for family requests (`/iep/family-requests`) over B06:
 * `GET /family-requests/queue`, `GET /family-requests/:id`, and the staff
 * transitions acknowledge / start-review / respond / close. Every write
 * sends `expectedVersion` and one `clientRequestId`, then re-reads; a 409
 * re-reads and explains instead of retrying blindly. A family request is not
 * a recommendation, consent, or a signature and changes no plan content.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  getFamilyRequest,
  resumeIepDraft,
  importIntoIepDraft,
  isCanonicalNotEnabled,
  isOpenFamilyRequestState,
  listFamilyRequestQueue,
  newClientRequestId,
  transitionFamilyRequest,
  type FamilyRequestAction,
  type FamilyRequestWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { WritingAssistPanel } from "@/components/iep/WritingAssistPanel";
import { fmtDateTime, isPermissionDenied, newestFirst } from "@/components/family-iep/decide/shared";
import {
  STAFF_DANGER_BUTTON,
  STAFF_LABEL,
  STAFF_LINK,
  STAFF_PRIMARY_BUTTON,
  STAFF_ROW,
  STAFF_SECONDARY_BUTTON,
  STAFF_TEXTAREA,
  StaffChip,
  StaffPage,
  StaffPageHeader,
  StaffSection,
} from "@/components/staff-iep/ui/StaffPage";

const KNOWN_KINDS = new Set(["submitted", "amended", "family_reply", "withdrawn", "acknowledged", "review_started", "staff_response", "closed"]);

export function FamilyRequestQueue() {
  const t = useTranslations("staffIep.familyRequests");
  const queue = useResult(() => listFamilyRequestQueue(), []);
  const [selected, setSelected] = React.useState<string | null>(null);

  let body: React.ReactNode;
  if (queue.status === "loading") body = <Loading label={t("loading")} />;
  else if (queue.status === "error") {
    if (isCanonicalNotEnabled(queue.error)) return <NotEnabledState />;
    body = isPermissionDenied(queue.error) ? (
      <p role="status" className="text-sm font-semibold text-ink-2">{t("deniedBody")}</p>
    ) : (
      <ErrorState title={t("loadFailed")} body={t("loadFailedBody")} onRetry={queue.reload} />
    );
  } else {
    const rows = newestFirst(queue.data?.requests ?? [], (r) => r.createdAt);
    body =
      rows.length === 0 ? (
        <p className="text-sm font-semibold text-ink-2">{t("empty")}</p>
      ) : (
        <ul>
          {rows.map((r) => (
            <li key={r.id} className={STAFF_ROW} data-queue-request={r.id}>
              <div className="min-w-0">
                <div className="text-sm font-bold text-ink">
                  {r.reference} · {t(`topic_${r.topic}`)}
                </div>
                <div className="text-xs font-semibold text-muted-strong">
                  {t(`from_${r.requesterRelationship === "self" ? "self" : "guardian"}`)} · {fmtDateTime(r.createdAt) ?? r.createdAt}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StaffChip tone={isOpenFamilyRequestState(r.state) ? "warning" : "neutral"}>{t(`state_${r.state}`)}</StaffChip>
                <button type="button" className={STAFF_SECONDARY_BUTTON} onClick={() => setSelected(r.id)} aria-pressed={selected === r.id}>
                  {t("open")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      );
  }

  return (
    <StaffPage width="wide">
      <StaffPageHeader title={t("title")} purpose={t("purpose")} />
      <StaffSection title={t("listTitle")} bodyClassName="min-w-0">
        {body}
      </StaffSection>
      {selected && <FamilyRequestDetail key={selected} requestId={selected} onChanged={queue.reload} />}
    </StaffPage>
  );
}

function FamilyRequestDetail({ requestId, onChanged }: { requestId: string; onChanged: () => void }) {
  const t = useTranslations("staffIep.familyRequests");
  const errorText = useErrorText();
  const result = useResult(() => getFamilyRequest(requestId), [requestId]);
  const [adopting, setAdopting] = React.useState(false);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState<FamilyRequestAction | null>(null);
  const [notice, setNotice] = React.useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const pendingKeys = React.useRef<Record<string, string>>({});

  if (result.status === "loading") return <Loading label={t("loading")} />;
  if (result.status === "error" || !result.data) {
    return <ErrorState title={t("loadFailed")} body={t("loadFailedBody")} onRetry={result.reload} />;
  }
  const { request, history } = result.data;
  const r: FamilyRequestWire = request;
  const open = isOpenFamilyRequestState(r.state);

  async function adopt(documentRef: string) {
    if (adopting) return;
    setAdopting(true);
    try {
      const draft = await resumeIepDraft(r.learnerId);
      if (draft.status !== "success" || !draft.data) {
        setNotice({ tone: "error", text: errorText(draft.error, t("actionFailed")) });
        return;
      }
      const result = await importIntoIepDraft({ documentRef, versionId: draft.data.version.id, clientRequestId: `adopt-${r.id}` });
      if (result.status !== "success" || !result.data) {
        setNotice({ tone: "error", text: errorText(result.error, t("actionFailed")) });
        return;
      }
      setNotice({ tone: "ok", text: t("adoptionResult", { imported: result.data.imported,
        services: result.data.reviewItems.filter((item) => item.outcome === "needs_structured_entry").length }) });
    } finally { setAdopting(false); }
  }

  async function act(action: FamilyRequestAction, payload: { body?: string }) {
    if (busy) return;
    const slot = `${action}:${JSON.stringify(payload)}`;
    const key = pendingKeys.current[slot] ?? newClientRequestId(`frs-${action}`);
    pendingKeys.current[slot] = key;
    setBusy(action);
    setNotice(null);
    const res = await transitionFamilyRequest(r.id, action, { ...payload, expectedVersion: r.version, clientRequestId: key });
    setBusy(null);
    if (res.status === "success") {
      delete pendingKeys.current[slot];
      if (action === "respond" || action === "close") setText("");
      setNotice({ tone: "ok", text: t("saved") });
      result.reload();
      onChanged();
      return;
    }
    const code = res.error?.code;
    if (code === "stale_version" || code === "illegal_transition") {
      delete pendingKeys.current[slot];
      setNotice({ tone: "error", text: t(code === "stale_version" ? "staleVersion" : "illegalTransition") });
      result.reload();
      onChanged();
      return;
    }
    setNotice({ tone: "error", text: errorText(res.error, t("actionFailed")) });
  }

  return (
    <StaffSection title={t("detailTitle", { reference: r.reference })} bodyClassName="flex min-w-0 flex-col gap-3" data-request-state={r.state}>
      <div className="flex flex-wrap items-center gap-2">
        <StaffChip tone={open ? "warning" : "neutral"}>{t(`state_${r.state}`)}</StaffChip>
        <Link href={`/staff/iep/${encodeURIComponent(r.learnerId)}`} className={STAFF_LINK}>
          {t("viewPlan")}
        </Link>
      </div>
      <div>
        <div className={STAFF_LABEL}>{t("concernLabel")}</div>
        <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{r.concern}</p>
      </div>
      {result.data.sharedIngestionId && <button type="button" className={STAFF_PRIMARY_BUTTON} disabled={adopting}
        onClick={() => void adopt(result.data!.sharedIngestionId!)}>{t("adoptReviewed")}</button>}
      {r.evidence.trim() !== "" && (
        <div>
          <div className={STAFF_LABEL}>{t("evidenceLabel")}</div>
          <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{r.evidence}</p>
        </div>
      )}
      <p className="text-xs font-semibold text-muted-strong">{t("notConsent")}</p>
      <div>
        <div className={STAFF_LABEL}>{t("historyTitle")}</div>
        <ol className="mt-1 space-y-1.5">
          {history.map((e) => (
            <li key={e.seq} className="text-sm" data-request-event={e.kind}>
              <span className="text-xs font-bold text-ink-2">
                {t(`kind_${KNOWN_KINDS.has(e.kind) ? e.kind : "other"}`)} · {e.actorSide === "staff" ? t("bySchool") : t("byFamily")} ·{" "}
                {fmtDateTime(e.createdAt) ?? e.createdAt}
              </span>
              {e.body && <p className="whitespace-pre-wrap text-ink">{e.body}</p>}
            </li>
          ))}
        </ol>
      </div>
      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`text-xs font-bold ${notice.tone === "error" ? "text-error" : "text-ink-2"}`}>
          {notice.text}
        </p>
      )}
      {open && (
        <>
          <label htmlFor="family-request-staff-text" className={STAFF_LABEL}>
            {t("respondLabel")}
          </label>
          <textarea id="family-request-staff-text" className={STAFF_TEXTAREA} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} />
          <WritingAssistPanel
            learnerId={r.learnerId}
            purpose="staff_response"
            recipientLabel={`Family requester (${r.reference}) — visible to family upon Send`}
            currentText={text}
            onApplyText={setText}
            threadRequestId={r.id}
            baseVersionId={r.versionId}
            testIdPrefix="staff-response-writing-assist"
          />
          <div className="flex flex-wrap gap-2">
            {r.state === "submitted" && (
              <button type="button" className={STAFF_SECONDARY_BUTTON} disabled={busy !== null} onClick={() => void act("acknowledge", {})}>
                {busy === "acknowledge" ? t("working") : t("acknowledge")}
              </button>
            )}
            {(r.state === "submitted" || r.state === "acknowledged") && (
              <button type="button" className={STAFF_SECONDARY_BUTTON} disabled={busy !== null} onClick={() => void act("start-review", {})}>
                {busy === "start-review" ? t("working") : t("startReview")}
              </button>
            )}
            {r.state !== "responded" && (
              <button
                type="button"
                className={STAFF_PRIMARY_BUTTON}
                disabled={busy !== null || text.trim() === ""}
                onClick={() => void act("respond", { body: text.trim() })}
              >
                {busy === "respond" ? t("working") : t("respond")}
              </button>
            )}
            <button
              type="button"
              className={STAFF_DANGER_BUTTON}
              disabled={busy !== null}
              onClick={() => void act("close", text.trim() !== "" ? { body: text.trim() } : {})}
            >
              {busy === "close" ? t("working") : t("close")}
            </button>
          </div>
        </>
      )}
    </StaffSection>
  );
}

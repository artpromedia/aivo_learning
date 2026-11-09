"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { CO_LEARNING_INVITE_POLICY, type CoLearningLearnerView } from "@aivo/aivo-intelligence-contracts";
import type { Result } from "@/lib/contracts/types";
import {
  acceptCoLearningOffer,
  createCoLearningInvitation,
  declineCoLearningOffer,
  getCoLearningSession,
  rotateCoLearningInviteCode,
} from "@/lib/api/learning-experience/co-learning";
import { newIdempotencyKey } from "@/lib/api/learning-experience/transport";

function hasData<T>(result: Result<T>): result is Result<T> & { status: "success"; data: T } {
  return result.status === "success" && result.data !== undefined;
}

function isLearnerView(value: unknown): value is CoLearningLearnerView {
  return Boolean(value && typeof value === "object" && "nextActions" in value);
}

export function CoLearningLearnerPanel({
  sessionId,
  offerSessionId,
  enabled = true,
}: {
  sessionId: string;
  offerSessionId?: string;
  enabled?: boolean;
}) {
  const t = useTranslations("learningExperience.coLearning.learner");
  const common = useTranslations("learningExperience.coLearning");
  const [request, setRequest] = React.useState<CoLearningLearnerView | null>(null);
  const [offer, setOffer] = React.useState<CoLearningLearnerView | null>(null);
  const [expanded, setExpanded] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState(false);
  const [available, setAvailable] = React.useState(enabled);
  const [secondsLeft, setSecondsLeft] = React.useState(0);
  const pendingRequestId = React.useRef<string | null>(null);
  const pendingDecision = React.useRef<{ intent: string; id: string } | null>(null);

  React.useEffect(() => {
    setAvailable(enabled);
  }, [enabled]);

  React.useEffect(() => {
    if (!available || !request || !["invited", "active", "handed_back", "paused"].includes(request.status)) return;
    let live = true;
    const poll = async () => {
      const result = await getCoLearningSession(request.sessionId);
      if (!live) return;
      if (result.status === "error" && result.error?.code === "feature_disabled") {
        setAvailable(false);
        return;
      }
      if (!hasData(result) || !isLearnerView(result.data)) return;
      setRequest(result.data);
    };
    const timer = window.setInterval(() => { void poll(); }, 5000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [available, request?.sessionId, request?.status]);

  React.useEffect(() => {
    if (!available || !offerSessionId) return;
    let live = true;
    const load = async () => {
      const result = await getCoLearningSession(offerSessionId);
      if (!live) return;
      if (result.status === "error" && result.error?.code === "feature_disabled") {
        setAvailable(false);
        return;
      }
      if (!hasData(result) || !isLearnerView(result.data)) return;
      setOffer(result.data);
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, 5000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [available, offerSessionId]);

  React.useEffect(() => {
    const invite = request?.invite;
    if (!invite) return;
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((Date.parse(invite.expiresAt) - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [request?.invite?.code, request?.invite?.expiresAt]);

  async function createInvite() {
    setBusy(true);
    setFailure(false);
    pendingRequestId.current ??= newIdempotencyKey();
    const result = await createCoLearningInvitation(sessionId, "paired_device", pendingRequestId.current);
    setBusy(false);
    if (hasData(result) && isLearnerView(result.data)) {
      setRequest(result.data);
      pendingRequestId.current = null;
      return;
    }
    if (result.status === "error" && result.error?.code === "feature_disabled") setAvailable(false);
    else setFailure(true);
  }

  async function rotateCode() {
    if (!request) return;
    setBusy(true);
    setFailure(false);
    const result = await rotateCoLearningInviteCode(request.sessionId);
    setBusy(false);
    if (hasData(result)) setRequest(result.data);
    else if (result.status === "error" && result.error?.code === "feature_disabled") setAvailable(false);
    else setFailure(true);
  }

  async function decideOffer(decision: "accept" | "decline") {
    if (!offer) return;
    setBusy(true);
    setFailure(false);
    const intent = `${offer.sessionId}:${decision}`;
    if (pendingDecision.current?.intent !== intent) {
      pendingDecision.current = { intent, id: newIdempotencyKey() };
    }
    const eventId = pendingDecision.current.id;
    const result = decision === "accept"
      ? await acceptCoLearningOffer(offer.sessionId, eventId)
      : await declineCoLearningOffer(offer.sessionId, eventId);
    setBusy(false);
    if (hasData(result)) {
      setOffer(result.data);
      pendingDecision.current = null;
    }
    else if (result.status === "error" && result.error?.code === "feature_disabled") setAvailable(false);
    else setFailure(true);
  }

  if (!available || !sessionId) return null;
  const offerWaiting = offer?.status === "invited"
    && (offer.nextActions.includes("accept_adult") || offer.nextActions.includes("decline_adult"));
  const adultHelping = request?.status === "active" && request.adultPresent;

  return (
      // Collapsed and idle it is one small secondary control: grown-up help
      // stays available without a card competing with the lesson.
      <section
        className={expanded || offerWaiting || adultHelping ? "my-3 space-y-3 rounded-2xl border border-primary/20 bg-card p-4" : "my-2 flex justify-end"}
        aria-label={t("title")}
      >
      {adultHelping && <p className="rounded-full bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800" role="status">{t("adultHelping")}</p>}
      {offerWaiting && <div className="space-y-3 rounded-xl border border-default p-3">
        <p className="font-bold">{common("learnerOffer")}</p>
        {offer.adultDisplayName && <p>{offer.adultDisplayName}</p>}
        <div className="flex flex-wrap gap-2">
          {offer.nextActions.includes("accept_adult") && <button type="button" disabled={busy} onClick={() => void decideOffer("accept")} className="min-h-11 rounded-xl bg-primary px-4 font-bold text-white disabled:opacity-50">{common("learnerAccept")}</button>}
          {offer.nextActions.includes("decline_adult") && <button type="button" disabled={busy} onClick={() => void decideOffer("decline")} className="min-h-11 rounded-xl border border-default px-4 font-bold disabled:opacity-50">{common("learnerDecline")}</button>}
        </div>
      </div>}
      <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded} className={expanded ? "min-h-11 rounded-xl bg-primary px-4 py-2 font-bold text-white" : "min-h-11 rounded-pill border border-default bg-white px-4 py-2 text-sm font-bold text-ink"}>
        {t("ask")}
      </button>
      {expanded && <div className="space-y-3">
        {!request && <button type="button" disabled={busy} onClick={() => void createInvite()} className="min-h-11 rounded-xl border border-default px-4 py-2 font-bold disabled:opacity-50">{t("createInvitation")}</button>}
        {request?.invite && <>
          <div>
            <p className="text-sm font-semibold">{common("learnerCodeLabel", { codeLength: CO_LEARNING_INVITE_POLICY.codeLength })}</p>
            <p className="my-1 text-4xl font-black tracking-[0.3em]" aria-label={common("learnerCodeLabel", { codeLength: CO_LEARNING_INVITE_POLICY.codeLength })}>{request.invite.code}</p>
            <p className="text-sm">{t("expiresIn", { seconds: secondsLeft })}</p>
          </div>
          <button type="button" disabled={busy} onClick={() => void rotateCode()} className="min-h-11 rounded-xl border border-default px-4 py-2 font-bold disabled:opacity-50">{common("learnerShowAgain")}</button>
        </>}
        {request && !request.invite && request.status === "invited" && <p role="status">{common("learnerWaiting")}</p>}
        {request?.nextActions.includes("keep_going_with_tutor") && <p>{t("keepGoing")}</p>}
        {failure && <p role="alert">{common("sessionUnavailable")}</p>}
      </div>}
    </section>
  );
}

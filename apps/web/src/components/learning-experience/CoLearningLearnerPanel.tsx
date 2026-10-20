"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { createCoLearningInvitation, getLearnerCoLearningStatus, requestCoLearningHelp } from "@/lib/api/learning-experience/co-learning";
import { isLxEnabled, useLxCapabilities } from "@/lib/api/learning-experience/capabilities";

export function CoLearningLearnerPanel({ learnerId, sessionId }: { learnerId: string; sessionId: string }) {
  const t = useTranslations("learningExperience.coLearning.learner");
  const read = useLxCapabilities(learnerId);
  const enabled = isLxEnabled(read, "coLearning");
  const [invitation, setInvitation] = React.useState<{ invitationId: string; code: string; expiresAt: string } | null>(null);
  const [active, setActive] = React.useState(false);
  const [helpSent, setHelpSent] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [secondsLeft, setSecondsLeft] = React.useState(0);
  const [failure, setFailure] = React.useState(false);

  React.useEffect(() => {
    if (!enabled || !sessionId) return;
    let live = true;
    let timer: number | null = null;
    const poll = async () => {
      const result = await getLearnerCoLearningStatus(sessionId);
      if (!live || !result.ok) return;
      const invitedOrActive = result.data.active || result.data.state === "invited" || result.data.state === "active";
      setActive(result.data.active);
      if (invitedOrActive || invitation) timer = window.setTimeout(() => { void poll(); }, 10_000);
    };
    void poll();
    return () => {
      live = false;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [enabled, invitation, sessionId]);

  React.useEffect(() => {
    if (!invitation) return;
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((Date.parse(invitation.expiresAt) - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [invitation]);

  if (!enabled || !sessionId) return null;
  const returnTo = `/parent/co-learning?invitationId=${encodeURIComponent(invitation?.invitationId ?? "")}`;
  return (
    <section className="my-3 rounded-2xl border border-primary/20 bg-card p-4" aria-label={t("title")}>
      {active && <p className="mb-2 rounded-full bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800" role="status">{t("adultHelping")}</p>}
      <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}
        className="min-h-11 rounded-xl bg-primary px-4 py-2 font-bold text-white">
        {t("ask")}
      </button>
      {expanded && (
        <div className="mt-3 space-y-3">
          <button type="button" disabled={busy} onClick={async () => {
            setBusy(true);
            setFailure(false);
            const result = await createCoLearningInvitation(sessionId);
            if (result.ok) setInvitation(result.data);
            else setFailure(true);
            setBusy(false);
          }} className="min-h-11 rounded-xl border border-default px-4 py-2 font-bold disabled:opacity-60">{t("createInvitation")}</button>
          {invitation && (
            <div>
              <p className="text-sm font-semibold">{t("codeLabel")}</p>
              <p className="my-1 text-4xl font-black tracking-[0.3em]" aria-label={t("codeLabel")}>{invitation.code}</p>
              <p className="text-sm">{t("expiresIn", { seconds: secondsLeft })}</p>
              <Link className="mt-2 inline-flex min-h-11 items-center rounded-xl border border-default px-4 py-2 font-bold"
                href={`/signin?returnTo=${encodeURIComponent(returnTo)}`}>{t("handoff")}</Link>
            </div>
          )}
          <button type="button" disabled={busy || helpSent} onClick={async () => {
            setBusy(true);
            setFailure(false);
            const result = await requestCoLearningHelp(sessionId);
            if (result.ok) setHelpSent(true);
            else setFailure(true);
            setBusy(false);
          }} className="min-h-11 rounded-xl border border-default px-4 py-2 font-bold disabled:opacity-60">{t("keepGoing")}</button>
          {helpSent && <p role="status" className="text-sm">{t("supportedRoute")}</p>}
          {failure && <p role="alert" className="text-sm">{t("sessionUnavailable")}</p>}
        </div>
      )}
    </section>
  );
}

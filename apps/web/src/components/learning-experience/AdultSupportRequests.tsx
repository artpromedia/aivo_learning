"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import { useSupportRequests } from "@/hooks/useSupportRequests";
import type { LearnerVoiceShare } from "@/lib/api/learning-experience/learner-voice";
import styles from "./SupportRequests.module.css";

interface SharedSupportCard {
  learnerId: string;
  learnerLabel: string;
  share: LearnerVoiceShare;
}

type Props = { actorId: string; learners: Array<{ id: string; name: string }>; enabled?: boolean; rosterState?: "loading" | "ready" | "unavailable" | "denied"; onRosterRetry?: () => void };

export function AdultSupportRequests({ actorId, learners, enabled = true, rosterState = "ready", onRosterRetry }: Props) {
  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/parent" />;
  return <SupportInbox key={JSON.stringify([actorId, rosterState, learners.map((learner) => learner.id)])} learners={learners} rosterState={rosterState} onRosterRetry={onRosterRetry} />;
}

function SupportInbox({ learners, rosterState, onRosterRetry }: Pick<Props, "learners" | "rosterState" | "onRosterRetry">) {
  const t = useTranslations("learningExperience");
  const { entries, reload, acknowledge, ackState, loading, acknowledging } = useSupportRequests(rosterState === "ready" ? learners.map((learner) => learner.id) : []);
  const items: SharedSupportCard[] = learners.flatMap((learner) => (entries[learner.id]?.shares ?? []).map((share) => ({ learnerId: learner.id, learnerLabel: learner.name, share })));
  const complete = rosterState === "ready" && Object.values(entries).every((entry) => entry.state === "ready");
  const busy = loading || rosterState === "loading";

  return (
    <main className={`${styles.inbox} mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6`} data-testid="adult-support-requests">
      <header>
        <h1 className="font-heading text-3xl font-bold text-ink">{t("supportRequests.title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("supportRequests.description")}</p>
      </header>
      <div className="flex flex-wrap gap-3">
        <Button aria-disabled={busy || acknowledging} className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50" onClick={() => {
          if (busy || acknowledging) return;
          if (rosterState === "ready") void reload();
          else if (onRosterRetry) onRosterRetry();
          else window.location.reload();
        }}>{t("supportRequests.refresh")}</Button>
        <Button href="/parent" variant="secondary">{t("shared.actions.goBack")}</Button>
      </div>
      {rosterState === "denied" || rosterState === "unavailable" ? <p role="alert">{t(rosterState === "denied" ? "supportRequests.denied" : "supportRequests.rosterUnavailable")}</p> : null}
      {busy ? <p role="status">{t("supportRequests.loading")}</p> : null}
      {learners.map((learner) => {
        const entry = entries[learner.id];
        if (!entry || entry.state === "ready" || entry.state === "loading") return null;
        return <p key={learner.id} role="alert">{t(entry.state === "denied" ? "supportRequests.learnerDenied" : "supportRequests.learnerUnavailable", { learner: learner.name })}</p>;
      })}
      {!complete && items.length > 0 ? <p role="status">{t("supportRequests.partial")}</p> : null}
      {complete && items.length === 0 ? <p className="rounded-xl bg-surface p-5 text-sm text-muted">{t("supportRequests.empty")}</p> : null}
      {items.map((item) => {
        const preview = item.share.preview as Record<string, unknown>;
        const attribution = item.share.createdByKind === "adult_assisted" ? t("supportRequests.attributionAdult") : t("supportRequests.attributionLearner");
        return (
          <Card key={JSON.stringify([item.learnerId, item.share.id])}>
            <h2 className="font-heading text-lg font-bold text-ink">{t("supportRequests.sharedBy", { learner: item.learnerLabel })}</h2>
            <p className="mt-1 text-xs text-muted">{t("supportRequests.writtenWithHelp", { helper: attribution })}</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(["strengths", "preferences", "usefulSupports", "requests"] as const).map((field) => {
                const values = preview[field];
                if (!Array.isArray(values) || values.length === 0) return null;
                return (
                  <section key={field}>
                    <h3 className="text-sm font-bold text-ink">{t(`voice.cardFields.${field === "usefulSupports" ? "helpfulSupport" : field}`)}</h3>
                    <ul className="mt-1 space-y-1 text-sm text-muted">
                      {values.map((value, index) => {
                        const entry = value as { key?: string | null; expression?: { value?: string | null } | null; requestKey?: string };
                        return <li key={`${field}-${index}`}>{entry.expression?.value ?? entry.key ?? entry.requestKey}</li>;
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
            {entries[item.learnerId].state !== "ready" ? <p role="status">{t("supportRequests.stale")}</p> : null}
            <p role="status" className="mt-3 text-sm text-muted">{t("supportRequests.status", { state: t(`supportRequests.states.${item.share.ackStatus === "pending" ? "sent" : item.share.ackStatus}`) })}</p>
            {item.share.ackStatus === "pending" ? (
              <Button className="mt-3 min-h-11" disabled={loading || entries[item.learnerId].state !== "ready" || ackState(item.learnerId, item.share.id) === "pending"} onClick={() => void acknowledge(item.learnerId, item.share.id)}>{t(ackState(item.learnerId, item.share.id) === "pending" ? "supportRequests.ackPending" : "supportRequests.acknowledge")}</Button>
            ) : null}
            {ackState(item.learnerId, item.share.id) === "failed" ? <p role="alert">{t("supportRequests.ackFailed")}</p> : null}
          </Card>
        );
      })}
    </main>
  );
}

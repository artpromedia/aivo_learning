"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import {
  acknowledgeLearnerVoiceShare,
  listAdultSharedVoice,
  type LearnerVoiceShare,
} from "@/lib/api/learning-experience/learner-voice";

interface SharedSupportCard {
  learnerId: string;
  learnerLabel: string;
  share: LearnerVoiceShare;
}

export function AdultSupportRequests({ learners, enabled = true }: { learners: Array<{ id: string; name: string }>; enabled?: boolean }) {
  const t = useTranslations("learningExperience");
  const [items, setItems] = useState<SharedSupportCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    if (!enabled) return;
    setFailed(false);
    const results = await Promise.all(learners.map(async (learner) => ({
      learner,
      result: await listAdultSharedVoice(learner.id),
    })));
    const denied = results.some(({ result }) => result.status === "error" && (
      ["relationship_required", "learner_not_found"].includes(result.error?.code ?? "")
      || /AIVO-SVC-40[34]/.test(result.error?.ref ?? "")
    ));
    if (denied && results.every(({ result }) => result.status !== "success")) {
      setFailed(true);
      setItems(null);
      return;
    }
    setItems(results.flatMap(({ learner, result }) => result.status === "success" && result.data
      ? result.data.shares
        .filter((share) => share.subjectKind === "support_card" && share.status === "active")
        .map((share) => ({ learnerId: learner.id, learnerLabel: learner.name, share }))
      : []));
  }, [enabled, learners]);

  useEffect(() => { void reload(); }, [reload]);

  const acknowledge = async (item: SharedSupportCard) => {
    const result = await acknowledgeLearnerVoiceShare(item.learnerId, item.share.id);
    if (result.status === "success") {
      setNotice("");
      void reload();
    } else {
      if (result.error?.code === "share_not_found" || /AIVO-SVC-40[34]/.test(result.error?.ref ?? "")) {
        setItems(null);
        setFailed(true);
      } else {
        setNotice(t("shared.unavailable.body"));
      }
    }
  };

  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/parent" />;
  if (failed) return <LxUnavailable onRetry={() => void reload()} backHref="/parent" />;
  if (!items) return <p className="p-6 text-muted">{t("supportRequests.description")}</p>;

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6" data-testid="adult-support-requests">
      <header>
        <h1 className="font-heading text-3xl font-bold text-ink">{t("supportRequests.title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("supportRequests.description")}</p>
      </header>
      {items.length === 0 ? <p className="rounded-xl bg-surface p-5 text-sm text-muted">{t("supportRequests.empty")}</p> : null}
      {items.map((item) => {
        const preview = item.share.preview as Record<string, unknown>;
        const attribution = item.share.createdByKind === "adult_assisted" ? t("supportRequests.attributionAdult") : t("supportRequests.attributionLearner");
        return (
          <Card key={item.share.id}>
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
            <p className="mt-3 text-sm text-muted">{t("supportRequests.status", { state: t(`supportRequests.states.${item.share.ackStatus === "pending" ? "sent" : item.share.ackStatus}`) })}</p>
            {item.share.ackStatus === "pending" ? (
              <Button className="mt-3 min-h-11" onClick={() => void acknowledge(item)}>{t("supportRequests.acknowledge")}</Button>
            ) : null}
          </Card>
        );
      })}
      {notice ? <p role="status" className="text-sm text-muted">{notice}</p> : null}
    </main>
  );
}

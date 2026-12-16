"use client";

/**
 * Teacher "Responses to review" roster queue (abc-design §A).
 *
 * The server resolves the caller's authorized roster (active
 * teacher/therapist relationships, or tenant scope for admins) and returns
 * every pending review grouped-ready — no learner-ID entry. Confirmed
 * responses feed the existing mastery evidence path upstream; rejected
 * ones stay recorded. AI suggestions render as context only — never
 * applied.
 *
 * K3: a `kind === "k_summative"` row (a Kindergarten summative checked
 * against the pack rubric) renders `KRubricReview` — every criterion scored,
 * confirm | needs another look — and a concurrent decision shows read-only
 * who checked it first.
 */
import { useEducatorChoice } from "@/components/teacher/EducatorChoice";
import { DecisionGroup } from "@/components/adult-workspace/patterns/Proposal";
import * as React from "react";
import { TeacherPage, TeacherPageHeader, TeacherSection, TeacherStatePanel, TeacherSkeleton, TEACHER_SECONDARY_BUTTON, TEACHER_TEXT_LINK, TEACHER_ROW } from "@/components/teacher/ui/TeacherPage";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { listDomainReviews, decideDomainReview, type DomainReviewQueueItem } from "@/lib/api";
import { decideKReview, toKRubricReviewItem } from "@/lib/api/k-review";
import { KRubricReview } from "@/components/learner/kindergarten/KRubricReview";

export default function TeacherReviewQueuePage() {
  const rebuilt = useEducatorChoice();
  const t = useTranslations("teacher.reviewQueue");
  const words = useTranslations("teacher.classworkChoice");
  const tc = useTranslations("common");
  const router = useRouter();
  const search = useSearchParams();
  const rawLearnerId = search.get("learner");
  const learnerId = rawLearnerId && /^[A-Za-z0-9_-]{1,128}$/.test(rawLearnerId) ? rawLearnerId : null;
  const rawReviewId = search.get("reviewId");
  const reviewId = rawReviewId && /^[A-Za-z0-9_-]{1,128}$/.test(rawReviewId) ? rawReviewId : null;
  const hasUnsupportedReviewFilter = search.has("status") || search.has("filter") || search.get("pendingOnly") === "1";
  const filterParts = [
    ...(learnerId ? [`learner=${learnerId}`] : []),
    ...(reviewId ? [`reviewId=${reviewId}`] : []),
  ];
  const [items, setItems] = useState<DomainReviewQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<"idle" | "empty" | "unavailable">("idle");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setNotice("");
    const r = learnerId ? await listDomainReviews(learnerId) : await listDomainReviews();
    setLoading(false);
    if (r.status === "success") {
      const pending = (r.data?.reviews ?? []).filter((item) =>
        item.status === "pending" &&
        (!learnerId || item.learnerId === learnerId) &&
        (!reviewId || item.reviewId === reviewId),
      );
      setItems(pending);
      setStatus(pending.length === 0 ? "empty" : "idle");
    } else {
      setStatus("unavailable");
    }
  }, [learnerId, reviewId]);

  useEffect(() => {
    void load();
  }, [load]);

  function submit(responseId: string, decision: "confirmed" | "rejected", correct?: boolean) {
    return decideDomainReview(responseId, {
      decision,
      ...(decision === "confirmed" ? { score: { correct: correct ?? false } } : {}),
    });
  }

  async function decide(responseId: string, decision: "confirmed" | "rejected", correct?: boolean) {
    setBusy(responseId);
    setNotice("");
    const r = await submit(responseId, decision, correct);
    setBusy("");
    if (r.status === "success") {
      setNotice(t("decided"));
      await load();
    } else {
      setNotice(t("decideFailed"));
    }
  }

  const byLearner = new Map<string, DomainReviewQueueItem[]>();
  for (const it of items) {
    const name = it.learnerName ?? it.learnerId;
    const key = rebuilt ? it.learnerId : name;
    const group = byLearner.get(key) ?? [];
    group.push(it);
    byLearner.set(key, group);
  }

  return (
    <TeacherPage width="narrow">
      <TeacherPageHeader title={t("title")} description={t("subtitle")} />

      {filterParts.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-default px-3 py-2 text-sm dark:border-slate-700">
          <span>{t("activeFilters", { filters: filterParts.join(" · ") })}</span>
          <button
            type="button"
            onClick={() => router.replace("/teacher/review-queue")}
            className={TEACHER_TEXT_LINK}
          >
            {t("clearFilters")}
          </button>
        </div>
      )}
      {hasUnsupportedReviewFilter && (
        <p role="note" className="mb-4 text-sm text-ink-2">{t("pendingOnlyNotice")}</p>
      )}
      {notice && <div className="mb-4 rounded-lg bg-surface px-3 py-2 text-sm ">{notice}</div>}
      {loading && <TeacherSkeleton label={tc("states.loading")} />}
      {status === "unavailable" && <TeacherStatePanel kind="unavailable" title={t("unavailable")} />}
      {status === "empty" && <TeacherStatePanel kind="empty" title={t("empty")} />}

      {(!rebuilt || (!loading && status === "idle")) && [...byLearner.entries()].map(([learnerName, group]) => (
        <TeacherSection key={learnerName} title={rebuilt ? group[0]?.learnerName ?? t("learner") : learnerName}>
          <ul className="grid gap-3">
            {group.map((it) => {
              const kItem = toKRubricReviewItem(it);
              if (kItem) {
                return (
                  <li key={it.reviewId} className={TEACHER_ROW} data-review-kind="k_summative">
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-ink-2">
                      <span>{t("pending")}</span>
                      <span>·</span>
                      <span>{new Date(it.createdAt).toLocaleString()}</span>
                    </div>
                    <KRubricReview
                      review={kItem}
                      onDecide={async (scores, decision) => {
                        const r = await decideKReview(it.responseId, scores, decision);
                        if (r.ok) {
                          setNotice(t("decided"));
                          await load();
                        }
                        return r;
                      }}
                    />
                  </li>
                );
              }
              return (
              <li key={it.reviewId} className={TEACHER_ROW}>
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-ink-2">
                  <span>{t("pending")}</span>
                  <span>·</span>
                  <span>{new Date(it.createdAt).toLocaleString()}</span>
                  {it.rubricVersion && (
                    <>
                      <span>·</span>
                      <span>{t("rubric", { v: it.rubricVersion })}</span>
                    </>
                  )}
                </div>
                <pre className="mb-3 max-h-40 overflow-auto break-words whitespace-pre-wrap rounded-md bg-surface p-3 text-sm ">
                  {typeof it.response === "string" ? it.response : JSON.stringify(it.response, null, 2)}
                </pre>
                {it.aiSuggestion != null && (
                  <p className="mb-3 rounded-lg bg-surface px-3 py-2 text-xs text-ink-2  dark:text-ink-2">
                    {t("aiSuggestion")}: {JSON.stringify(it.aiSuggestion)}
                  </p>
                )}
                {rebuilt && it.status === "pending" && (
                  <DecisionGroup
                    revision={JSON.stringify([it.learnerId, it.reviewId, it.responseId, it.itemVersion, it.rubricVersion])}
                    label={t("responded")}
                    subject={it.learnerName ?? t("learner")}
                    choices={{
                      agree: { label: t("confirm"), consequence: words("correct") },
                      ask: { label: t("confirmIncorrect"), consequence: words("incorrect") },
                      decline: { label: t("reject"), consequence: words("reject") },
                    }}
                    confirm={words("saveDecision")}
                    failed={t("decideFailed")}
                    cancel={tc("actions.cancel")}
                    onConfirm={async selection => {
                      const result = await submit(
                        it.responseId,
                        selection === "decline" ? "rejected" : "confirmed",
                        selection === "agree",
                      );
                      if (result.status !== "success") throw new Error("Review decision failed");
                      await load();
                      setNotice(t("decided"));
                      return t("decided");
                    }}
                  />
                )}
                {!rebuilt && it.status === "pending" && <div className="flex flex-wrap gap-2">
                  <button
                    disabled={busy === it.responseId}
                    onClick={() => void decide(it.responseId, "confirmed", true)}
                    className={TEACHER_SECONDARY_BUTTON}
                  >
                    {t("confirm")}
                  </button>
                  <button
                    disabled={busy === it.responseId}
                    onClick={() => void decide(it.responseId, "confirmed", false)}
                    className={TEACHER_SECONDARY_BUTTON}
                  >
                    {t("confirmIncorrect")}
                  </button>
                  <button
                    disabled={busy === it.responseId}
                    onClick={() => void decide(it.responseId, "rejected")}
                    className={TEACHER_SECONDARY_BUTTON}
                  >
                    {t("reject")}
                  </button>
                </div>}
              </li>
              );
            })}
          </ul>
        </TeacherSection>
      ))}
    </TeacherPage>
  );
}

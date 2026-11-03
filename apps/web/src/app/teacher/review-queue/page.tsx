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
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { listDomainReviews, decideDomainReview, type DomainReviewQueueItem } from "@/lib/api";

export default function TeacherReviewQueuePage() {
  const t = useTranslations("teacher.reviewQueue");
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

  async function decide(responseId: string, decision: "confirmed" | "rejected", correct?: boolean) {
    setBusy(responseId);
    setNotice("");
    const r = await decideDomainReview(responseId, {
      decision,
      ...(decision === "confirmed" ? { score: { correct: correct ?? false } } : {}),
    });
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
    const group = byLearner.get(name) ?? [];
    group.push(it);
    byLearner.set(name, group);
  }

  return (
    <main className="mx-auto max-w-4xl p-6">
      <h1 className="mb-1 text-2xl font-bold">{t("title")}</h1>
      <p className="mb-6 text-sm text-slate-500">{t("subtitle")}</p>

      {filterParts.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
          <span>{t("activeFilters", { filters: filterParts.join(" · ") })}</span>
          <button
            type="button"
            onClick={() => router.replace("/teacher/review-queue")}
            className="font-semibold underline"
          >
            {t("clearFilters")}
          </button>
        </div>
      )}
      {hasUnsupportedReviewFilter && (
        <p role="note" className="mb-4 text-sm text-muted">{t("pendingOnlyNotice")}</p>
      )}
      {notice && <div className="mb-4 rounded-lg bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800">{notice}</div>}
      {loading && <div className="py-8 text-center text-sm text-slate-500">…</div>}
      {status === "unavailable" && <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-700 dark:bg-amber-950">{t("unavailable")}</div>}
      {status === "empty" && <div className="rounded-lg border border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-700">{t("empty")}</div>}

      {[...byLearner.entries()].map(([learnerName, group]) => (
        <section key={learnerName} className="mb-8">
          <h2 className="mb-3 border-b border-slate-200 pb-2 text-lg font-semibold dark:border-slate-700">{learnerName}</h2>
          <ul className="grid gap-3">
            {group.map((it) => (
              <li key={it.reviewId} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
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
                <pre className="mb-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-900">
                  {typeof it.response === "string" ? it.response : JSON.stringify(it.response, null, 2)}
                </pre>
                {it.aiSuggestion != null && (
                  <p className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                    {t("aiSuggestion")}: {JSON.stringify(it.aiSuggestion)}
                  </p>
                )}
                {it.status === "pending" && <div className="flex flex-wrap gap-2">
                  <button
                    disabled={busy === it.responseId}
                    onClick={() => void decide(it.responseId, "confirmed", true)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {t("confirm")}
                  </button>
                  <button
                    disabled={busy === it.responseId}
                    onClick={() => void decide(it.responseId, "confirmed", false)}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {t("confirmIncorrect")}
                  </button>
                  <button
                    disabled={busy === it.responseId}
                    onClick={() => void decide(it.responseId, "rejected")}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-600 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300"
                  >
                    {t("reject")}
                  </button>
                </div>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}

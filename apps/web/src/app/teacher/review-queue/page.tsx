"use client";

/**
 * Teacher "Responses to review" queue (abc-design §A).
 *
 * Open-ended scored work (writing, retell, expressive responses) lands here
 * as pending_review until an adult confirms or rejects it. Confirmed
 * responses feed the existing mastery evidence path upstream; rejected ones
 * stay recorded. AI suggestions render as context only — never applied.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { listDomainReviews, decideDomainReview, type DomainReviewQueueItem } from "@/lib/api";

export default function TeacherReviewQueuePage() {
  const t = useTranslations("teacher.reviewQueue");
  const [learnerId, setLearnerId] = useState("");
  const [items, setItems] = useState<DomainReviewQueueItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "empty" | "unavailable">("idle");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    if (!learnerId.trim()) return;
    setLoading(true);
    setNotice("");
    const r = await listDomainReviews(learnerId.trim());
    setLoading(false);
    if (r.status === "success") {
      const pending = (r.data?.reviews ?? []).filter((x) => x.status === "pending");
      setItems(pending);
      setStatus(pending.length === 0 ? "empty" : "idle");
    } else {
      setStatus("unavailable");
    }
  }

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

  return (
    <main className="mx-auto max-w-4xl p-6">
      <h1 className="mb-1 text-2xl font-bold">{t("title")}</h1>
      <p className="mb-6 text-sm text-slate-500">{t("subtitle")}</p>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <label className="text-sm font-medium">{t("learner")}</label>
        <input
          value={learnerId}
          onChange={(e) => setLearnerId(e.target.value)}
          placeholder={t("learnerPlaceholder")}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
        />
        <button onClick={() => void load()} className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
          {t("load")}
        </button>
      </div>

      {notice && <div className="mb-4 rounded-lg bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800">{notice}</div>}
      {loading && <div className="py-8 text-center text-sm text-slate-500">…</div>}
      {status === "unavailable" && <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-700 dark:bg-amber-950">{t("unavailable")}</div>}
      {status === "empty" && <div className="rounded-lg border border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-700">{t("empty")}</div>}

      <ul className="grid gap-3">
        {items.map((it) => (
          <li key={it.reviewId} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-amber-600">{t("pending")}</span>
              <span className="text-xs text-slate-400">{it.itemId.slice(0, 8)} · v{it.itemVersion}</span>
            </div>
            <div className="mb-2 text-sm">
              <span className="font-medium">{t("responded")}: </span>
              <code className="text-xs">{JSON.stringify(it.response)}</code>
            </div>
            {it.rubricVersion && <div className="mb-2 text-xs text-slate-500">{t("rubric")}: {it.rubricVersion}</div>}
            {it.aiSuggestion != null && (
              <div className="mb-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-800">
                {t("aiSuggestion")}: <code>{JSON.stringify(it.aiSuggestion)}</code>
              </div>
            )}
            <div className="mt-3 flex gap-2">
              <button disabled={busy === it.responseId} onClick={() => void decide(it.responseId, "confirmed", true)} className="rounded-lg border border-emerald-600 px-3 py-1.5 text-xs font-semibold text-emerald-700 disabled:opacity-40">
                {t("confirm")}
              </button>
              <button disabled={busy === it.responseId} onClick={() => void decide(it.responseId, "confirmed", false)} className="rounded-lg border border-slate-400 px-3 py-1.5 text-xs font-semibold text-slate-600 disabled:opacity-40">
                {t("confirmIncorrect")}
              </button>
              <button disabled={busy === it.responseId} onClick={() => void decide(it.responseId, "rejected")} className="rounded-lg border border-red-400 px-3 py-1.5 text-xs font-semibold text-red-600 disabled:opacity-40">
                {t("reject")}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

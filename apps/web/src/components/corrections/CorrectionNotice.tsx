"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { CorrectionExplanation } from "@/lib/contracts/corrections";

type NoticeState =
  | { status: "loading" }
  | { status: "forbidden" }
  | { status: "notFound" }
  | { status: "unavailable" }
  | { status: "success"; data: CorrectionExplanation };

export function CorrectionNotice({ learnerId, incidentId }: { learnerId: string; incidentId: string }) {
  const t = useTranslations("correctionNotice");
  const [state, setState] = useState<NoticeState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ learnerId });
    void fetch(`/api/bff/learning/api/learning/corrections/incidents/${encodeURIComponent(incidentId)}/explanation?${query}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      if (response.status === 403) {
        setState({ status: "forbidden" });
        return;
      }
      if (response.status === 404) {
        setState({ status: "notFound" });
        return;
      }
      if (!response.ok) {
        setState({ status: "unavailable" });
        return;
      }
      const data = await response.json() as CorrectionExplanation;
      setState({ status: "success", data });
    }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setState({ status: "unavailable" });
    });
    return () => controller.abort();
  }, [incidentId, learnerId]);

  return (
    <main className="min-h-[70vh] bg-plane-50 px-4 py-8 sm:px-6">
      <article className="mx-auto max-w-[620px] rounded-3xl border border-plane-200 bg-white p-5 shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-aivo-primary">{t("eyebrow")}</p>
        <h1 className="mt-2 font-heading text-2xl font-bold leading-tight text-ink sm:text-3xl">{t("title")}</h1>
        {state.status === "loading" ? <p role="status" className="mt-6 text-sm text-slate-600">{t("loading")}</p> : null}
        {state.status === "forbidden" ? <p role="status" className="mt-6 rounded-2xl bg-plane-50 p-4 text-sm leading-relaxed text-slate-700">{t("notAvailable")}</p> : null}
        {state.status === "notFound" ? <p role="status" className="mt-6 rounded-2xl bg-plane-50 p-4 text-sm leading-relaxed text-slate-700">{t("notFound")}</p> : null}
        {state.status === "unavailable" ? <p role="alert" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">{t("unavailable")}</p> : null}
        {state.status === "success" ? (
          <div className="mt-6 space-y-5 text-[15px] leading-relaxed text-slate-700">
            <section><h2 className="font-heading text-lg font-semibold text-ink">{t("whatChanged")}</h2><p className="mt-1">{state.data.summary}</p></section>
            <p className="rounded-2xl bg-sky-50 p-4">{t("savedWork")}</p>
            {state.data.affected ? (
              <section className="rounded-2xl border border-plane-200 p-4">
                <h2 className="font-heading text-lg font-semibold text-ink">{t("skills")}</h2>
                {state.data.skills.length === 0 ? <p className="mt-2 text-sm text-slate-600">{t("noSkillReceipts")}</p> : <ul className="mt-2 space-y-3">{state.data.skills.map((skill, index) => <li key={`${skill.outcome}-${index}`} className="rounded-xl bg-plane-50 p-3"><p className="font-semibold text-ink">{t("skillUpdate")}</p><dl className="mt-2 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs font-semibold text-slate-500">{t("before")}</dt><dd>{display(skill.before)}</dd></div><div><dt className="text-xs font-semibold text-slate-500">{t("after")}</dt><dd>{display(skill.after)}</dd></div></dl></li>)}</ul>}
              </section>
            ) : <p className="rounded-2xl bg-emerald-50 p-4">{t("notAffected")}</p>}
            {state.data.humanReviewPending ? <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4">{t("reviewPending")}</p> : <p>{t("nextCheck")}</p>}
            <p className="text-xs text-slate-500">{t("updated", { date: new Date(state.data.asOf).toLocaleString() })}</p>
          </div>
        ) : null}
      </article>
    </main>
  );
}

function display(value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

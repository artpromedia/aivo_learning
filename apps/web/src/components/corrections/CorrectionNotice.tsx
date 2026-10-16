"use client";

import { useEffect, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { CorrectionExplanation } from "@/lib/contracts/corrections";

type NoticeState =
  | { status: "loading" }
  | { status: "forbidden" }
  | { status: "notFound" }
  | { status: "unavailable" }
  | { status: "success"; data: CorrectionExplanation };

export function CorrectionNotice({
  learnerId,
  incidentId,
}: {
  learnerId: string;
  incidentId: string;
}) {
  const format = useFormatter();
  const t = useTranslations("correctionNotice");
  const [state, setState] = useState<NoticeState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ learnerId });
    void fetch(
      `/api/bff/learning/api/learning/corrections/incidents/${encodeURIComponent(incidentId)}/explanation?${query}`,
      {
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: controller.signal,
      },
    )
      .then(async (response) => {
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
        const data = (await response.json()) as CorrectionExplanation;
        setState({ status: "success", data });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
        setState({ status: "unavailable" });
      });
    return () => controller.abort();
  }, [incidentId, learnerId]);

  return (
    <main className="min-h-[70vh] bg-plane-50 px-4 py-8 sm:px-6">
      <article className="mx-auto max-w-[620px] rounded-3xl border border-plane-200 bg-white p-5 shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-aivo-primary">
          {t("eyebrow")}
        </p>
        <h1 className="mt-2 font-heading text-2xl font-bold leading-tight text-ink sm:text-3xl">
          {t("title")}
        </h1>
        {state.status === "loading" ? (
          <p role="status" className="mt-6 text-sm text-slate-600">
            {t("loading")}
          </p>
        ) : null}
        {state.status === "forbidden" ? (
          <p
            role="status"
            className="mt-6 rounded-2xl bg-plane-50 p-4 text-sm leading-relaxed text-slate-700"
          >
            {t("notAvailable")}
          </p>
        ) : null}
        {state.status === "notFound" ? (
          <p
            role="status"
            className="mt-6 rounded-2xl bg-plane-50 p-4 text-sm leading-relaxed text-slate-700"
          >
            {t("notFound")}
          </p>
        ) : null}
        {state.status === "unavailable" ? (
          <p
            role="alert"
            className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950"
          >
            {t("unavailable")}
          </p>
        ) : null}
        {state.status === "success" ? (
          <div className="mt-6 space-y-5 text-[15px] leading-relaxed text-slate-700">
            <section>
              <h2 className="font-heading text-lg font-semibold text-ink">
                {t("whatChanged")}
              </h2>
              <p className="mt-1">{state.data.summary}</p>
            </section>
            <p className="rounded-2xl bg-sky-50 p-4">{t("savedWork")}</p>
            {state.data.affected ? (
              <section className="rounded-2xl border border-plane-200 p-4">
                <h2 className="font-heading text-lg font-semibold text-ink">
                  {t("skills")}
                </h2>
                {state.data.skills.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-600">
                    {t("noSkillReceipts")}
                  </p>
                ) : (
                  <ul className="mt-2 space-y-3">
                    {state.data.skills.map((skill, index) => {
                      const scorePair = validScorePair(
                        skill.before,
                        skill.after,
                      );
                      const outcomeLabel =
                        skill.outcome === "recomputed"
                          ? t("skillRecomputed")
                          : skill.outcome === "review_required"
                            ? t("skillReviewRequired")
                            : skill.outcome === "retracted"
                              ? t("skillRetracted")
                              : t("skillUpdated");
                      return (
                        <li
                          key={`${skill.outcome}-${index}`}
                          className="rounded-xl bg-plane-50 p-3"
                        >
                          <p className="font-semibold text-ink">
                            {outcomeLabel}
                          </p>
                          {scorePair ? (
                            <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
                              <div>
                                <dt className="text-xs font-semibold text-slate-500">
                                  {t("before")}
                                </dt>
                                <dd>
                                  {format.number(scorePair[0], {
                                    style: "percent",
                                  })}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-xs font-semibold text-slate-500">
                                  {t("after")}
                                </dt>
                                <dd>
                                  {format.number(scorePair[1], {
                                    style: "percent",
                                  })}
                                </dd>
                              </div>
                            </dl>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ) : (
              <p className="rounded-2xl bg-emerald-50 p-4">
                {t("notAffected")}
              </p>
            )}
            {state.data.humanReviewPending ? (
              <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                {t("reviewPending")}
              </p>
            ) : null}
            <p className="text-xs text-slate-500">
              {t("updated", {
                date: format.dateTime(new Date(state.data.asOf), {
                  dateStyle: "medium",
                  timeStyle: "short",
                }),
              })}
            </p>
          </div>
        ) : null}
      </article>
    </main>
  );
}

function validScorePair(
  before: unknown,
  after: unknown,
): [number, number] | null {
  if (!isValidScore(before) || !isValidScore(after)) return null;
  return [before, after];
}

function isValidScore(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}

"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { LearnerSupportCase, SupportCaseEvidenceCounts } from "@/lib/api/support-cases";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";

const TIMESTAMP_FIELDS = [
  ["createdAt", "createdAt"],
  ["updatedAt", "updatedAt"],
  ["lastSignalAt", "lastSignalAt"],
  ["assignedAt", "assignedAt"],
  ["acknowledgedAt", "acknowledgedAt"],
  ["nextActionDueAt", "nextActionDueAt"],
  ["reviewDeadlineAt", "reviewDeadlineAt"],
  ["resolvedAt", "resolvedAt"],
  ["closedAt", "closedAt"],
] as const satisfies ReadonlyArray<readonly [keyof LearnerSupportCase, string]>;

function evidenceCount(
  refs: SupportCaseEvidenceCounts,
  name: "finding" | "observation" | "recommendation",
): number | undefined {
  return refs[`${name}Count`];
}

function isStale(code: string): boolean {
  return code === "SVC_409" || code === "STALE_READ" || code === "VERSION_CONFLICT";
}

export function LearnerSupportCasesCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learnerSupportCases");
  const result = useResult(() => api.getLearnerSupportCases(learnerId), [learnerId]);

  if (result.status === "loading") {
    return (
      <section data-testid="learner-support-cases-card" className="rounded-2xl border border-default bg-card p-5 shadow-card">
        <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("title")}</h2>
        <Loading label={t("loading")} card={false} />
      </section>
    );
  }

  if (result.status === "error") {
    if (result.error?.code === "SVC_403" || result.error?.code === "FORBIDDEN") return null;
    const stale = isStale(result.error?.code ?? "");
    return (
      <section data-testid="learner-support-cases-card" className="rounded-2xl border border-default bg-card p-5 shadow-card">
        <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("title")}</h2>
        <div aria-live="polite" className={stale
          ? "rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
          : "rounded-xl border border-error/30 bg-error/5 p-4 text-sm text-error"}
        >
          {stale ? t("stale") : t("unavailable")}
        </div>
        <button
          type="button"
          onClick={result.reload}
          className="mt-3 min-h-11 rounded-lg border border-default px-4 text-sm font-bold text-ink"
        >
          {t("reload")}
        </button>
      </section>
    );
  }

  const cases = result.data?.cases;
  if (!cases) {
    return (
      <section data-testid="learner-support-cases-card" className="rounded-2xl border border-default bg-card p-5 shadow-card">
        <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("title")}</h2>
        <p aria-live="polite" className="text-sm text-error">{t("unavailable")}</p>
        <button
          type="button"
          onClick={result.reload}
          className="mt-3 min-h-11 rounded-lg border border-default px-4 text-sm font-bold text-ink"
        >
          {t("reload")}
        </button>
      </section>
    );
  }

  return (
    <section data-testid="learner-support-cases-card" className="rounded-2xl border border-default bg-card p-5 shadow-card">
      <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("title")}</h2>
      {cases.length === 0 ? (
        <p className="rounded-xl bg-surface p-4 text-sm text-muted">{t("empty")}</p>
      ) : (
        <ul className="space-y-3">
          {cases.map((item) => (
            <li key={item.id} className="rounded-xl border border-default p-4">
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <div><dt className="font-semibold text-muted">{t("category")}</dt><dd className="text-ink-2">{item.category}</dd></div>
                <div><dt className="font-semibold text-muted">{t("status")}</dt><dd className="text-ink-2">{item.status}</dd></div>
                <div><dt className="font-semibold text-muted">{t("signalCount")}</dt><dd className="text-ink-2">{item.signalCount}</dd></div>
                <div>
                  <dt className="font-semibold text-muted">{t("evidenceCounts")}</dt>
                  <dd>
                    <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      {([
                        ["finding", "findingCount"],
                        ["observation", "observationCount"],
                        ["recommendation", "recommendationCount"],
                      ] as const).map(([name, label]) => (
                        <React.Fragment key={name}>
                          <dt className="text-muted">{t(label)}</dt>
                          <dd className="font-bold text-ink-2">{evidenceCount(item.evidenceRefs, name) ?? t("notReported")}</dd>
                        </React.Fragment>
                      ))}
                    </dl>
                  </dd>
                </div>
                {TIMESTAMP_FIELDS.map(([field, label]) => {
                  const value = item[field];
                  if (typeof value !== "string" || value.length === 0) return null;
                  return (
                    <div key={field}>
                      <dt className="font-semibold text-muted">{t(label)}</dt>
                      <dd className="break-all text-ink-2"><time dateTime={value}>{value}</time></dd>
                    </div>
                  );
                })}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

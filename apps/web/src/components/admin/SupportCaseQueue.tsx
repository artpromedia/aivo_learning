"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { listSupportCases } from "@/lib/api";
import {
  SUPPORT_CASE_STATUSES,
  type SupportCaseRecord,
} from "@/lib/contracts/support-cases";
import { useTranslations } from "next-intl";
import { buildSupportCaseFilters, supportCaseErrorCode } from "./support-case-workflows";
import { SupportCaseAvailabilityPanel } from "./SupportCaseAvailabilityPanel";

export function SupportCaseQueue({
  tenantId,
  actorId,
}: {
  tenantId: string;
  actorId: string;
}) {
  const t = useTranslations("supportCases");
  const [cases, setCases] = useState<SupportCaseRecord[]>([]);
  const [status, setStatus] = useState("");
  const [ownerMode, setOwnerMode] = useState<"all" | "mine" | "specific">("all");
  const [ownerUserId, setOwnerUserId] = useState("");
  const [learnerId, setLearnerId] = useState("");
  const [appliedFilters, setAppliedFilters] = useState<{
    status: string;
    ownerMode: "all" | "mine" | "specific";
    ownerUserId: string;
    learnerId: string;
  }>({ status: "", ownerMode: "all", ownerUserId: "", learnerId: "" });
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorCode(null);
    void listSupportCases(buildSupportCaseFilters(tenantId, actorId, appliedFilters)).then((result) => {
      if (!active) return;
      if (result.status === "success") {
        setCases(result.data ?? []);
        setErrorCode(null);
      } else {
        setCases([]);
        setErrorCode(supportCaseErrorCode(result.error));
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [actorId, appliedFilters, tenantId]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAppliedFilters({ status, ownerMode, ownerUserId, learnerId });
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <header className="mb-6">
        <h1 className="text-2xl font-black text-ink">{t("title")}</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted">{t("intro")}</p>
      </header>
      <SupportCaseAvailabilityPanel actorId={actorId} />
      <section aria-labelledby="case-queue-title" className="rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
        <h2 id="case-queue-title" className="text-lg font-extrabold text-ink">{t("queueTitle")}</h2>
        <form onSubmit={onSubmit} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="grid gap-1 text-sm font-bold text-ink">
            {t("filterStatus")}
            <select value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-11 rounded-xl border border-line bg-white px-3">
              <option value="">{t("all")}</option>
              {SUPPORT_CASE_STATUSES.map((value) => <option key={value} value={value}>{t(`values.statuses.${value}`)}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-bold text-ink">
            {t("filterOwner")}
            <select value={ownerMode} onChange={(event) => setOwnerMode(event.target.value as typeof ownerMode)} className="min-h-11 rounded-xl border border-line bg-white px-3">
              <option value="all">{t("allOwners")}</option>
              <option value="mine">{t("mine")}</option>
              <option value="specific">{t("specificOwner")}</option>
            </select>
          </label>
          {ownerMode === "specific" && (
            <label className="grid gap-1 text-sm font-bold text-ink">
              {t("ownerUserId")}
              <input value={ownerUserId} onChange={(event) => setOwnerUserId(event.target.value)} className="min-h-11 rounded-xl border border-line bg-white px-3" />
            </label>
          )}
          <label className="grid gap-1 text-sm font-bold text-ink">
            {t("learnerId")}
            <input value={learnerId} onChange={(event) => setLearnerId(event.target.value)} className="min-h-11 rounded-xl border border-line bg-white px-3" />
          </label>
          <button type="submit" className="min-h-11 self-end rounded-xl bg-primary px-4 font-extrabold text-white hover:opacity-90">
            {t("applyFilters")}
          </button>
        </form>
        {loading && <p role="status" className="mt-5 text-sm text-muted">{t("loading")}</p>}
        {!loading && errorCode && (
          <div role="alert" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-ink">
            <strong>{errorCode === "FORBIDDEN" ? t("forbidden") : t("unavailable")}</strong>
            <p className="mt-1">{t(`errors.${errorCode in ERROR_KEYS ? errorCode : "SERVICE_UNREACHABLE"}`)}</p>
          </div>
        )}
        {!loading && !errorCode && cases.length === 0 && (
          <p className="mt-5 rounded-xl bg-canvas p-5 text-sm text-muted" data-state-id="empty">{t("empty")}</p>
        )}
        {!loading && !errorCode && cases.length > 0 && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead><tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-3">{t("caseId")}</th>
                <th className="px-3 py-3">{t("learnerId")}</th>
                <th className="px-3 py-3">{t("category")}</th>
                <th className="px-3 py-3">{t("status")}</th>
                <th className="px-3 py-3">{t("urgency")}</th>
                <th className="px-3 py-3">{t("owner")}</th>
                <th className="px-3 py-3">{t("sla")}</th>
              </tr></thead>
              <tbody>
                {cases.map((item) => (
                  <tr key={item.id} className="border-b border-line last:border-0">
                    <td className="px-3 py-3 font-bold">
                      <Link className="text-primary underline-offset-2 hover:underline" href={`/admin/school/support-cases/${encodeURIComponent(item.id)}`}>{item.id}</Link>
                    </td>
                    <td className="px-3 py-3">{item.learnerId}</td>
                    <td className="px-3 py-3">{t(`values.categories.${item.category}`)}</td>
                    <td className="px-3 py-3">{t(`values.statuses.${item.status}`)}</td>
                    <td className="px-3 py-3">{t(`values.urgencies.${item.urgency}`)}</td>
                    <td className="px-3 py-3">{item.ownerUserId ?? t("unassigned")}</td>
                    <td className="px-3 py-3">{item.nextActionDueAt ?? item.reviewDeadlineAt ?? t("noDeadline")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

const ERROR_KEYS: Record<string, true> = {
  NOT_FOUND: true,
  STALE_VERSION: true,
  ILLEGAL_TRANSITION: true,
  CLOSURE_CRITERIA_UNMET: true,
  ASSIGNEE_HAS_NO_ACCESS: true,
  RECEIPT_REQUIRED: true,
  VALIDATION_FAILED: true,
  FORBIDDEN: true,
  UNAUTHENTICATED: true,
  SERVICE_UNREACHABLE: true,
  SVC_401: true,
  SVC_403: true,
};

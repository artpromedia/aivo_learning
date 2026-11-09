"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { listSupportCases } from "@/lib/api";
import {
  SUPPORT_CASE_STATUSES,
  type SupportCaseRecord,
} from "@/lib/contracts/support-cases";
import { useLocale, useTranslations } from "next-intl";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminDataGrid, type AdminGridColumn, type AdminGridState } from "@/components/admin/ui/AdminDataGrid";
import { AdminPermissionDeniedPanel } from "@/components/admin/ui/AdminStatePanels";
import {
  ADMIN_FIELD_LABEL,
  ADMIN_INPUT,
  ADMIN_PANEL,
  ADMIN_PANEL_TITLE,
  ADMIN_PRIMARY_BUTTON,
} from "@/components/admin/ui/admin-console-classes";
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
  const ts = useTranslations("admin.schoolConsole");
  const locale = useLocale();
  const dateFmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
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

  const gridState: AdminGridState<SupportCaseRecord> = loading
    ? { status: "loading" }
    : errorCode
      ? { status: "error", reason: t(`errors.${errorCode in ERROR_KEYS ? errorCode : "SERVICE_UNREACHABLE"}`) }
      : { status: "ready", rows: cases, total: cases.length };

  const columns: AdminGridColumn<SupportCaseRecord>[] = [
    { key: "id", label: t("caseId"), cell: (item) => <span className="font-mono text-xs">{item.id}</span>, cardRole: "title" },
    { key: "learner", label: t("learnerId"), cell: (item) => <span className="font-mono text-xs">{item.learnerId}</span> },
    { key: "category", label: t("category"), cell: (item) => t(`values.categories.${item.category}`) },
    { key: "status", label: t("status"), cell: (item) => t(`values.statuses.${item.status}`), cardRole: "badge" },
    { key: "urgency", label: t("urgency"), cell: (item) => t(`values.urgencies.${item.urgency}`), cardRole: "badge" },
    { key: "owner", label: t("owner"), cell: (item) => item.ownerUserId ?? t("unassigned") },
    {
      key: "sla",
      label: t("sla"),
      cell: (item) => {
        const due = item.nextActionDueAt ?? item.reviewDeadlineAt;
        return due ? <time dateTime={due}>{dateFmt.format(new Date(due))}</time> : t("noDeadline");
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <AdminPageHeader title={t("title")} lede={t("intro")} className="mb-0" />
      <SupportCaseAvailabilityPanel actorId={actorId} />
      <section aria-labelledby="case-queue-filters" className={ADMIN_PANEL}>
        <h2 id="case-queue-filters" className={ADMIN_PANEL_TITLE}>{ts("supportCases.filtersHeading")}</h2>
        <form onSubmit={onSubmit} className="mt-3 grid gap-3 min-[834px]:grid-cols-2 min-[1200px]:grid-cols-5">
          <label className={`grid gap-1 ${ADMIN_FIELD_LABEL}`}>
            {t("filterStatus")}
            <select value={status} onChange={(event) => setStatus(event.target.value)} className={ADMIN_INPUT}>
              <option value="">{t("all")}</option>
              {SUPPORT_CASE_STATUSES.map((value) => <option key={value} value={value}>{t(`values.statuses.${value}`)}</option>)}
            </select>
          </label>
          <label className={`grid gap-1 ${ADMIN_FIELD_LABEL}`}>
            {t("filterOwner")}
            <select value={ownerMode} onChange={(event) => setOwnerMode(event.target.value as typeof ownerMode)} className={ADMIN_INPUT}>
              <option value="all">{t("allOwners")}</option>
              <option value="mine">{t("mine")}</option>
              <option value="specific">{t("specificOwner")}</option>
            </select>
          </label>
          {ownerMode === "specific" && (
            <label className={`grid gap-1 ${ADMIN_FIELD_LABEL}`}>
              {t("ownerUserId")}
              <input value={ownerUserId} onChange={(event) => setOwnerUserId(event.target.value)} className={ADMIN_INPUT} />
            </label>
          )}
          <label className={`grid gap-1 ${ADMIN_FIELD_LABEL}`}>
            {t("learnerId")}
            <input value={learnerId} onChange={(event) => setLearnerId(event.target.value)} className={ADMIN_INPUT} />
          </label>
          <button type="submit" className={`${ADMIN_PRIMARY_BUTTON} self-end`}>
            {t("applyFilters")}
          </button>
        </form>
      </section>
      {!loading && errorCode === "FORBIDDEN" ? (
        <AdminPermissionDeniedPanel title={t("forbidden")} body={t("errors.FORBIDDEN")} backHref="/admin/school" />
      ) : (
        <AdminDataGrid
          heading={t("queueTitle")}
          columns={columns}
          state={gridState}
          sourceId="school-support-cases"
          onRetry={() => setAppliedFilters((f) => ({ ...f }))}
          rowName={(item) => item.id}
          rowHref={(item) => `/admin/school/support-cases/${encodeURIComponent(item.id)}`}
          emptyTitle={t("empty")}
        />
      )}
    </div>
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

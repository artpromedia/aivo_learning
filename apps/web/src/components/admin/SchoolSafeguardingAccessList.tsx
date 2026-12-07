"use client";

import * as React from "react";
import { Download, Printer, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminEmptyPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { SafetyRetentionBadge } from "@/components/admin/SafetyRetentionBadge";
import { SafetyRecordDecisionsPanel } from "@/components/admin/SafetyRecordDecisionsPanel";
import { CustodianDestructionAction } from "@/components/admin/CustodianDestructionAction";
import { Button } from "@/components/primitives/Button";
import { Loading } from "@/components/states/Loading";
import { useResult } from "@/lib/api/useResult";
import {
  SAFEGUARDING_POSITIONS,
  formatSafeguardingAccessListCsv,
  getSchoolSafeguardingAccessList,
  type SafeguardingPosition,
  type SchoolSafeguardingAccessList as AccessListData,
} from "@/lib/safety/retention";

const IDEA_ACCESS_LIST_URL = "https://www.ecfr.gov/current/title-34/section-300.623";

function isKnownPosition(value: string): value is SafeguardingPosition {
  return (SAFEGUARDING_POSITIONS as readonly string[]).includes(value);
}

/**
 * 34 CFR 300.623(d) / AG19: School admin page listing the names and positions
 * of active school staff authorized to access safeguarding records, with CSV
 * export and print support for public inspection.
 */
export function SchoolSafeguardingAccessList({
  schoolId,
}: {
  schoolId: string | null;
}) {
  const t = useTranslations("admin.safeguardingAccess");
  const tc = useTranslations("common");

  const res = useResult<AccessListData>(
    () => getSchoolSafeguardingAccessList(schoolId),
    [schoolId],
  );

  const formatPosition = React.useCallback(
    (position: string) => (isKnownPosition(position) ? t(`positions.${position}`) : position),
    [t],
  );

  const onDownloadCsv = () => {
    if (res.status !== "success" || !res.data) return;
    const csv = formatSafeguardingAccessListCsv(
      res.data.contacts,
      { name: t("colName"), position: t("colPosition") },
      formatPosition,
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `safeguarding-access-list-${res.data.schoolId || "school"}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-4">
      <AdminPageHeader
        title={t("title")}
        lede={t("lede")}
        className="mb-0"
        actions={
          res.status === "success" && res.data && res.data.contacts.length > 0 ? (
            <div className="flex flex-wrap gap-2 print:hidden">
              <Button variant="secondary" size="md" onClick={onDownloadCsv}>
                <Download className="mr-1.5 size-4" aria-hidden />
                {t("downloadCsv")}
              </Button>
              <Button variant="secondary" size="md" onClick={() => window.print()}>
                <Printer className="mr-1.5 size-4" aria-hidden />
                {t("printList")}
              </Button>
            </div>
          ) : undefined
        }
      />

      <section
        aria-label={t("citationHeading")}
        className="rounded-lg border border-default bg-card p-4 text-sm text-muted-strong"
      >
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-action" aria-hidden />
          <div className="space-y-1">
            <div className="font-bold text-ink">{t("citationHeading")}</div>
            <p className="text-xs leading-relaxed">
              {t("citationBody")}{" "}
              <a
                href={IDEA_ACCESS_LIST_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-action underline hover:opacity-80"
              >
                34 CFR 300.623(d)
              </a>
            </p>
            <SafetyRetentionBadge retention={{ serviceContext: "school" }} />
          </div>
        </div>
      </section>

      <section
        aria-label={t("tableLabel")}
        className="rounded-lg border border-default bg-card p-4 min-[834px]:p-5"
      >
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <AdminUnavailablePanel className="border-0" reference={res.error?.ref} onRetry={res.reload} />
        )}
        {res.status === "success" && res.data && (
          res.data.contacts.length === 0 ? (
            <AdminEmptyPanel className="border-0" title={t("emptyTitle")} body={t("emptyBody")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm" data-testid="safeguarding-access-table">
                <thead>
                  <tr className="border-b border-default text-xs uppercase tracking-wide text-muted">
                    <th scope="col" className="py-2.5 pr-4 font-bold">{t("colName")}</th>
                    <th scope="col" className="py-2.5 font-bold">{t("colPosition")}</th>
                  </tr>
                </thead>
                <tbody>
                  {res.data.contacts.map((contact, idx) => (
                    <tr key={`${contact.name}-${contact.position}-${idx}`} className="border-b border-subtle last:border-0">
                      <td className="py-3 pr-4 font-semibold text-ink">{contact.name}</td>
                      <td className="py-3 text-muted-strong">{formatPosition(contact.position)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </section>

      <div className="space-y-4 print:hidden">
        <SafetyRecordDecisionsPanel />
        <CustodianDestructionAction />
      </div>
    </div>
  );
}

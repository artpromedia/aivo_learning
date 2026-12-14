import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readAuditSource } from "@/lib/platform-api/server";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { AuditClient } from "./AuditClient";

export default async function AuditPage() {
  const t = await getTranslations("platformB.audit");
  const session = await requireConsole("audit");
  const canManage = mayManage(session, "audit");
  // The summary is the unfiltered first page. Its server adapter treats
  // partial and missing outcomes as success, so never infer outcome counts.
  const src = await readAuditSource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const actors = new Set(rows.map((r) => r.actor)).size;

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={<ReadOnlyPill />}
      />
      <details className="mb-4 text-sm text-ink">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline">{t("gapTitle")}</summary>
        <p className="break-words">{t("gapBody")}</p>
      </details>
      <StatStrip
        sourceId={SOURCE_IDS.auditLog}
        provenance={src}
        localTimestamps
        items={[
          { label: t("events"), value: v(rows.length) },
          { label: t("actors"), value: v(actors) },
        ]}
      />
      <AuditClient canManage={canManage} />
    </>
  );
}

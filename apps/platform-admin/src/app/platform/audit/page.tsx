import { getTranslations } from "next-intl/server";
import { UnavailablePanel } from "@/components/platform-admin-a/UnavailablePanel";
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
  // The stat strip reads the CURRENT summary server-side; the trail itself is
  // fetched by the grid through the cursor endpoint one page at a time, so the
  // full log never crosses to the browser (D20).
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
      <StatStrip
        sourceId={SOURCE_IDS.auditLog}
        provenance={src}
        items={[
          { label: t("events"), value: v(rows.length) },
          { label: t("successes"), value: null, tone: "ok" },
          { label: t("failures"), value: null, tone: "danger" },
          { label: t("actors"), value: v(actors) },
        ]}
      />
      <AuditClient canManage={canManage} />
      <UnavailablePanel title={t("gapTitle")} reason={t("gapBody")} />
    </>
  );
}

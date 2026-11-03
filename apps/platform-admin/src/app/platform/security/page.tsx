import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readSecuritySource } from "@/lib/platform-api/server";
import { SecurityClient } from "./SecurityClient";
import { getTranslations } from "next-intl/server";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";

export default async function SecurityPage() {
  const t = await getTranslations("platformB.security");
  const session = await requireConsole("security");
  const canManage = mayManage(session, "security");
  // Server read feeds the stat strip ONLY; the incident list is fetched by the
  // grid through the cursor endpoint one page at a time.
  const src = await readSecuritySource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const open = rows.filter((r) => r.status === "open").length;
  const investigating = rows.filter((r) => r.status === "investigating").length;
  const critical = rows.filter((r) => r.severity === "critical").length;
  const resolved = rows.filter((r) => r.status === "resolved").length;

  return (
    <>
      {/* Incident creation is the client island's "Open incident…" dialog
          (real POST + audit), also opened by the palette's ?new=incident
          intent — the header carries no server-side CTA. */}
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        sourceId={SOURCE_IDS.securityIncidents}
        provenance={src}
        items={[
          { label: t("open"), value: v(open) },
          { label: t("investigating"), value: v(investigating), tone: "warn" },
          { label: t("critical"), value: v(critical), tone: "danger" },
          { label: t("resolved"), value: v(resolved), tone: "ok" },
        ]}
      />
      <SecurityClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}

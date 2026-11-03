import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readSeatsSource } from "@/lib/platform-api/server";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { SeatsClient } from "./SeatsClient";
import { getLocale, getTranslations } from "next-intl/server";
import { ConsoleNote } from "@/components/platform-admin-b/ConsoleNote";

/**
 * Seat-enforcement console (§16). Shows live per-tenant seat utilization for
 * B2B (seat-licensed) tenants — `used` is the same learner count identity-svc
 * enforces against at provisioning time, so the console and the gate agree.
 * Operators can adjust a tenant's cap (the override the spec calls for):
 * tenant:write + step-up, audited; raising lets provisioning continue, lowering
 * blocks new learners without removing existing ones.
 */
export default async function SeatsPage() {
  const tb = await getTranslations("platformB.seats");
  const t = await getTranslations("platformB.common");
  const locale = await getLocale();
  const session = await requireConsole("seats");
  const canManage = mayManage(session, "seats");
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time.
  const src = await readSeatsSource();
  const rows = src.data ?? [];
  const v = (s: string) => (src.data == null ? null : s);

  const cappedRows = rows.filter((r) => r.seatLimit != null);
  const capacity = cappedRows.reduce((n, r) => n + (r.seatLimit ?? 0), 0);
  const used = cappedRows.reduce((n, r) => n + r.used, 0);
  const over = rows.filter((r) => r.status === "over").length;
  const near = rows.filter((r) => r.status === "warn").length;

  return (
    <>
      <PageHeader
        title={tb("title")}
        subtitle={tb("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        sourceId={SOURCE_IDS.seats}
        provenance={src}
        items={[
          { label: tb("tenants"), value: v(String(rows.length)), foot: tb("statFoots.seatLicensed") },
          { label: tb("usedCapacity"), value: v(`${used.toLocaleString(locale)} / ${capacity.toLocaleString(locale)}`), foot: tb("statFoots.unlimitedExcluded") },
          { label: tb("near"), value: v(String(near)), foot: tb("statFoots.nearThreshold"), tone: near > 0 ? "warn" : "neutral" },
          { label: tb("over"), value: v(String(over)), tone: over > 0 ? "danger" : "ok" },
        ]}
      />
      <ConsoleNote tone="info">{t("limitedCapacityOnly")}</ConsoleNote>
      <SeatsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}

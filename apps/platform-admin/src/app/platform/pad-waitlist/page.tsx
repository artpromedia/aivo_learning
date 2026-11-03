import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readPadWaitlistSource } from "@/lib/platform-api/server";
import { PadWaitlistClient } from "./PadWaitlistClient";
import { getTranslations } from "next-intl/server";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";

/**
 * Aivo Pad waitlist console. Hardware waitlist sign-ups captured by the public
 * marketing flow (`pad_waitlist_signups`) plus their refundable reservation
 * deposits (`pad_reservations`), read via admin-svc with every email masked
 * server-side. Refunding a held deposit is confirm-gated with an audit reason
 * and re-authorized (billing:manage) + hash-chained server-side.
 */
export default async function PadWaitlistPage() {
  const session = await requireConsole("padwaitlist");
  const canManage = mayManage(session, "padwaitlist");
  const t = await getTranslations("platformB.padWaitlist");
  // Summary reads on the server; the browser reads the full B05 list. Query
  // controls stay unavailable until this endpoint supports server pagination.
  const src = await readPadWaitlistSource();
  const view = src.data ?? { kpis: { signups: 0, depositsHeld: 0, depositValueCents: 0, conversionPct: 0, refundsInFlight: 0 }, rows: [], colorMix: [] };
  const v = (s: string) => (src.data == null ? null : s);

  const { kpis } = view;
  const liveSignups = view.rows.filter((r) => r.live).length;

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        sourceId={SOURCE_IDS.padWaitlist}
        provenance={src}
        items={[
          {
            label: t("refundsInFlight"),
            value: v(kpis.refundsInFlight.toLocaleString()),
            foot: t("pendingConfirmation"),
          },
          {
            label: t("stats.signups"),
            value: v(kpis.signups.toLocaleString()),
            foot: t("stats.liveFromSite", { count: liveSignups.toLocaleString() }),
          },
          {
            label: t("stats.depositsHeld"),
            value: v(kpis.depositsHeld.toLocaleString()),
            foot: t("stats.refundableReservations"),
            tone: "ok",
          },
          {
            label: t("stats.depositValue"),
            value: v(`$${(kpis.depositValueCents / 100).toLocaleString()}`),
            foot: t("stats.heldMinimum"),
          },
          {
            label: t("stats.conversion"),
            value: v(`${kpis.conversionPct}%`),
            foot: t("stats.conversionFoot"),
          },
        ]}
      />
      <PadWaitlistClient key={JSON.stringify([session.operatorId, canManage])} operatorId={session.operatorId} colorMix={view.colorMix} canManage={canManage} />
    </>
  );
}

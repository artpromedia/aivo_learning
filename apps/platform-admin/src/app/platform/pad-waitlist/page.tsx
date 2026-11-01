import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readPadWaitlistSource } from "@/lib/platform-api/server";
import { PadWaitlistClient } from "./PadWaitlistClient";
import { getTranslations } from "next-intl/server";

/**
 * AIVO Pad waitlist console. Hardware waitlist sign-ups captured by the public
 * marketing flow (`pad_waitlist_signups`) plus their refundable reservation
 * deposits (`pad_reservations`), read via admin-svc with every email masked
 * server-side. Refunding a held deposit is confirm-gated with an audit reason
 * and re-authorized (billing:manage) + hash-chained server-side.
 */
export default async function PadWaitlistPage() {
  const session = await requireConsole("padwaitlist");
  const canManage = mayManage(session, "padwaitlist");
  const t = await getTranslations("padDeposits");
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
        title="AIVO Pad waitlist"
        subtitle="Hardware waitlist sign-ups and refundable reservation deposits."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          {
            label: t("refundsInFlight"),
            value: v(kpis.refundsInFlight.toLocaleString()),
            foot: t("pendingConfirmation"),
          },
          {
            label: "Waitlist sign-ups",
            value: v(kpis.signups.toLocaleString()),
            foot: `${liveSignups.toLocaleString()} live from the site`,
          },
          {
            label: "Deposits held",
            value: v(kpis.depositsHeld.toLocaleString()),
            foot: "refundable reservations",
            tone: "ok",
          },
          {
            label: "Deposit value",
            value: v(`$${(kpis.depositValueCents / 100).toLocaleString()}`),
            foot: "held · min $75 each",
          },
          {
            label: "Deposit conversion",
            value: v(`${kpis.conversionPct}%`),
            foot: "of sign-ups reserve",
          },
        ]}
      />
      <PadWaitlistClient key={JSON.stringify([session.operatorId, canManage])} operatorId={session.operatorId} colorMix={view.colorMix} canManage={canManage} />
    </>
  );
}

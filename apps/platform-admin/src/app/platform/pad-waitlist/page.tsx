import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getPadWaitlist } from "@/lib/platform-api/server";
import { PadWaitlistClient } from "./PadWaitlistClient";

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
  const view = await getPadWaitlist();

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
        items={[
          {
            label: "Waitlist sign-ups",
            value: kpis.signups.toLocaleString(),
            foot: `${liveSignups.toLocaleString()} live from the site`,
          },
          {
            label: "Deposits held",
            value: kpis.depositsHeld.toLocaleString(),
            foot: "refundable reservations",
            tone: "ok",
          },
          {
            label: "Deposit value",
            value: `$${(kpis.depositValueCents / 100).toLocaleString()}`,
            foot: "held · min $75 each",
          },
          {
            label: "Deposit conversion",
            value: `${kpis.conversionPct}%`,
            foot: "of sign-ups reserve",
          },
        ]}
      />
      <PadWaitlistClient rows={view.rows} colorMix={view.colorMix} canManage={canManage} />
    </>
  );
}

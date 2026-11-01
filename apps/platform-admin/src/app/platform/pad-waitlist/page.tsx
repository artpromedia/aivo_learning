import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readPadWaitlistSource } from "@/lib/platform-api/server";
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
  // The stat strip + color-mix rail read the CURRENT summary server-side; the
  // sign-up list itself is fetched by the grid through the cursor endpoint one
  // page at a time, so the full list never crosses to the browser (D20).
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
            label: "Waitlist sign-ups",
            value: v(kpis.signups.toLocaleString()),
            foot: `${liveSignups.toLocaleString()} live from the site`,
          },
          {
            label: "Deposits held",
            value: v(kpis.depositsHeld.toLocaleString()),
            // Refunds waiting on the provider are neither held nor refunded;
            // surface them here rather than letting them vanish from both.
            foot:
              kpis.refundsInFlight > 0
                ? `${kpis.refundsInFlight.toLocaleString()} refund${kpis.refundsInFlight === 1 ? "" : "s"} waiting on the provider`
                : "refundable reservations",
            tone: kpis.refundsInFlight > 0 ? "warn" : "ok",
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
      <PadWaitlistClient colorMix={view.colorMix} canManage={canManage} />
    </>
  );
}

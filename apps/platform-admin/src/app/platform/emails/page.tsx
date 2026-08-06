import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readEmailsSource } from "@/lib/platform-api/server";
import { EmailsClient } from "./EmailsClient";

const FAILED = ["failed", "dead_letter", "bounced", "complained"];
const PENDING = ["pending", "sending"];

/**
 * Platform email-delivery console. Reads the comms-svc transactional outbox
 * (via admin-svc) so operators can see delivery status, diagnose failures
 * (recipient, template, attempts, provider error), and re-queue failed sends.
 * Resend is gated by platform-admin + step-up server-side and audited.
 */
export default async function EmailsPage() {
  const session = await requireConsole("emails");
  const canManage = mayManage(session, "emails");
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time (D20).
  const src = await readEmailsSource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const sent = rows.filter((r) => r.status === "sent").length;
  const failed = rows.filter((r) => FAILED.includes(r.status)).length;
  const pending = rows.filter((r) => PENDING.includes(r.status)).length;

  return (
    <>
      <PageHeader
        title="Email delivery"
        subtitle="Transactional email outbox (comms-svc) — delivery status, failures, and resend."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          { label: "Recent", value: v(rows.length) },
          { label: "Sent", value: v(sent), tone: "ok" },
          { label: "Failed", value: v(failed), tone: failed > 0 ? "danger" : "neutral" },
          { label: "Pending", value: v(pending), tone: pending > 0 ? "warn" : "neutral" },
        ]}
      />
      <EmailsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}

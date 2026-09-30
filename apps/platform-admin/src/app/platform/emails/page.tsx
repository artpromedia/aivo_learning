import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readEmailsSource } from "@/lib/platform-api/server";
import { emailStatusTotal, type EmailEventRow } from "@/lib/platform-api/types";
import { EmailsClient } from "./EmailsClient";

const FAILED: EmailEventRow["status"][] = ["failed", "dead_letter", "bounced", "complained"];
const PENDING: EmailEventRow["status"][] = ["pending", "sending"];

/**
 * Platform email-delivery console. Reads the comms-svc transactional outbox
 * (via admin-svc) so operators can see delivery status, diagnose failures
 * (recipient, template, attempts, provider error), and re-queue failed sends.
 * Resend is gated by platform-admin + step-up server-side and audited.
 */
export default async function EmailsPage() {
  const session = await requireConsole("emails");
  const canManage = mayManage(session, "emails");
  // The stat strip reads the whole-outbox status totals server-side; the list
  // itself is fetched by the grid through the cursor endpoint one page at a
  // time (D20).
  const src = await readEmailsSource();
  const summary = src.data ?? { total: 0, byStatus: {} };
  const v = (n: number) => (src.data == null ? null : String(n));

  const sent = emailStatusTotal(summary, ["sent"]);
  const failed = emailStatusTotal(summary, FAILED);
  const pending = emailStatusTotal(summary, PENDING);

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
          { label: "Total", value: v(summary.total) },
          { label: "Sent", value: v(sent), tone: "ok" },
          { label: "Failed", value: v(failed), tone: failed > 0 ? "danger" : "neutral" },
          { label: "Pending", value: v(pending), tone: pending > 0 ? "warn" : "neutral" },
        ]}
      />
      <EmailsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}

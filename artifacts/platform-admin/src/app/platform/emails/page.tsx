import { getTranslations } from "next-intl/server";
import { UnavailablePanel } from "@/components/platform-admin-a/UnavailablePanel";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readEmailsSource } from "@/lib/platform-api/server";
import { emailStatusTotal, type EmailEventRow } from "@/lib/platform-api/types";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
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
  const t = await getTranslations("platformB.emails");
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
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        sourceId={SOURCE_IDS.emailOutbox}
        provenance={src}
        items={[
          { label: t("total"), value: v(summary.total) },
          { label: t("sent"), value: v(sent), tone: "ok" },
          { label: t("failed"), value: v(failed), tone: failed > 0 ? "danger" : "neutral" },
          { label: t("pending"), value: v(pending), tone: pending > 0 ? "warn" : "neutral" },
        ]}
      />
      <EmailsClient canManage={canManage} operator={operatorOf(session)} />
      <UnavailablePanel title={t("gapTitle")} reason={t("gapBody")} />
    </>
  );
}

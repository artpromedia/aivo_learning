import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { LeadsInboxClient } from "./LeadsInboxClient";

/**
 * /platform/leads — the sales inbox (D01 §5 over contract C12). Server page
 * (route gate: `leads` console → PLATFORM_ADMIN / SALES in the UX matrix,
 * platform:read in the session) → client island that reads admin-svc's lead
 * queue through the BFF, where the service re-authorizes every call
 * (requireLeadAccess: PLATFORM_ADMIN or SALES, 401/403 otherwise).
 *
 * The island owns the honest state set: loading, empty, unauthorized,
 * unavailable, delivery-needs-attention, CRM-off — each distinct — plus the
 * per-row lifecycle / owner / handoff-retry actions, every rendered outcome
 * taken from the server's response. Infrastructure diagnostics (the last
 * handoff error string) are shown only to PLATFORM_ADMIN; Sales sees the
 * state word and the next action. No learner data exists on this wire.
 */
export default async function LeadsInboxPage() {
  const session = await requireConsole("leads");
  const canManage = mayManage(session, "leads");
  const t = await getTranslations("leads");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} actions={<>{!canManage && <ReadOnlyPill />}<ButtonLink href="/platform/leads/district-launch" variant="secondary">Signed contracts</ButtonLink></>} />
      <LeadsInboxClient
        canManage={canManage}
        operatorId={session.operatorId}
        showDiagnostics={session.wireRole === "PLATFORM_ADMIN"}
      />
    </>
  );
}

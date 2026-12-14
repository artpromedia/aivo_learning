import { getTranslations } from "next-intl/server";
import { BatchFiveSurface } from "@/components/platform-admin-a/BatchFiveSurface";
import Link from "next/link";
import { isConsoleAllowed, requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { getFocusOpsSummary } from "@/lib/platform-api/server";
import { FocusSummary } from "./FocusSummary";
import { FocusOpsClient } from "./FocusOpsClient";

/**
 * /platform/focus-ops — AIVO Focus operational health (Phase 19). Follows the
 * tenants template: server page (auth + summary fetch) → StatStrip +
 * PageHeader → client island (grids, drawers, step-up-gated actions).
 *
 * Truthfulness contract: every tile value is a real aggregate over persisted
 * rows (apps/web Focus tables via admin-svc's read-only projections +
 * billing-svc's focus_addon_subscriptions). A source that cannot be reached
 * renders "Unavailable" — never a zero. PII-safe: learner/device ids are
 * OPAQUE at platform scope; no learner names cross this console.
 */
export default async function FocusOpsPage() {
  const copy = await getTranslations("paA.focusOps");
  const session = await requireConsole("focus-ops");
  const canManage = mayManage(session, "focus-ops");
  const s = await getFocusOpsSummary();


  return (
    <BatchFiveSurface>
      <PageHeader
        title={copy("focusOps")}
        subtitle={copy("crossTenantAivoFocusHealthSessionsRelease")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <FocusSummary summary={s} />
      <FocusOpsClient canManage={canManage} operator={operatorOf(session)} />
      <p className="mt-4 text-xs font-semibold text-slate-500">
        {" "}{copy("everyReleaseQuarantineLandsInThe")}{" "}
        {isConsoleAllowed(session, "audit") ? (
          <Link href="/platform/audit?q=focus" className="underline underline-offset-2">
            {copy("globalAuditTrail")}
          </Link>
        ) : copy("globalAuditTrail")}
        {copy("metricsWithoutAPersistedCounterAreOmitted")}{s.omitted.length ? ` (${s.omitted.map((o) => o.metric).join(", ")})` : ""} {" "}{copy("neverInvented")}{" "}</p>
    </BatchFiveSurface>
  );
}

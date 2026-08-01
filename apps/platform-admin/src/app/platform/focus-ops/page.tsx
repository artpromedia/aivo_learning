import Link from "next/link";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getFocusOpsSummary } from "@/lib/platform-api/server";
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
  const session = await requireConsole("focus-ops");
  const canManage = mayManage(session, "focus-ops");
  const s = await getFocusOpsSummary();

  const num = (v: number | null | undefined): string => (v == null ? "Unavailable" : String(v));
  const ms = (v: number | null | undefined): string =>
    v == null ? "—" : v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${v}ms`;
  const liveEntitlements = s.entitlements
    ? ["active", "grace", "billing_retry"].reduce((n, k) => n + (s.entitlements!.byStatus[k] ?? 0), 0)
    : null;
  const releaseFailures = s.releases ? s.releases.last7d.failed + s.releases.last7d.timedOut : null;

  return (
    <>
      <PageHeader
        title="Focus Ops"
        subtitle="Cross-tenant AIVO Focus health: sessions, release rail, entitlements, store reconciliation."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      {!s.webFocusAvailable ? (
        <div className="mb-[18px] rounded-xl border border-amber-200 bg-amber-50 px-4 py-[9px] text-[13px] font-bold text-amber-800">
          Focus device/session tables are unavailable ({s.missingSources.join(", ") || "unknown source"}) — tiles and
          queues show only what can be read truthfully.
        </div>
      ) : null}
      <StatStrip
        items={[
          {
            label: "Active sessions",
            value: num(s.sessions?.active),
            foot: s.sessions ? `${s.sessions.beyondDeadline} beyond deadline · ${s.sessions.stranded} stranded` : "source unavailable",
            tone: s.sessions && s.sessions.stranded > 0 ? "danger" : "ok",
          },
          {
            label: "Failures (7d)",
            value: num(releaseFailures == null || s.commands == null ? null : releaseFailures + s.commands.failed24h),
            foot: s.releases && s.commands ? `${releaseFailures} release · ${s.commands.failed24h} command (24h)` : "source unavailable",
            tone: releaseFailures && releaseFailures > 0 ? "warn" : "neutral",
          },
          {
            label: "Live entitlements",
            value: num(liveEntitlements),
            foot: s.entitlements ? `${s.entitlements.byStatus["pending"] ?? 0} pending` : "source unavailable",
            tone: "info",
          },
          {
            label: "Release SLA p95",
            value: s.releases ? ms(s.releases.slaMs.p95) : "Unavailable",
            foot: s.releases
              ? `p50 ${ms(s.releases.slaMs.p50)} · ${s.releases.slaMs.samples} samples · store recon: ${
                  s.entitlements ? s.entitlements.ackExhausted + s.entitlements.stalePending : "—"
                } flagged`
              : "source unavailable",
            tone: "neutral",
          },
        ]}
      />
      <FocusOpsClient canManage={canManage} operator={operatorOf(session)} />
      <p className="mt-4 text-[12px] font-semibold text-slate-400">
        Every release/quarantine lands in the{" "}
        <Link href="/platform/audit?q=focus" className="underline underline-offset-2">
          global audit trail
        </Link>
        . Metrics without a persisted counter are omitted{s.omitted.length ? ` (${s.omitted.map((o) => o.metric).join(", ")})` : ""} — never invented.
      </p>
    </>
  );
}

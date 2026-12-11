import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { IntelTabs, IntelGap } from "@/components/intel/Pipeline";
import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readCapabilityRegistry } from "@/lib/adaptive-intel/readers";
import { CapabilityMatrixClient } from "@/components/adaptive-intel/CapabilityMatrixClient";

/**
 * Adaptive Intelligence Operations — Capability Matrix (ADMIN-CAP-01;
 * IA doc 01: Platform Admin → Adaptive Intelligence Operations, adjacent to
 * Model Operations, not merged).
 *
 * Reads model-serving-svc's capability registry through the house service
 * adapter. Everything on this console is read-only and aggregate-only; the
 * standing rule (copy deck): "A route's existence never renders green —
 * states come from signed verification receipts." A failed registry read
 * renders the designed unavailable console state — itself part of the design.
 *
 * Route gate: the intel-overview console key (Permission.PlatformRead) — the
 * same seats that reach the Intelligence Operations overview. Reached by URL
 * (/platform/intel/capabilities); the shared intel nav is untouched.
 */
export default async function CapabilityMatrixPage() {
  const view = await requireConsole("intel-overview");
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).models) return <IntelGap kind="permission_limited"/>;
  const canManage = mayManage(view, "intel-overview");
  const registry = await readCapabilityRegistry();
  const rows = registry.data;

  const tp = await getTranslations("platformB.intelPages.capabilities");
  const countBy = (state: string): number => rows?.filter((r) => r.state === state).length ?? 0;

  return (
    <>
      {enabled && <IntelTabs current="capabilities"/>}
      <PageHeader
        title={tp("title")}
        subtitle={tp("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: tp("stats.rows"), value: rows == null ? null : String(rows.length) },
          {
            label: tp("stats.live"),
            value: rows == null ? null : String(countBy("live")),
            tone: "ok",
          },
          {
            label: tp("stats.degraded"),
            value:
              rows == null
                ? null
                : String(countBy("degraded") + countBy("partial") + countBy("stale")),
            tone: countBy("degraded") + countBy("partial") + countBy("stale") > 0 ? "warn" : "ok",
          },
          {
            label: tp("stats.notRun"),
            value: rows == null ? null : String(countBy("not-run") + countBy("unavailable")),
            tone: countBy("unavailable") > 0 ? "danger" : "neutral",
          },
        ]}
        provenance={{ state: registry.state, source: registry.source, readAt: registry.readAt }}
      />
      <CapabilityMatrixClient
        rows={rows}
        readState={registry.state}
        reasonCode={registry.reasonCode ?? null}
      />
    </>
  );
}

import { requireConsole, mayManage } from "@/lib/auth/console";
import { Card, PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import {
  readStatusComponentsSource,
  readStatusIncidentsSource,
  readStatusMaintenancesSource,
} from "@/lib/platform-api/server";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { StatusPageClient } from "./StatusPageClient";

/**
 * /platform/status — operator surface over status-page-svc (WS5), the SINGLE
 * status store the public status page renders. Set component status, declare
 * incidents, walk the lifecycle (investigating → identified → monitoring →
 * resolved), post public updates, schedule maintenance.
 *
 * Honesty rules:
 *  - every feed keeps its read outcome: unconfigured / unreachable / forbidden
 *    render as explicit states, never as an empty-but-plausible console;
 *  - there are NO fixtures here — an invented incident list is a lie about
 *    production;
 *  - mutations are re-authorized by status-page-svc itself (PLATFORM_ADMIN
 *    writes via its rbac); this page's canManage is UX only.
 */
export default async function PlatformStatusPage() {
  const session = await requireConsole("status-page");
  const canManage = mayManage(session, "status-page");

  const [components, incidents, maintenances] = await Promise.all([
    readStatusComponentsSource(),
    readStatusIncidentsSource(),
    readStatusMaintenancesSource(),
  ]);

  return (
    <>
      <PageHeader
        title="Status page"
        subtitle="Public status-page operations — components, incidents, maintenance. What you change here is what families see."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <SourceBanner sources={[components, incidents, maintenances]} />
      <StatusPageClient
        canManage={canManage}
        components={components.state === "ok" || components.state === "empty" ? (components.data ?? []) : null}
        incidents={incidents.state === "ok" || incidents.state === "empty" ? (incidents.data ?? []) : null}
        maintenances={
          maintenances.state === "ok" || maintenances.state === "empty" ? (maintenances.data ?? []) : null
        }
      />
    </>
  );
}

/** One banner naming every feed that could not be read, with its reason. */
function SourceBanner({ sources }: { sources: Array<OverviewSourceResult<unknown>> }) {
  const failed = sources.filter((s) => s.state !== "ok" && s.state !== "empty");
  if (failed.length === 0) return null;
  return (
    <Card className="mb-4 border-amber-200 bg-amber-50">
      <div className="space-y-1">
        {failed.map((s) => (
          <div key={s.source} className="flex items-center gap-2.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span className="text-[13px] font-semibold text-amber-800">
              {s.source}:{" "}
              {s.state === "not_configured"
                ? "not configured for this control plane (STATUS_PAGE_SVC_URL unset)."
                : s.state === "permission_limited"
                  ? "this session is not permitted to read it."
                  : "unavailable — the status store is unknown, not healthy."}
              {s.reasonCode ? ` (${s.reasonCode})` : null}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

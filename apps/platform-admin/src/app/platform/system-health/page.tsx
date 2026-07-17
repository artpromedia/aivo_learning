import { requireConsole } from "@/lib/auth/console";
import { PageHeader, Card, Badge } from "@/components/primitives";
import { StatStrip } from "@/components/ui/StatStrip";
import { getPlatformHealth } from "@/lib/platform-api/server";

/**
 * /platform/system-health — status cards (not a table). Per-service health with
 * latency + uptime, plus the rollup strip. Read-only operational view.
 */
export default async function SystemHealthPage() {
  await requireConsole("system-health");
  const health = await getPlatformHealth();

  const ok = health.filter((h) => h.status === "ok").length;
  const degraded = health.filter((h) => h.status === "degraded").length;
  const down = health.filter((h) => h.status === "down").length;
  const measured = health
    .map((h) => h.latencyMs)
    .filter((ms): ms is number => typeof ms === "number" && Number.isFinite(ms) && ms > 0);
  const avgLatency = measured.length
    ? Math.round(measured.reduce((a, ms) => a + ms, 0) / measured.length)
    : null;

  const dot = (s: string) => (s === "ok" ? "bg-emerald-500" : s === "degraded" ? "bg-amber-500" : "bg-red-500");

  return (
    <>
      <PageHeader title="System health" subtitle="Service status and infrastructure signals." />
      {health.length === 0 ? (
        <Card className="border-amber-200 bg-amber-50">
          <div className="flex items-center gap-2.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span className="text-[13px] font-semibold text-amber-800">
              Service-health probe unavailable — the upstream aggregate could not be read.
              Status is unknown, not healthy.
            </span>
          </div>
        </Card>
      ) : null}
      <StatStrip
        items={[
          { label: "Operational", value: String(ok), tone: "ok" },
          { label: "Degraded", value: String(degraded), tone: "warn" },
          { label: "Down", value: String(down), tone: "danger" },
          { label: "Avg latency", value: avgLatency == null ? "—" : `${avgLatency} ms`, tone: "info" },
        ]}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {health.map((h) => (
          <Card key={h.service}>
            {(() => {
              const ms = typeof h.latencyMs === "number" && Number.isFinite(h.latencyMs) && h.latencyMs > 0 ? h.latencyMs : null;
              return (
                <>
            <div className="flex items-center gap-2.5">
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${dot(h.status)}`} />
              <span className="font-heading text-[15px] font-semibold text-ink">{h.service}</span>
              <Badge tone={h.status === "ok" ? "ok" : h.status === "degraded" ? "warn" : "danger"}>{h.status}</Badge>
            </div>
            <div className="mt-4 flex items-end justify-between">
              <div>
                <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Latency</div>
                <div className="mt-0.5 font-heading text-[22px] font-semibold text-ink tabular-nums">{ms == null ? <span className="text-sm text-slate-400">—</span> : <>{ms}<span className="text-sm text-slate-400"> ms</span></>}</div>
              </div>
              <div className="text-right">
                <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Uptime</div>
                <div className="mt-0.5 text-[13px] font-semibold text-slate-600">{h.uptime}</div>
              </div>
            </div>
                </>
              );
            })()}
          </Card>
        ))}
      </div>
    </>
  );
}

import { requireConsole } from "@/lib/auth/console";
import { getTranslations } from "next-intl/server";
import { PageHeader, Card, Badge } from "@/components/primitives";
import { StatStrip } from "@/components/ui/StatStrip";
import { getPlatformHealth } from "@/lib/platform-api/server";
import { wireValueLabel } from "@/i18n/wire-value-label";

/**
 * /platform/system-health — status cards (not a table). Per-service health with
 * latency + uptime, plus the rollup strip. Read-only operational view.
 */
export default async function SystemHealthPage() {
  await requireConsole("system-health");
  const common = await getTranslations("platformB.common");
  const copy = await getTranslations("platformB.systemHealth");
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
      <PageHeader title={copy("title")} subtitle={copy("description")} />
      {health.length === 0 ? (
        <Card className="border-amber-200 bg-amber-50">
          <div className="flex items-center gap-2.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span className="text-sm font-semibold text-amber-800">
              {copy("sourceUnavailable")}</span>
          </div>
        </Card>
      ) : (
        <StatStrip
          items={[
            { label: copy("operational"), value: String(ok), tone: "ok" },
            { label: copy("degraded"), value: String(degraded), tone: "warn" },
            { label: copy("down"), value: String(down), tone: "danger" },
            { label: copy("averageLatency"), value: avgLatency == null ? "—" : copy("latencyValue", { count: avgLatency }), tone: "info" },
          ]}
        />
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {health.map((h) => (
          <Card key={h.service}>
            {(() => {
              const ms = typeof h.latencyMs === "number" && Number.isFinite(h.latencyMs) && h.latencyMs > 0 ? h.latencyMs : null;
              return (
                <>
            <div className="flex items-center gap-2.5">
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${dot(h.status)}`} />
              <span className="font-heading text-base font-semibold text-ink">{h.service}</span>
              <Badge tone={h.status === "ok" ? "ok" : h.status === "degraded" ? "warn" : "danger"}>{wireValueLabel(h.status, (key) => common(key as never))}</Badge>
            </div>
            <div className="mt-4 flex items-end justify-between">
              <div>
                <div className="text-xs font-extrabold text-slate-500">{copy("latency")}</div>
                <div className="mt-0.5 font-heading text-xl font-semibold text-ink tabular-nums">{ms == null ? <span className="text-sm text-slate-500">—</span> : <>{ms}<span className="text-sm text-slate-500"> {copy("millisecondUnit")}</span></>}</div>
              </div>
              <div className="text-right">
                <div className="text-xs font-extrabold text-slate-500">{copy("uptime")}</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-600">{h.uptime}</div>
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

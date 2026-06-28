import { requireConsole } from "@/lib/auth/console";
import { ROLES } from "@/lib/rbac/roles";
import { PageHeader, Card, Badge } from "@/components/primitives";
import { StatStrip, ScopedBanner } from "@/components/ui/StatStrip";
import { getPlatformKpis, getPlatformHealth } from "@/lib/platform-api/server";

/**
 * /platform — Overview. The super admin sees the full cross-tenant dashboard;
 * every other role sees a tailored landing scoped to its consoles. Both are
 * server-rendered from permission-scoped aggregates.
 */
export default async function PlatformOverviewPage() {
  const session = await requireConsole("overview");
  const meta = ROLES[session.role];
  const [kpis, health] = await Promise.all([getPlatformKpis(), getPlatformHealth()]);

  const okCount = health.filter((h) => h.status === "ok").length;
  const degraded = health.filter((h) => h.status !== "ok").length;

  return (
    <>
      {session.role === "super" ? (
        <PageHeader title="Platform overview" subtitle="Cross-tenant operational summary across the AIVO control plane." />
      ) : (
        <>
          <ScopedBanner roleLabel={meta.label} color={meta.color} />
          <PageHeader title={`${meta.team} overview`} subtitle="Your team's slice of the platform, scoped to your permissions." />
        </>
      )}

      <StatStrip
        items={[
          { label: kpis[0]?.label ?? "Tenants", value: kpis[0]?.value ?? "—" },
          { label: kpis[1]?.label ?? "Learners", value: kpis[1]?.value ?? "—", tone: "ok" },
          { label: kpis[2]?.label ?? "Users", value: kpis[2]?.value ?? "—" },
          { label: kpis[3]?.label ?? "AI (24h)", value: kpis[3]?.value ?? "—", tone: "info" },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 !p-0">
          <div className="flex items-center gap-2.5 px-5 pb-3 pt-[15px]">
            <h2 className="font-heading text-[15.5px] font-semibold text-ink">Service health</h2>
            <span className="rounded-full border border-plane-200 bg-plane-100 px-2 py-0.5 text-[11.5px] font-bold text-slate-600">{health.length}</span>
            {degraded > 0 ? <Badge tone="warn">{degraded} degraded</Badge> : <Badge tone="ok">all operational</Badge>}
          </div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-y border-plane-100 bg-plane-50 text-[10.5px] uppercase tracking-[0.07em] text-slate-400">
                <th className="px-5 py-[11px] text-left font-extrabold">Service</th>
                <th className="px-4 py-[11px] text-left font-extrabold">Status</th>
                <th className="px-4 py-[11px] text-right font-extrabold">Latency</th>
                <th className="px-5 py-[11px] text-left font-extrabold">Uptime</th>
              </tr>
            </thead>
            <tbody>
              {health.map((h) => (
                <tr key={h.service} className="border-t border-plane-100">
                  <td className="px-5 py-3 font-bold text-ink">{h.service}</td>
                  <td className="px-4 py-3"><Badge tone={h.status === "ok" ? "ok" : h.status === "degraded" ? "warn" : "danger"}>{h.status}</Badge></td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-600">{h.latencyMs} ms</td>
                  <td className="px-5 py-3 text-slate-400">{h.uptime}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card>
          <h2 className="mb-1 font-heading text-[15.5px] font-semibold text-ink">Operational summary</h2>
          <p className="mb-4 text-[12.5px] text-slate-400">Live signal across platform services.</p>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-xl border border-plane-100 px-3.5 py-3">
              <span className="text-[13px] font-semibold text-slate-500">Operational services</span>
              <span className="font-heading text-lg font-semibold text-ink">{okCount}/{health.length}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-plane-100 px-3.5 py-3">
              <span className="text-[13px] font-semibold text-slate-500">Degraded / down</span>
              <span className={`font-heading text-lg font-semibold ${degraded ? "text-amber-600" : "text-emerald-600"}`}>{degraded}</span>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-aivo-primary/10 to-aivo-primary/5 px-3.5 py-3 text-[12.5px] font-semibold text-aivo-primary-dark">
              {meta.team} workspace · {session.role === "super" ? "full platform scope" : "scoped to your grants"}
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}

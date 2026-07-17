import { Suspense } from "react";
import {
  Building2, GraduationCap, Rocket, Armchair, Mail, CreditCard, ReceiptText, ShieldAlert,
  ListChecks, BrainCircuit, MapPinned, ScrollText, Sparkles, Activity,
} from "lucide-react";
import { requireConsole } from "@/lib/auth/console";
import { ROLES } from "@/lib/rbac/roles";
import { PageHeader, Card, Badge } from "@/components/primitives";
import { ScopedBanner } from "@/components/ui/StatStrip";
import { KpiCard, KpiGrid } from "@/components/ui/Kpi";
import { ChartCard, TrendChart, BarsChart, DonutChart, Funnel, ProgressBar } from "@/components/ui/charts";
import {
  getPlatformMetrics, getUsageTrends, getPlatformHealth, getTenants, getSeatRows,
  getEmailEvents, getBillingRows, getAuditEvents, getJobs, getSecurityIncidents, getLearners,
  getCurriculumMappings, getPilots,
} from "@/lib/platform-api/server";

/**
 * /platform — the operational command center. Server-rendered from
 * permission-scoped admin-svc aggregates: a clickable KPI grid (each card deep-
 * links to its filtered operational list), a chart wall (growth, distributions,
 * utilization, funnels), and the live service-health table. Every read degrades
 * independently, so one broken upstream shows an error/empty card — never a 500.
 */
export default async function PlatformOverviewPage() {
  const session = await requireConsole("overview");
  const meta = ROLES[session.role];

  return (
    <>
      {session.role === "super" ? (
        <PageHeader title="Platform overview" subtitle="Cross-tenant operational command center across the AIVO control plane." />
      ) : (
        <>
          <ScopedBanner roleLabel={meta.label} color={meta.color} />
          <PageHeader title={`${meta.team} overview`} subtitle="Your team's slice of the platform, scoped to your permissions." />
        </>
      )}

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardBody scope={session.role === "super" ? "full platform scope" : "scoped to your grants"} team={meta.team} />
      </Suspense>
    </>
  );
}

// Null-propagating: when either input is unavailable the rate is unavailable
// (null), never a fabricated 0%.
const pct = (n: number | null, d: number | null): number | null =>
  n == null || d == null ? null : d > 0 ? Math.round((n / d) * 100) : 0;
const FAILED_EMAIL = ["failed", "dead_letter", "bounced", "complained"];
const PENDING_EMAIL = ["pending", "sending"];

async function DashboardBody({ scope, team }: { scope: string; team: string }) {
  const [metrics, trends, health, tenants, seats, emails, billing, audit, jobs, security, learners, curriculum, pilots] =
    await Promise.all([
      getPlatformMetrics(), getUsageTrends(30), getPlatformHealth(), getTenants(), getSeatRows(),
      getEmailEvents(), getBillingRows(), getAuditEvents(), getJobs(), getSecurityIncidents(), getLearners(),
      getCurriculumMappings(), getPilots(),
    ]);

  // ── Derived metrics (all from the real readers above) ─────────────────────
  // Pilots come from billing-svc's real read model (same source as the Pilots
  // console), so a freshly provisioned pilot is counted here too.
  const activePilots = pilots.filter((p) => p.status === "active").length;
  const expiredPilots = pilots.filter((p) => p.status === "expired").length;

  const seatsUsed = seats.reduce((n, s) => n + s.used, 0);
  const seatsCap = seats.reduce((n, s) => n + (s.seatLimit ?? 0), 0);
  const seatsOver = seats.filter((s) => s.status === "over").length;
  const seatsWarn = seats.filter((s) => s.status === "warn").length;
  const seatUtil = pct(seatsUsed, seatsCap) ?? 0;

  const failedEmails = emails.filter((e) => FAILED_EMAIL.includes(e.status)).length;
  const pendingEmails = emails.filter((e) => PENDING_EMAIL.includes(e.status)).length;

  const pastDue = billing.filter((b) => b.status === "past_due").length;
  const canceled = billing.filter((b) => b.status === "canceled").length;

  const openIncidents = security.filter((s) => s.status !== "resolved").length;
  const failedJobs = jobs.filter((j) => j.status === "failed").length;
  const reviewLearners = learners.filter((l) => l.status === "review").length;
  const completionRate = pct(metrics.lessonRunsCompleted, metrics.lessonRunsTotal);

  const trendLearners = trends.points.map((p) => p.newLearners);
  const trendUsers = trends.points.map((p) => p.newUsers);
  const trendState = trends.points.length ? "ok" : trends.ok ? "empty" : "error";
  const metricsState = metrics.ok ? "ok" : "error";

  // ── Chart datasets ────────────────────────────────────────────────────────
  const tc = metrics.tenantCounts;
  const orgSlices = (
    tc
      ? [
          { label: "Districts", value: tc.district, color: "#7C3AED" },
          { label: "Schools", value: tc.school, color: "#06B6D4" },
          { label: "Families", value: tc.family, color: "#10B981" },
          { label: "Other", value: tc.unknown, color: "#94A3B8" },
        ]
      : []
  ).filter((s) => s.value > 0);

  const emailSlices = [
    { label: "Sent", value: emails.filter((e) => e.status === "sent").length, color: "#10B981" },
    { label: "Pending", value: emails.filter((e) => PENDING_EMAIL.includes(e.status)).length, color: "#F59E0B" },
    { label: "Failed", value: emails.filter((e) => e.status === "failed" || e.status === "dead_letter").length, color: "#EF4444" },
    { label: "Bounced", value: emails.filter((e) => e.status === "bounced" || e.status === "complained").length, color: "#6366F1" },
  ].filter((s) => s.value > 0);

  const seatBars = [...seats]
    .filter((s) => s.utilizationPct != null)
    .sort((a, b) => (b.utilizationPct ?? 0) - (a.utilizationPct ?? 0))
    .slice(0, 8)
    .map((s) => ({
      label: s.name.length > 12 ? `${s.name.slice(0, 11)}…` : s.name,
      value: Math.round(s.utilizationPct ?? 0),
      color: s.status === "over" ? "#EF4444" : s.status === "warn" ? "#F59E0B" : "#10B981",
    }));

  const billingBars = [
    { label: "Current", value: billing.filter((b) => b.status === "current").length, color: "#10B981" },
    { label: "Past due", value: pastDue, color: "#F59E0B" },
    { label: "Canceled", value: canceled, color: "#EF4444" },
  ];

  const tenantStatusBars = [
    { label: "Active", value: tenants.filter((t) => t.status === "active").length, color: "#10B981" },
    { label: "Trial", value: tenants.filter((t) => t.status === "trial").length, color: "#F59E0B" },
    { label: "Suspended", value: tenants.filter((t) => t.status === "suspended").length, color: "#EF4444" },
  ];

  const auditByCat = new Map<string, number>();
  for (const a of audit) {
    const cat = (a.action.split(".")[0] || "other").replace(/_/g, " ");
    auditByCat.set(cat, (auditByCat.get(cat) ?? 0) + 1);
  }
  const auditBars = [...auditByCat.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, value], i) => ({ label, value, color: ["#7C3AED", "#06B6D4", "#10B981", "#F59E0B", "#6366F1", "#EC4899"][i] }));

  const funnelSteps = [
    { label: "Lesson runs started", value: metrics.lessonRunsTotal ?? 0, color: "#06B6D4" },
    { label: "Completed", value: metrics.lessonRunsCompleted ?? 0, color: "#10B981" },
  ];

  const okHealth = health.filter((h) => h.status === "ok").length;
  const degradedHealth = health.length - okHealth;

  return (
    <div className="space-y-5">
      {/* KPI grid — every card deep-links to its filtered operational list */}
      <KpiGrid>
        <KpiCard label="Learner tenants" value={metrics.learnersTotal ?? 0} unavailable={metrics.learnersTotal == null} tone="violet" href="/platform/learners" icon={<GraduationCap className="h-4 w-4" />} spark={trendLearners} caption="across all orgs" />
        <KpiCard label="Organizations" value={metrics.tenantsTotal ?? 0} unavailable={metrics.tenantsTotal == null} tone="indigo" href="/platform/tenants" icon={<Building2 className="h-4 w-4" />} caption={metrics.tenantCounts ? `${metrics.tenantCounts.district} districts · ${metrics.tenantCounts.school} schools` : "breakdown unavailable"} />
        <KpiCard label="Active pilots" value={activePilots} tone="cyan" href="/platform/pilots?tab=Active" icon={<Rocket className="h-4 w-4" />} caption={`${expiredPilots} expired`} />
        <KpiCard label="Seat utilization" value={`${seatUtil}%`} tone={seatUtil >= 90 ? "amber" : "emerald"} href="/platform/seats" icon={<Armchair className="h-4 w-4" />} caption={`${seatsUsed.toLocaleString()} of ${seatsCap.toLocaleString()} seats`} />

        <KpiCard label="Seats over capacity" value={seatsOver} tone="rose" href="/platform/seats?tab=Over%20capacity" icon={<Armchair className="h-4 w-4" />} alert={seatsOver > 0} caption={`${seatsWarn} near cap`} />
        <KpiCard label="Failed emails" value={failedEmails} tone="rose" href="/platform/emails?tab=Failed" icon={<Mail className="h-4 w-4" />} alert={failedEmails > 0} caption={`${pendingEmails} pending`} />
        <KpiCard label="Past-due billing" value={pastDue} tone="amber" href="/platform/billing?tab=Past%20due" icon={<CreditCard className="h-4 w-4" />} alert={pastDue > 0} />
        <KpiCard label="Canceled subs" value={canceled} tone="slate" href="/platform/subscriptions?tab=Canceled" icon={<ReceiptText className="h-4 w-4" />} />

        <KpiCard label="Lesson completion" value={completionRate == null ? "" : `${completionRate}%`} unavailable={completionRate == null} tone="emerald" icon={<Sparkles className="h-4 w-4" />} caption={metrics.lessonRunsCompleted == null ? "completions unavailable" : `${metrics.lessonRunsCompleted.toLocaleString()} completed`} />
        <KpiCard label="AI requests (24h)" value={metrics.aiRequests24h ?? 0} unavailable={metrics.aiRequests24h == null} tone="sky" href="/platform/ai-governance" icon={<BrainCircuit className="h-4 w-4" />} caption={metrics.aiModelsActive24h == null || metrics.aiAvgLatencyMs24h == null ? "model stats unavailable" : `${metrics.aiModelsActive24h} models · ${metrics.aiAvgLatencyMs24h}ms`} />
        <KpiCard label="Open incidents" value={openIncidents} tone="rose" href="/platform/security" icon={<ShieldAlert className="h-4 w-4" />} alert={openIncidents > 0} />
        <KpiCard label="Failed jobs" value={failedJobs} tone="amber" href="/platform/jobs?tab=Failed" icon={<ListChecks className="h-4 w-4" />} alert={failedJobs > 0} />

        <KpiCard label="Learners needing review" value={reviewLearners} tone="amber" href="/platform/learners?tab=Needs%20review" icon={<GraduationCap className="h-4 w-4" />} alert={reviewLearners > 0} />
        <KpiCard label="Curriculum mappings" value={curriculum.length} tone="indigo" href="/platform/curriculum-mappings" icon={<MapPinned className="h-4 w-4" />} />
        <KpiCard label="Audit events" value={audit.length} tone="slate" href="/platform/audit" icon={<ScrollText className="h-4 w-4" />} caption="recent window" />
        <KpiCard label="Services healthy" value={`${okHealth}/${health.length || "—"}`} tone={degradedHealth ? "amber" : "emerald"} href="/platform/system-health" icon={<Activity className="h-4 w-4" />} alert={degradedHealth > 0} />
      </KpiGrid>

      {/* Growth + org mix */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          title="Platform growth"
          subtitle={`New learners and users per day · last ${trends.days} days`}
          state={trendState}
          errorDetail="usage-trends aggregate unavailable"
          badge={<Badge tone="info">{trendLearners.reduce((a, b) => a + b, 0).toLocaleString()} new learners</Badge>}
        >
          <TrendChart
            labels={trends.points.map((p) => p.day.slice(5))}
            series={[
              { label: "New learners", color: "#7C3AED", values: trendLearners },
              { label: "New users", color: "#06B6D4", values: trendUsers },
            ]}
          />
        </ChartCard>

        <ChartCard title="Organizations by type" subtitle="Tenant mix across the platform" state={metricsState === "ok" && orgSlices.length ? "ok" : metricsState === "error" ? "error" : "empty"}>
          <DonutChart slices={orgSlices} centerLabel="orgs" centerValue={metrics.tenantsTotal == null ? "—" : metrics.tenantsTotal.toLocaleString()} />
        </ChartCard>
      </div>

      {/* Email + seat utilization */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard title="Email delivery" subtitle="Transactional outbox status" state={emailSlices.length ? "ok" : "empty"} badge={failedEmails ? <Badge tone="danger">{failedEmails} failed</Badge> : <Badge tone="ok">healthy</Badge>}>
          <DonutChart slices={emailSlices} centerLabel="emails" />
        </ChartCard>

        <ChartCard className="lg:col-span-2" title="Seat utilization by tenant" subtitle="Top organizations by % of seat cap in use" state={seatBars.length ? "ok" : "empty"} badge={seatsOver ? <Badge tone="danger">{seatsOver} over cap</Badge> : undefined}>
          <BarsChart data={seatBars} />
        </ChartCard>
      </div>

      {/* Billing + tenant status + completion funnel */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard title="Subscription status" subtitle="Billing accounts by state" state={billing.length ? "ok" : "empty"}>
          <BarsChart data={billingBars} height={150} />
        </ChartCard>
        <ChartCard title="Tenant status" subtitle="Lifecycle distribution" state={tenants.length ? "ok" : "empty"}>
          <BarsChart data={tenantStatusBars} height={150} />
        </ChartCard>
        <ChartCard title="Lesson completion funnel" subtitle="Engagement → completion" state={metricsState === "ok" && (metrics.lessonRunsTotal ?? 0) > 0 ? "ok" : metricsState === "error" || metrics.lessonRunsTotal == null ? "error" : "empty"}>
          <Funnel steps={funnelSteps} />
          <div className="mt-3">
            <ProgressBar value={completionRate ?? 0} max={100} label="Completion rate" tone="#10B981" />
          </div>
        </ChartCard>
      </div>

      {/* Audit activity + service health */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2" title="Recent admin activity" subtitle="Audited actions by category" state={auditBars.length ? "ok" : "empty"}>
          <BarsChart data={auditBars} height={150} />
        </ChartCard>
        <Card>
          <h2 className="mb-1 font-heading text-[15.5px] font-semibold text-ink">Operational summary</h2>
          <p className="mb-4 text-[12.5px] text-slate-400">Live signal across platform services.</p>
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between rounded-xl border border-plane-100 px-3.5 py-3">
              <span className="text-[13px] font-semibold text-slate-500">Operational services</span>
              <span className="font-heading text-lg font-semibold text-ink">{okHealth}/{health.length}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-plane-100 px-3.5 py-3">
              <span className="text-[13px] font-semibold text-slate-500">Degraded / down</span>
              <span className={`font-heading text-lg font-semibold ${degradedHealth ? "text-amber-600" : "text-emerald-600"}`}>{degradedHealth}</span>
            </div>
            <ProgressBar value={metrics.aiEstimatedCostUsd24h ?? 0} max={Math.max(metrics.aiEstimatedCostUsd24h ?? 0, 5000)} label="AI spend (24h)" tone="#0EA5E9" caption={metrics.aiEstimatedCostUsd24h == null ? "AI spend unavailable" : `$${metrics.aiEstimatedCostUsd24h.toLocaleString()} estimated`} />
            <div className="rounded-xl bg-gradient-to-br from-aivo-primary/10 to-aivo-primary/5 px-3.5 py-3 text-[12.5px] font-semibold text-aivo-primary-dark">
              {team} workspace · {scope}
            </div>
          </div>
        </Card>
      </div>

      {/* Service health table */}
      <Card className="!p-0">
        <div className="flex items-center gap-2.5 px-5 pb-3 pt-[15px]">
          <h2 className="font-heading text-[15.5px] font-semibold text-ink">Service health</h2>
          <span className="rounded-full border border-plane-200 bg-plane-100 px-2 py-0.5 text-[11.5px] font-bold text-slate-600">{health.length}</span>
          {degradedHealth > 0 ? <Badge tone="warn">{degradedHealth} degraded</Badge> : <Badge tone="ok">all operational</Badge>}
        </div>
        {health.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-slate-400">Service-health probe unavailable.</div>
        ) : (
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
        )}
      </Card>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-hidden>
      <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-plane-200 bg-white px-[18px] py-[15px] shadow-sm">
            <div className="h-[3px] w-9 animate-pulse rounded-full bg-plane-200" />
            <div className="mt-3 h-3 w-20 animate-pulse rounded bg-plane-100" />
            <div className="mt-3 h-6 w-16 animate-pulse rounded bg-plane-100" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="h-64 animate-pulse rounded-2xl border border-plane-200 bg-white shadow-sm lg:col-span-2" />
        <div className="h-64 animate-pulse rounded-2xl border border-plane-200 bg-white shadow-sm" />
      </div>
    </div>
  );
}

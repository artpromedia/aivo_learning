import Link from "next/link";
import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { HealthCard, PostureTile, type IntelTone } from "@/components/intel/IntelChrome";
import {
  deriveIntelAlerts,
  getIntelBaseModels,
  getIntelCampaigns,
  getIntelCoverage,
  getIntelDatasets,
  getIntelDeployments,
  getIntelLicenses,
  getIntelReviewQueue,
  getIntelSources,
  getIntelStale,
  getIntelSyncRuns,
  notServed,
  type IntelAlert,
} from "@/lib/platform-api/intel";
import { mayManage } from "@/lib/auth/console";
import type { OverviewSourceResult } from "@/lib/platform-api/types";

/**
 * Intelligence Operations — Overview. Release posture (five independent
 * per-plane states, never one overall light) + twelve health cards, each
 * reading its own service and reporting independently: one degraded feed
 * never recolors a neighbour, and a failed read renders Unavailable with its
 * reason code — never zero (design principles 1 + 2).
 */
export default async function IntelOverviewPage() {
  const view = await requireConsole("intel-overview");
  const canManage = mayManage(view, "intel-overview");

  const [sources, runs, review, coverage, licenses, stale, datasets, campaigns, baseModels, deployments] =
    await Promise.all([
      getIntelSources(),
      getIntelSyncRuns(),
      getIntelReviewQueue(),
      getIntelCoverage(),
      getIntelLicenses(),
      getIntelStale(),
      getIntelDatasets(),
      getIntelCampaigns(),
      getIntelBaseModels(),
      getIntelDeployments(),
    ]);

  const fallbackPct = notServed<number>("ai-svc · hosted fallback share", "AI_SVC_FEED_NOT_SERVED");
  const policy = notServed<string>("adaptive policy read model", "ADAPTIVE_POLICY_ENDPOINT_NOT_SERVED");

  const alerts = deriveIntelAlerts({ stale, licenses, runs });
  const alertsRead: OverviewSourceResult<IntelAlert[]> = {
    state:
      stale.data == null && licenses.data == null && runs.data == null
        ? "unavailable"
        : stale.data == null || licenses.data == null || runs.data == null
          ? "partial"
          : alerts.length === 0
            ? "empty"
            : "ok",
    data: stale.data == null && licenses.data == null && runs.data == null ? null : alerts,
    source: "derived · staleness + licences + runs",
    readAt: new Date().toISOString(),
    reasonCode:
      stale.data == null && licenses.data == null && runs.data == null ? "all_inputs_unavailable" : undefined,
  };

  // Per-plane posture, each derived from ITS live read — a plane with no
  // serving read model says "No live read", never an invented GO.
  const failingCount = stale.data?.stale.filter((s) => s.failing).length ?? null;
  const syncPosture: { state: string; tone: IntelTone; note: string } =
    failingCount == null
      ? { state: "No live read", tone: "neutral", note: "Staleness feed unavailable — posture unknown, not green." }
      : failingCount > 0
        ? { state: "Attention", tone: "warn", note: `${failingCount} source${failingCount === 1 ? "" : "s"} failing sync.` }
        : { state: "Steady", tone: "ok", note: "All connectors inside their cadence SLAs." };
  const prodBindings = deployments.data?.filter((d) => d.active && d.stage === "production").length ?? null;
  const modelPosture: { state: string; tone: IntelTone; note: string } =
    prodBindings == null
      ? { state: "No live read", tone: "neutral", note: "Deployment registry unavailable — posture unknown." }
      : prodBindings === 0
        ? { state: "Hosted fallback", tone: "warn", note: "No self-hosted production binding — hosted providers serve." }
        : { state: "Serving", tone: "ok", note: `${prodBindings} production binding${prodBindings === 1 ? "" : "s"} active.` };

  return (
    <>
      <PageHeader
        title="Intelligence Operations"
        subtitle="Operational control over the content-and-model pipeline: source sync, human review, publication, rights, training data, campaigns, evaluations, deployments, adaptive policy."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />

      <section className="mb-5 rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
        <h2 className="font-heading text-sm font-semibold text-ink">Release posture</h2>
        <p className="mt-0.5 text-[12px] font-semibold text-slate-400">
          Five independent planes — one plane may hold while others go. Never collapsed into a
          single light.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <PostureTile
            label="Adaptive runtime"
            state="No live read"
            tone="neutral"
            note="No runtime posture feed is served yet — posture is unknown here, not green."
          />
          <PostureTile label="Curriculum sync" state={syncPosture.state} tone={syncPosture.tone} note={syncPosture.note} />
          <PostureTile label="Self-hosted models" state={modelPosture.state} tone={modelPosture.tone} note={modelPosture.note} />
          <PostureTile
            label="Client integration"
            state="No live read"
            tone="neutral"
            note="Client-parity posture has no serving feed yet — see the release evidence docs."
          />
          <PostureTile
            label="Operations"
            state="No live read"
            tone="neutral"
            note="Ops posture is read from CI + system health, not served here yet."
          />
        </div>
      </section>

      {/* Adaptive Intelligence Operations consoles (IA doc 01) — reference
          surfaces without an overview metric of their own, linked here so
          they are reachable from the intel estate, not URL-only. */}
      <section className="mb-5 rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
        <h2 className="font-heading text-sm font-semibold text-ink">Adaptive intelligence consoles</h2>
        <p className="mt-0.5 text-[12px] font-semibold text-slate-400">
          Read-only adaptive-runtime references: verified capability states, Today-Plan / retention
          operational health, and the Day-One state vocabulary.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Link
            href="/platform/intel/capabilities"
            className="group block rounded-[16px] border border-plane-200 bg-white p-4 transition hover:border-plane-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
          >
            <span className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Capability Matrix
            </span>
            <p className="mt-1 text-[12px] font-semibold text-slate-500">
              Verified adaptive capabilities per surface, subject, grade band, locale and modality —
              states come from signed verification receipts.
            </p>
          </Link>
          <Link
            href="/platform/intel/adaptive-health"
            className="group block rounded-[16px] border border-plane-200 bg-white p-4 transition hover:border-plane-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
          >
            <span className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Today Plan &amp; Retention health
            </span>
            <p className="mt-1 text-[12px] font-semibold text-slate-500">
              Operational health of the Today-Plan composer and retention scheduler — unknown renders
              as unknown, never fabricated.
            </p>
          </Link>
          <Link
            href="/platform/intel/state-gallery"
            className="group block rounded-[16px] border border-plane-200 bg-white p-4 transition hover:border-plane-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
          >
            <span className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              State Gallery
            </span>
            <p className="mt-1 text-[12px] font-semibold text-slate-500">
              The complete Day-One state vocabulary — a design-system reference, not a runtime status
              board.
            </p>
          </Link>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <HealthCard
          label="Source health"
          href="/platform/intel/sources"
          read={sources}
          value={(rows) => `${rows.filter((r) => r.state === "healthy").length} / ${rows.length}`}
          foot={(rows) => {
            const bad = rows.length - rows.filter((r) => r.state === "healthy").length;
            return bad > 0 ? `${bad} source${bad === 1 ? "" : "s"} need attention` : "all sources healthy";
          }}
          tone={(rows) => (rows.some((r) => r.state === "sync_failing" || r.state === "revoked") ? "danger" : rows.every((r) => r.state === "healthy") ? "ok" : "warn")}
        />
        <HealthCard
          label="Sync queue"
          href="/platform/intel/sync"
          read={runs}
          value={(rs) => String(rs.filter((r) => r.status === "pending" || r.status === "running").length)}
          foot={(rs) => {
            const dead = rs.filter((r) => r.status === "dead_letter").length;
            const failed = rs.filter((r) => r.status === "failed").length;
            return `${failed} failed · ${dead} dead letter`;
          }}
          tone={(rs) => (rs.some((r) => r.status === "dead_letter") ? "danger" : rs.some((r) => r.status === "failed") ? "warn" : "ok")}
        />
        <HealthCard
          label="Review backlog"
          href="/platform/intel/review"
          read={review}
          value={(q) => String(q.length)}
          foot={() => "synced drafts awaiting human review"}
          tone={(q) => (q.length > 5 ? "warn" : q.length > 0 ? "info" : "ok")}
        />
        <HealthCard
          label="Coverage"
          // The dedicated coverage console does not exist yet; the card's
          // jurisdiction figures come from the connector read, and Sources
          // is where those connectors are managed — a real destination,
          // not a 404 (admin-estate finding 12).
          href="/platform/intel/sources"
          read={coverage}
          value={(rows) => String(new Set(rows.map((r) => r.jurisdiction)).size)}
          foot={(rows) => `${rows.length} connector${rows.length === 1 ? "" : "s"} across jurisdictions`}
          tone="info"
        />
        <HealthCard
          label="License risk"
          href="/platform/intel/licenses"
          read={licenses}
          value={(d) => String(d.needsAttention.length)}
          foot={(d) => `${d.current.length} current grants`}
          tone={(d) => (d.needsAttention.some((l) => l.state === "expired") ? "danger" : d.needsAttention.length > 0 ? "warn" : "ok")}
        />
        <HealthCard
          label="Dataset readiness"
          href="/platform/intel/datasets"
          read={datasets}
          value={(ds) => `${ds.filter((d) => d.status === "approved").length} / ${ds.length}`}
          foot={(ds) => {
            const blocked = ds.filter((d) => d.blockedReason || d.status === "blocked").length;
            return blocked > 0 ? `${blocked} blocked on rights` : "no rights blocks";
          }}
          tone={(ds) => (ds.some((d) => d.blockedReason || d.status === "blocked") ? "danger" : "ok")}
        />
        <HealthCard
          label="Training campaigns"
          href="/platform/intel/campaigns"
          read={campaigns}
          value={(cs) => String(cs.filter((c) => c.status === "running").length)}
          foot={(cs) => {
            const failed = cs.filter((c) => c.status === "failed").length;
            return `${cs.length} total · ${failed} failed`;
          }}
          tone={(cs) => (cs.some((c) => c.status === "failed") ? "warn" : "info")}
        />
        <HealthCard
          label="Qualified artifacts"
          href="/platform/intel/evals"
          read={baseModels}
          value={(ms) => String(ms.filter((m) => (m.decision ?? "").toLowerCase().includes("approv")).length)}
          foot={(ms) => `${ms.length} in the registry`}
          tone="violet"
        />
        <HealthCard
          label="Active deployments"
          href="/platform/intel/deployments"
          read={deployments}
          value={(ds) => String(ds.filter((d) => d.active).length)}
          foot={(ds) => {
            const canary = ds.filter((d) => d.active && d.stage === "canary").length;
            return `${canary} canary`;
          }}
          tone="info"
        />
        <HealthCard
          label="Hosted fallback %"
          href="/platform/intel/deployments"
          read={fallbackPct}
          value={(v) => `${v}%`}
          tone="neutral"
        />
        <HealthCard
          label="Adaptive policy ranker"
          href="/platform/intel/policy"
          read={policy}
          value={(v) => v}
          tone="violet"
        />
        <HealthCard
          label="Critical alerts"
          href="/platform/intel/alerts"
          read={alertsRead}
          value={(as) => String(as.filter((a) => a.severity === "critical").length)}
          foot={(as) => `${as.length} open conditions`}
          tone={(as) => (as.some((a) => a.severity === "critical") ? "danger" : as.length > 0 ? "warn" : "ok")}
        />
      </div>
    </>
  );
}

import { controlPlaneEnabled } from "@/lib/control-plane";
import { IntelligencePipeline } from "@/components/intel/Pipeline";
import { stageFromQuery } from "@/lib/platform-api/intel-access";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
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
export default async function IntelOverviewPage({ searchParams }: { searchParams: Promise<{ stage?: string | string[] }> }) {
  const view = await requireConsole("intel-overview");
  if (controlPlaneEnabled()) {
    return <IntelligencePipeline view={view} stage={stageFromQuery((await searchParams).stage)} />;
  }
  const canManage = mayManage(view, "intel-overview");
  const t = await getTranslations("platformB.intelPages.overview");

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
      ? { state: t("posture.noLiveRead"), tone: "neutral", note: t("posture.syncUnavailable") }
      : failingCount > 0
        ? { state: t("posture.attention"), tone: "warn", note: t("posture.syncFailing", { count: failingCount }) }
        : { state: t("posture.steady"), tone: "ok", note: t("posture.syncSteady") };
  const prodBindings = deployments.data?.filter((d) => d.active && d.stage === "production").length ?? null;
  const modelPosture: { state: string; tone: IntelTone; note: string } =
    prodBindings == null
      ? { state: t("posture.noLiveRead"), tone: "neutral", note: t("posture.modelsUnavailable") }
      : prodBindings === 0
        ? { state: t("posture.hostedFallback"), tone: "warn", note: t("posture.modelsHosted") }
        : { state: t("posture.serving"), tone: "ok", note: t("posture.modelsServing", { count: prodBindings }) };

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />

      <section className="mb-5 rounded-lg border border-plane-200 bg-white p-5 ">
        <h2 className="font-heading text-sm font-semibold text-ink">{t("posture.heading")}</h2>
        <p className="mt-0.5 text-xs font-semibold text-slate-500">
          {t("posture.intro")}
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <PostureTile
            label={t("posture.adaptiveRuntime")}
            state={t("posture.noLiveRead")}
            tone="neutral"
            note={t("posture.adaptiveRuntimeNote")}
          />
          <PostureTile label={t("posture.curriculumSync")} state={syncPosture.state} tone={syncPosture.tone} note={syncPosture.note} />
          <PostureTile label={t("posture.selfHostedModels")} state={modelPosture.state} tone={modelPosture.tone} note={modelPosture.note} />
          <PostureTile
            label={t("posture.clientIntegration")}
            state={t("posture.noLiveRead")}
            tone="neutral"
            note={t("posture.clientIntegrationNote")}
          />
          <PostureTile
            label={t("posture.operations")}
            state={t("posture.noLiveRead")}
            tone="neutral"
            note={t("posture.operationsNote")}
          />
        </div>
      </section>

      {/* Adaptive Intelligence Operations consoles (IA doc 01) — reference
          surfaces without an overview metric of their own, linked here so
          they are reachable from the intel estate, not URL-only. */}
      <section className="mb-5 rounded-lg border border-plane-200 bg-white p-5 ">
        <h2 className="font-heading text-sm font-semibold text-ink">{t("consoles.heading")}</h2>
        <p className="mt-0.5 text-xs font-semibold text-slate-500">
          {t("consoles.intro")}
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Link
            href="/platform/intel/capabilities"
            className="group block rounded-lg border border-plane-200 bg-white p-4 transition hover:border-plane-300  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
          >
            <span className="text-xs font-extrabold text-slate-500">
              {t("consoles.capabilities")}
            </span>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              {t("consoles.capabilitiesNote")}
            </p>
          </Link>
          <Link
            href="/platform/intel/adaptive-health"
            className="group block rounded-lg border border-plane-200 bg-white p-4 transition hover:border-plane-300  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
          >
            <span className="text-xs font-extrabold text-slate-500">
              {t("consoles.adaptiveHealth")}
            </span>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              {t("consoles.adaptiveHealthNote")}
            </p>
          </Link>
          <Link
            href="/platform/intel/state-gallery"
            className="group block rounded-lg border border-plane-200 bg-white p-4 transition hover:border-plane-300  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
          >
            <span className="text-xs font-extrabold text-slate-500">
              {t("consoles.stateGallery")}
            </span>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              {t("consoles.stateGalleryNote")}
            </p>
          </Link>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <HealthCard
          label={t("cards.sourceHealth")}
          href="/platform/intel/sources"
          read={sources}
          value={(rows) => `${rows.filter((r) => r.state === "healthy").length} / ${rows.length}`}
          foot={(rows) => {
            const bad = rows.length - rows.filter((r) => r.state === "healthy").length;
            return bad > 0 ? t("cards.sourcesNeedAttention", { count: bad }) : t("cards.allSourcesHealthy");
          }}
          tone={(rows) => (rows.some((r) => r.state === "sync_failing" || r.state === "revoked") ? "danger" : rows.every((r) => r.state === "healthy") ? "ok" : "warn")}
        />
        <HealthCard
          label={t("cards.syncQueue")}
          href="/platform/intel/sync"
          read={runs}
          value={(rs) => String(rs.filter((r) => r.status === "pending" || r.status === "running").length)}
          foot={(rs) => {
            const dead = rs.filter((r) => r.status === "dead_letter").length;
            const failed = rs.filter((r) => r.status === "failed").length;
            return t("cards.syncFoot", { failed, dead });
          }}
          tone={(rs) => (rs.some((r) => r.status === "dead_letter") ? "danger" : rs.some((r) => r.status === "failed") ? "warn" : "ok")}
        />
        <HealthCard
          label={t("cards.reviewBacklog")}
          href="/platform/intel/review"
          read={review}
          value={(q) => String(q.length)}
          foot={() => t("cards.reviewFoot")}
          tone={(q) => (q.length > 5 ? "warn" : q.length > 0 ? "info" : "ok")}
        />
        <HealthCard
          label={t("cards.coverage")}
          // The dedicated coverage console does not exist yet; the card's
          // jurisdiction figures come from the connector read, and Sources
          // is where those connectors are managed — a real destination,
          // not a 404 (admin-estate finding 12).
          href="/platform/intel/sources"
          read={coverage}
          value={(rows) => String(new Set(rows.map((r) => r.jurisdiction)).size)}
          foot={(rows) => t("cards.coverageFoot", { count: rows.length })}
          tone="info"
        />
        <HealthCard
          label={t("cards.licenseRisk")}
          href="/platform/intel/licenses"
          read={licenses}
          value={(d) => String(d.needsAttention.length)}
          foot={(d) => t("cards.licenseFoot", { count: d.current.length })}
          tone={(d) => (d.needsAttention.some((l) => l.state === "expired") ? "danger" : d.needsAttention.length > 0 ? "warn" : "ok")}
        />
        <HealthCard
          label={t("cards.datasetReadiness")}
          href="/platform/intel/datasets"
          read={datasets}
          value={(ds) => `${ds.filter((d) => d.status === "approved").length} / ${ds.length}`}
          foot={(ds) => {
            const blocked = ds.filter((d) => d.blockedReason || d.status === "blocked").length;
            return blocked > 0 ? t("cards.datasetBlocked", { count: blocked }) : t("cards.datasetNoBlocks");
          }}
          tone={(ds) => (ds.some((d) => d.blockedReason || d.status === "blocked") ? "danger" : "ok")}
        />
        <HealthCard
          label={t("cards.trainingCampaigns")}
          href="/platform/intel/campaigns"
          read={campaigns}
          value={(cs) => String(cs.filter((c) => c.status === "running").length)}
          foot={(cs) => {
            const failed = cs.filter((c) => c.status === "failed").length;
            return t("cards.campaignsFoot", { total: cs.length, failed });
          }}
          tone={(cs) => (cs.some((c) => c.status === "failed") ? "warn" : "info")}
        />
        <HealthCard
          label={t("cards.qualifiedArtifacts")}
          href="/platform/intel/evals"
          read={baseModels}
          value={(ms) => String(ms.filter((m) => (m.decision ?? "").toLowerCase().includes("approv")).length)}
          foot={(ms) => t("cards.artifactsFoot", { count: ms.length })}
          tone="violet"
        />
        <HealthCard
          label={t("cards.activeDeployments")}
          href="/platform/intel/deployments"
          read={deployments}
          value={(ds) => String(ds.filter((d) => d.active).length)}
          foot={(ds) => {
            const canary = ds.filter((d) => d.active && d.stage === "canary").length;
            return t("cards.deploymentsFoot", { count: canary });
          }}
          tone="info"
        />
        <HealthCard
          label={t("cards.hostedFallback")}
          href="/platform/intel/deployments"
          read={fallbackPct}
          value={(v) => `${v}%`}
          tone="neutral"
        />
        <HealthCard
          label={t("cards.policyRanker")}
          href="/platform/intel/policy"
          read={policy}
          value={(v) => v}
          tone="violet"
        />
        <HealthCard
          label={t("cards.criticalAlerts")}
          href="/platform/intel/alerts"
          read={alertsRead}
          value={(as) => String(as.filter((a) => a.severity === "critical").length)}
          foot={(as) => t("cards.alertsFoot", { count: as.length })}
          tone={(as) => (as.some((a) => a.severity === "critical") ? "danger" : as.length > 0 ? "warn" : "ok")}
        />
      </div>
    </>
  );
}

import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { StatStrip } from "@/components/ui/StatStrip";
import { ReadSourceStatus } from "@/components/platform-admin-a/ReadSourceStatus";
import { explainerCacheRate, explainerMetricEvidence } from "@/components/platform-admin-a/metric-evidence";
import { CONTENT_SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader, Card, Badge } from "@/components/primitives";
import { getGenerationHealth } from "@/lib/generation-health/server";
import { labelDistribution, type MetricFamily } from "@/lib/generation-health/parse";
import { getServeModeView } from "@/lib/serve-mode/server";
import { wireValueLabel } from "@/i18n/wire-value-label";
import { ServeModePanel } from "./ServeModePanel";

/**
 * /platform/generation-health — Baseline & Generation health (board 1i) and
 * the platform lens of the Adult & Admin Console design.
 *
 * Read-only operational view over REAL sources only: the assessment/learning
 * `/metrics` counter families (source-mode + fallback distributions when the
 * running build exports them), the durable outbox backlog (submission/sync
 * health), and the sealed generation-certification scorecards. A source that
 * does not exist is reported as absent/unknown — never rendered as a zero.
 *
 * The serve-mode panel (effective lesson serve mode, authored-fallback rate,
 * gateway posture, recent serve provenance, audited rollback) rides the SAME
 * /metrics read — one scrape per render — plus its own three reads. The one
 * mutation on this page (rollback to authored_only) is step-up gated and
 * audited by admin-svc; seeing the console remains read-only authority.
 */
export default async function GenerationHealthPage() {
  const copy = await getTranslations("paA.generationHealth");
  const session = await requireConsole("generation-health");
  const view = await getGenerationHealth();

  const learning = view.metrics.find((m) => m.service === "learning");
  const serveMode = await getServeModeView({
    learningFamilies: learning?.families ?? [],
    learningMetricsReachable: Boolean(learning?.reachable),
    lessonScorecard: view.scorecards.lesson,
  });

  const evidence = explainerMetricEvidence(learning?.families ?? [], Boolean(learning?.reachable));
  const servesKnown = evidence.serves;
  const cacheRate = explainerCacheRate(evidence, view.explainers);
  const cacheValue = cacheRate === "no_serves" ? copy("noServesSinceBoot") : cacheRate == null ? null : `${Math.round(cacheRate * 100)}%`;
  const playbackKnown = evidence.playback;
  const backlogKnown = view.outbox.length > 0 && view.outbox.every((row) => row.configured && row.reachable && row.pending != null && row.deadLetter != null);
  const pending = backlogKnown ? String(view.outbox.reduce((sum, row) => sum + row.pending!, 0)) : null;
  const dead = backlogKnown ? String(view.outbox.reduce((sum, row) => sum + row.deadLetter!, 0)) : null;
  const anyFamilies = view.metrics.some((m) => m.families.length > 0);

  return (
    <>
      <PageHeader
        title={copy("baselineGenerationHealth")}
        subtitle={copy("serveModesSourceModeDistributionSubmissionSync")}
      />

      <div className="grid gap-3 lg:grid-cols-2 [&>div>div]:grid-cols-2">
        <StatStrip sourceId={CONTENT_SOURCE_IDS.backlog} items={[{ label: copy("pending"), value: pending, foot: copy("submissionSyncBacklog") }, { label: copy("deadLetter"), value: dead, foot: copy("confirmedBacklogReadsOnly"), tone: dead === "0" ? "ok" : "warn" }]} />
        <StatStrip sourceId={CONTENT_SOURCE_IDS.metrics} items={[{ label: copy("cacheHitRate"), value: cacheValue, foot: copy("sinceBootLessonExplainers") }, { label: copy("explainerServes"), value: servesKnown && view.explainers ? String(view.explainers.serves) : null, foot: copy("sinceBootNotCertifiedLessonCount") }]} />
      </div>
      <ReadSourceStatus sourceId={CONTENT_SOURCE_IDS.backlog} failed={!backlogKnown} />
      <ReadSourceStatus sourceId={CONTENT_SOURCE_IDS.metrics} failed={!learning?.reachable} partial={Boolean(learning?.reachable && (!evidence.serves || !evidence.cache || !evidence.retired || !evidence.playback))} />
      <p className="my-4 rounded-lg border border-plane-200 bg-plane-50 p-3 text-sm">{copy("allMetricsCountersResetAtProcessBoot")}</p>
      <ServeModePanel
        view={serveMode}
        // The rollback writes a FEATURE FLAG, so the UX gate mirrors the real
        // backend authority (feature_flags:write) rather than this console's
        // own read permission. admin-svc re-checks it either way.
        canRollBack={mayManage(session, "feature-flags")}
        operator={operatorOf(session)}
      />

      {/* ── Submission & sync health (durable outbox backlog) ─────────── */}
      <h2 className="mb-2 mt-6 font-heading text-base font-semibold text-ink">{copy("submissionSyncHealth")}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {view.outbox
          .filter((o) => o.configured)
          .map((o) => (
            <Card key={o.service}>
              <div className="flex items-center gap-2.5">
                <span className="font-heading text-base font-semibold text-ink">{o.service}{copy("svcOutbox")}</span>
                {o.reachable ? (
                  <Badge tone={o.pending == null || o.deadLetter == null ? "neutral" : o.deadLetter > 0 ? "danger" : o.pending > 0 ? "warn" : "ok"}>
                    {o.pending == null || o.deadLetter == null ? copy("unknown") : o.deadLetter > 0 ? copy("deadLetters") : o.pending > 0 ? copy("backlog") : copy("drained")}
                  </Badge>
                ) : (
                  <Badge tone="warn">{copy("unreachable")}</Badge>
                )}
              </div>
              {o.reachable ? (
                <dl className="mt-3 grid grid-cols-3 gap-3">
                  <div>
                    <dt className="text-xs font-semibold text-muted">{copy("pending")}</dt>
                    <dd className="mt-0.5 font-heading text-xl font-bold text-ink">{o.pending ?? copy("unavailable")}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-muted">{copy("deadLetter")}</dt>
                    <dd className="mt-0.5 font-heading text-xl font-bold text-ink">{o.deadLetter ?? copy("unavailable")}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-muted">{copy("oldestPending")}</dt>
                    <dd className="mt-0.5 font-heading text-xl font-bold text-ink">
                  {o.oldestPendingSeconds == null ? copy("unavailable") : copy("seconds", { count: o.oldestPendingSeconds })}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-3 text-sm font-semibold text-amber-800">
                  {" "}{copy("backlogEndpointUnreachableSyncHealthIsUnknown")}{" "}</p>
              )}
            </Card>
          ))}
        {view.outbox.every((o) => !o.configured) && (
          <Card className="border-amber-200 bg-amber-50 sm:col-span-2">
            <p className="text-sm font-semibold text-amber-800">
              {" "}{copy("neitherASSESSMENTSVCURLNorLEARNINGSVC")}{" "}</p>
          </Card>
        )}
      </div>

      {/* ── Generation / source-mode metric families ──────────────────── */}
      <h2 className="mb-2 mt-8 font-heading text-base font-semibold text-ink">{copy("generationSourceModeCountersSinceBoot")}</h2>
      {anyFamilies ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {view.metrics.flatMap((m) =>
            m.families.map((fam) => <FamilyCard key={`${m.service}:${fam.name}`} service={m.service} family={fam} />),
          )}
        </div>
      ) : (
        <Card className="border-slate-200">
          <p className="text-sm font-semibold text-muted">
            {view.metrics.some((m) => m.configured && m.reachable)
              ? copy("theRunningAssessmentLearningBuildsExportNo")
              : copy("theAssessmentLearningMetricsEndpointsCouldNot")}
          </p>
        </Card>
      )}

      {/* ── Lesson Explainers (ADR 0017) — derived from learning-svc ──── */}
      <h2 className="mb-2 mt-8 font-heading text-base font-semibold text-ink">{copy("lessonExplainers")}</h2>
      {view.explainers == null ? (
        <Card className="border-slate-200">
          <p className="text-sm font-semibold text-muted">
            {" "}{copy("learningSvcMetricsCouldNotBeRead")}{" "}</p>
        </Card>
      ) : !view.explainers.present ? (
        <Card className="border-slate-200">
          <p className="text-sm font-semibold text-muted">
            {" "}{copy("theRunningLearningSvcBuildExportsNo")}{" "}</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <div className="flex items-center gap-2.5">
              <span className="font-heading text-base font-semibold text-ink">{copy("servingSinceBoot")}</span>
              <Badge tone={!evidence.retired ? "neutral" : view.explainers.retiredCellServes > 0 ? "warn" : "neutral"}>
                {!evidence.retired ? copy("unavailable") : view.explainers.retiredCellServes > 0 ? copy("retiredCellsHit") : copy("noRetiredCellServesSinceBoot")}
              </Badge>
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-3">
              <div>
                <dt className="text-xs font-semibold text-muted">{copy("serves")}</dt>
                <dd className="mt-0.5 font-heading text-xl font-bold text-ink">{servesKnown ? view.explainers.serves : copy("unavailable")}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted">{copy("cacheHitRate")}</dt>
                <dd className="mt-0.5 font-heading text-xl font-bold text-ink">
                  {cacheValue ?? copy("unavailable")}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted">{copy("retiredCellServes")}</dt>
                <dd className="mt-0.5 font-heading text-xl font-bold text-ink">{evidence.retired ? view.explainers.retiredCellServes : copy("unavailable")}</dd>
              </div>
            </dl>
            {view.explainers.composeFailures.length > 0 && (
              <div className="mt-3">
                <div className="text-xs font-semibold text-muted">
                  {" "}{copy("composeFailuresTypedDescriptorAbsentLessonUnaffected")}{" "}</div>
                <ul className="mt-1.5 space-y-1">
                  {view.explainers.composeFailures.map((f) => (
                    <li key={f.label} className="flex items-center gap-2 text-xs">
                      <span className="font-mono text-muted">{f.label}</span>
                      <span className="ms-auto font-bold text-ink">{f.value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
          <Card>
            <div className="flex items-center gap-2.5">
              <span className="font-heading text-base font-semibold text-ink">{copy("playbackEngagement")}</span>
              <Badge tone="info">{copy("neverLearningEvidence")}</Badge>
            </div>
            {!playbackKnown ? <p className="mt-3 text-sm">{copy("playbackMetricFamilyIsUnavailableEngagementCounts")}</p> : view.explainers.playbackByEvent.length === 0 ? (
              <p className="mt-3 text-xs font-semibold text-muted">{copy("noEngagementEventsRecordedSinceBoot")}</p>
            ) : (
              <>
                <ul className="mt-3 space-y-1">
                  {view.explainers.playbackByEvent.slice(0, 8).map((d) => (
                    <li key={d.label} className="flex items-center gap-2 text-xs">
                      <span className="font-mono text-muted">{d.label}</span>
                      <span className="ms-auto font-bold text-ink">{d.value}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {view.explainers.playbackBySurface.map((d) => (
                    <Badge key={d.label} tone="info">
                      {d.label}: {d.value}
                    </Badge>
                  ))}
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {/* ── Certification state (sealed scorecards) ───────────────────── */}
      <h2 className="mb-2 mt-8 font-heading text-base font-semibold text-ink">{copy("generatedContentCertification")}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <ScorecardCard title={copy("lessonScriptGeneration")} card={view.scorecards.lesson} envKey="LESSON_SCORECARD_PATH" />
        <ScorecardCard
          title={copy("assessmentItemGeneration")}
          card={view.scorecards.assessment}
          envKey="ASSESSMENT_SCORECARD_PATH"
        />
      </div>
    </>
  );
}

const DISTRIBUTION_LABEL_KEYS = ["sourceMode", "source", "mode", "reason", "outcome", "status", "result"];

function FamilyCard({ service, family }: { service: string; family: MetricFamily }) {
  const copy = useTranslations("paA.generationHealth");
  const labelKey = DISTRIBUTION_LABEL_KEYS.find((k) => family.samples.some((s) => k in s.labels)) ?? null;
  const dist = labelKey ? labelDistribution(family, labelKey) : [];
  const max = dist.reduce((a, d) => Math.max(a, d.value), 0);
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs font-bold text-ink">{family.name}</span>
        <Badge tone="info">{service}{"-svc"}</Badge>
        <span className="ms-auto font-heading text-lg font-bold text-ink">{family.total}</span>
      </div>
      {labelKey && dist.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {dist.slice(0, 8).map((d) => (
            <li key={d.label} className="flex items-center gap-2.5">
              <span className="w-40 truncate font-mono text-xs text-muted">{d.label}</span>
              <span
                className="h-2 rounded-md bg-violet-600"
                style={{ width: `${max > 0 ? Math.max(4, Math.round((d.value / max) * 100)) : 4}%` }}
                aria-hidden
              />
              <span className="text-xs font-bold text-ink">{d.value}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** The closed set of validation-failure reasons validateScorecard() produces. */
const SCORECARD_INVALID_REASON_KEYS: Record<string, string> = {
  "not valid JSON": "invalidNotJson",
  "not a JSON object": "invalidNotJsonObject",
  "missing sha256 seal": "invalidMissingSeal",
  "sha256 seal does not match the document body": "invalidSealMismatch",
};

function ScorecardCard({
  title,
  card,
  envKey,
}: {
  title: string;
  card: import("@/lib/generation-health/parse").ScorecardState;
  envKey: string;
}) {
  const copy = useTranslations("paA.generationHealth");
  const common = useTranslations("platformB.common");
  return (
    <Card>
      <div className="flex items-center gap-2.5">
        <span className="font-heading text-base font-semibold text-ink">{title}</span>
        {card.state === "sealed" ? (
          <Badge tone={card.status === "certified" || card.status?.toUpperCase() === "PASS" ? "ok" : "warn"}>
            {card.status ? wireValueLabel(card.status, (key) => common(key as never)) : copy("sealed")}
          </Badge>
        ) : card.state === "not_configured" ? (
          <Badge tone="info">{copy("notConfigured")}</Badge>
        ) : (
          <Badge tone="danger">{wireValueLabel(card.state, (key) => common(key as never))}</Badge>
        )}
      </div>
      {card.state === "not_configured" && (
        <p className="mt-2.5 text-xs font-semibold text-muted">
          {envKey} {" "}{copy("isNotSetGeneratedContentEnablementIs")}{" "}</p>
      )}
      {card.state === "missing" && (
        <p className="mt-2.5 text-xs font-semibold text-rose-700">
          {" "}{copy("scorecardFileNotFoundAt")}{" "}<span className="font-mono">{card.path}</span> {" "}{copy("certificationStateUnknownTreatGeneratedServingAs")}{" "}</p>
      )}
      {card.state === "invalid" && (
        <p className="mt-2.5 text-xs font-semibold text-rose-700">
          {" "}{copy("scorecardAt")}{" "}<span className="font-mono">{card.path}</span> {" "}{copy("failedValidation")}{" "}{copy(SCORECARD_INVALID_REASON_KEYS[card.reason] ?? "invalidReasonUnknown")}{copy("anUnverifiableSealIsNotACertification")}{" "}</p>
      )}
      {card.state === "sealed" && (
        <dl className="mt-2.5 space-y-1">
          {card.sealedAt && (
            <div className="flex gap-2 text-xs">
              <dt className="font-semibold text-muted">{copy("sealed2")}</dt>
              <dd className="font-mono text-ink">{card.sealedAt}</dd>
            </div>
          )}
          {Object.entries(card.fields).map(([k, v]) => (
            <div key={k} className="flex gap-2 text-xs">
              <dt className="font-semibold text-muted">{k}</dt>
              <dd className="break-all font-mono text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}

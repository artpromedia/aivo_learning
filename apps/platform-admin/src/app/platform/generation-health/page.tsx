import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader, Card, Badge } from "@/components/primitives";
import { getGenerationHealth } from "@/lib/generation-health/server";
import { labelDistribution, type MetricFamily } from "@/lib/generation-health/parse";
import { getServeModeView } from "@/lib/serve-mode/server";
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
  const session = await requireConsole("generation-health");
  const view = await getGenerationHealth();

  const learning = view.metrics.find((m) => m.service === "learning");
  const serveMode = await getServeModeView({
    learningFamilies: learning?.families ?? [],
    learningMetricsReachable: Boolean(learning?.reachable),
    lessonScorecard: view.scorecards.lesson,
  });

  const anyFamilies = view.metrics.some((m) => m.families.length > 0);

  return (
    <>
      <PageHeader
        title="Baseline & Generation health"
        subtitle="Serve modes, source-mode distribution, submission/sync backlog, and generated-content certification state."
      />

      <ServeModePanel
        view={serveMode}
        // The rollback writes a FEATURE FLAG, so the UX gate mirrors the real
        // backend authority (feature_flags:write) rather than this console's
        // own read permission. admin-svc re-checks it either way.
        canRollBack={mayManage(session, "feature-flags")}
        operator={operatorOf(session)}
      />

      {/* ── Submission & sync health (durable outbox backlog) ─────────── */}
      <h2 className="mb-2 mt-6 font-heading text-[15px] font-semibold text-ink">Submission & sync health</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {view.outbox
          .filter((o) => o.configured)
          .map((o) => (
            <Card key={o.service}>
              <div className="flex items-center gap-2.5">
                <span className="font-heading text-[15px] font-semibold text-ink">{o.service}-svc outbox</span>
                {o.reachable ? (
                  <Badge tone={(o.deadLetter ?? 0) > 0 ? "danger" : (o.pending ?? 0) > 0 ? "warn" : "ok"}>
                    {(o.deadLetter ?? 0) > 0 ? "dead letters" : (o.pending ?? 0) > 0 ? "backlog" : "drained"}
                  </Badge>
                ) : (
                  <Badge tone="warn">unreachable</Badge>
                )}
              </div>
              {o.reachable ? (
                <dl className="mt-3 grid grid-cols-3 gap-3">
                  <div>
                    <dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">Pending</dt>
                    <dd className="mt-0.5 font-heading text-[20px] font-bold text-ink">{o.pending ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">Dead letter</dt>
                    <dd className="mt-0.5 font-heading text-[20px] font-bold text-ink">{o.deadLetter ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">Oldest pending</dt>
                    <dd className="mt-0.5 font-heading text-[20px] font-bold text-ink">
                      {o.oldestPendingSeconds == null ? "—" : `${o.oldestPendingSeconds}s`}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-3 text-[13px] font-semibold text-amber-800">
                  Backlog endpoint unreachable — sync health is unknown, not healthy.
                </p>
              )}
            </Card>
          ))}
        {view.outbox.every((o) => !o.configured) && (
          <Card className="border-amber-200 bg-amber-50 sm:col-span-2">
            <p className="text-[13px] font-semibold text-amber-800">
              Neither ASSESSMENT_SVC_URL nor LEARNING_SVC_URL is configured for the control plane — submission/sync
              health cannot be read in this environment.
            </p>
          </Card>
        )}
      </div>

      {/* ── Generation / source-mode metric families ──────────────────── */}
      <h2 className="mb-2 mt-8 font-heading text-[15px] font-semibold text-ink">Generation & source-mode counters</h2>
      {anyFamilies ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {view.metrics.flatMap((m) =>
            m.families.map((fam) => <FamilyCard key={`${m.service}:${fam.name}`} service={m.service} family={fam} />),
          )}
        </div>
      ) : (
        <Card className="border-slate-200">
          <p className="text-[13px] font-semibold text-muted">
            {view.metrics.some((m) => m.configured && m.reachable)
              ? "The running assessment/learning builds export no assessment_* / baseline_* / lesson_* metric families yet. Tiles appear here as those counters land — nothing is charted from invented data."
              : "The assessment/learning /metrics endpoints could not be read — the source-mode distribution is unknown, not zero."}
          </p>
        </Card>
      )}

      {/* ── Lesson Explainers (ADR 0017) — derived from learning-svc ──── */}
      <h2 className="mb-2 mt-8 font-heading text-[15px] font-semibold text-ink">Lesson Explainers</h2>
      {view.explainers == null ? (
        <Card className="border-slate-200">
          <p className="text-[13px] font-semibold text-muted">
            learning-svc /metrics could not be read — explainer serving health is unknown, not zero.
          </p>
        </Card>
      ) : !view.explainers.present ? (
        <Card className="border-slate-200">
          <p className="text-[13px] font-semibold text-muted">
            The running learning-svc build exports no lesson_explainer_* families yet — the feature is dark
            (AIVO_FEATURE_LESSON_EXPLAINERS off) or no serve has been attempted since boot.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <div className="flex items-center gap-2.5">
              <span className="font-heading text-[15px] font-semibold text-ink">Serving</span>
              <Badge tone={view.explainers.retiredCellServes > 0 ? "warn" : "ok"}>
                {view.explainers.retiredCellServes > 0 ? "retired cells hit" : "healthy"}
              </Badge>
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-3">
              <div>
                <dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">Serves</dt>
                <dd className="mt-0.5 font-heading text-[20px] font-bold text-ink">{view.explainers.serves}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">Cache hit rate</dt>
                <dd className="mt-0.5 font-heading text-[20px] font-bold text-ink">
                  {view.explainers.cacheHitRate == null ? "—" : `${Math.round(view.explainers.cacheHitRate * 100)}%`}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">Retired-cell serves</dt>
                <dd className="mt-0.5 font-heading text-[20px] font-bold text-ink">{view.explainers.retiredCellServes}</dd>
              </div>
            </dl>
            {view.explainers.composeFailures.length > 0 && (
              <div className="mt-3">
                <div className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">
                  Compose failures (typed; descriptor absent, lesson unaffected)
                </div>
                <ul className="mt-1.5 space-y-1">
                  {view.explainers.composeFailures.map((f) => (
                    <li key={f.label} className="flex items-center gap-2 text-[12px]">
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
              <span className="font-heading text-[15px] font-semibold text-ink">Playback engagement</span>
              <Badge tone="info">never learning evidence</Badge>
            </div>
            {view.explainers.playbackByEvent.length === 0 ? (
              <p className="mt-3 text-[12.5px] font-semibold text-muted">No engagement events recorded since boot.</p>
            ) : (
              <>
                <ul className="mt-3 space-y-1">
                  {view.explainers.playbackByEvent.slice(0, 8).map((d) => (
                    <li key={d.label} className="flex items-center gap-2 text-[12px]">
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
      <h2 className="mb-2 mt-8 font-heading text-[15px] font-semibold text-ink">Generated-content certification</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <ScorecardCard title="Lesson script generation" card={view.scorecards.lesson} envKey="LESSON_SCORECARD_PATH" />
        <ScorecardCard
          title="Assessment item generation"
          card={view.scorecards.assessment}
          envKey="ASSESSMENT_SCORECARD_PATH"
        />
      </div>
    </>
  );
}

const DISTRIBUTION_LABEL_KEYS = ["sourceMode", "source", "mode", "reason", "outcome", "status", "result"];

function FamilyCard({ service, family }: { service: string; family: MetricFamily }) {
  const labelKey = DISTRIBUTION_LABEL_KEYS.find((k) => family.samples.some((s) => k in s.labels)) ?? null;
  const dist = labelKey ? labelDistribution(family, labelKey) : [];
  const max = dist.reduce((a, d) => Math.max(a, d.value), 0);
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[12.5px] font-bold text-ink">{family.name}</span>
        <Badge tone="info">{service}-svc</Badge>
        <span className="ms-auto font-heading text-[18px] font-bold text-ink">{family.total}</span>
      </div>
      {labelKey && dist.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {dist.slice(0, 8).map((d) => (
            <li key={d.label} className="flex items-center gap-2.5">
              <span className="w-40 truncate font-mono text-[11.5px] text-muted">{d.label}</span>
              <span
                className="h-2 rounded-full bg-violet-600"
                style={{ width: `${max > 0 ? Math.max(4, Math.round((d.value / max) * 100)) : 4}%` }}
                aria-hidden
              />
              <span className="text-[12px] font-bold text-ink">{d.value}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ScorecardCard({
  title,
  card,
  envKey,
}: {
  title: string;
  card: import("@/lib/generation-health/parse").ScorecardState;
  envKey: string;
}) {
  return (
    <Card>
      <div className="flex items-center gap-2.5">
        <span className="font-heading text-[15px] font-semibold text-ink">{title}</span>
        {card.state === "sealed" ? (
          <Badge tone={card.status === "certified" || card.status?.toUpperCase() === "PASS" ? "ok" : "warn"}>
            {card.status ?? "sealed"}
          </Badge>
        ) : card.state === "not_configured" ? (
          <Badge tone="info">not configured</Badge>
        ) : (
          <Badge tone="danger">{card.state}</Badge>
        )}
      </div>
      {card.state === "not_configured" && (
        <p className="mt-2.5 text-[12.5px] font-semibold text-muted">
          {envKey} is not set — generated-content enablement is not certification-bound in this environment. That is a
          gap, not a pass.
        </p>
      )}
      {card.state === "missing" && (
        <p className="mt-2.5 text-[12.5px] font-semibold text-rose-700">
          Scorecard file not found at <span className="font-mono">{card.path}</span> — certification state unknown;
          treat generated serving as uncertified.
        </p>
      )}
      {card.state === "invalid" && (
        <p className="mt-2.5 text-[12.5px] font-semibold text-rose-700">
          Scorecard at <span className="font-mono">{card.path}</span> failed validation: {card.reason}. An unverifiable
          seal is not a certification.
        </p>
      )}
      {card.state === "sealed" && (
        <dl className="mt-2.5 space-y-1">
          {card.sealedAt && (
            <div className="flex gap-2 text-[12px]">
              <dt className="font-semibold text-muted">Sealed</dt>
              <dd className="font-mono text-ink">{card.sealedAt}</dd>
            </div>
          )}
          {Object.entries(card.fields).map(([k, v]) => (
            <div key={k} className="flex gap-2 text-[12px]">
              <dt className="font-semibold text-muted">{k}</dt>
              <dd className="break-all font-mono text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}

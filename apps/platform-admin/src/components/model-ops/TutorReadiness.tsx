// Server-renderable Tutor Readiness chrome (spec 09, screen 12) — the
// 14-row model-plane matrix over the EXISTING tutor-svc readiness feed plus
// tri-state joins onto the coverage / scorecards / deployments / routing
// reads. Stateless; honesty rules:
//   · a FAILED sibling read renders "unknown", never a pass and never an
//     absence — one plane's failure never recolors this matrix;
//   · the aggregate banner states EXACT counts ("12 of 14 production-ready")
//     and never asserts "all";
//   · a blocked row tints red and NAMES its blocking evidence
//     (e.g. EVAL_NOT_RUN_CADENCE);
//   · pause / kill controls live in /platform/tutor-ops — every row deep
//     links, nothing is duplicated here;
//   · the IEP Agent renders as a SEPARATE section, never a 15th row.
import Link from "next/link";
import {
  CircleCheck,
  CircleSlash,
  OctagonX,
  TriangleAlert,
} from "lucide-react";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { SourceLine, UnavailableValue } from "@/components/ui/FreshnessBadge";
import { NotInstrumented, ReadinessChip } from "@/components/tutor-ops/TutorOpsBits";
import { DigestCode, RouteMixBar, VerdictChip, ApprovalStateChip } from "@/components/model-ops/ModelOpsBits";
import { utcTime } from "@/lib/dashboard/provenance";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import {
  educoreServingScorecard,
  tutorBlockEvidence,
  tutorDatasetCell,
  tutorReadyCount,
  tutorRouteCell,
  tutorScorecardCell,
  type ModelOpsCoverageRow,
  type ModelOpsDeploymentRow,
  type ModelOpsRoutingPolicy,
  type ModelOpsScorecardRow,
  type ModelOpsTutorRow,
  type TutorDatasetCell,
  type TutorRouteCell,
  type TutorVerdictCell,
} from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";

export type TutorMatrixData = { generatedAt: string; windowDays: number; tutors: ModelOpsTutorRow[] };

export interface TutorReadinessReads {
  matrix: OverviewSourceResult<TutorMatrixData>;
  coverage: OverviewSourceResult<ModelOpsCoverageRow[]>;
  scorecards: OverviewSourceResult<ModelOpsScorecardRow[]>;
  deployments: OverviewSourceResult<ModelOpsDeploymentRow[]>;
  routing: OverviewSourceResult<ModelOpsRoutingPolicy[]>;
}

/* ------------------------------ Cell chips ------------------------------ */

/** Dataset-readiness chip (coverage matrix join) — icon + word, tri-state. */
export function DatasetCellChip({ cell }: { cell: TutorDatasetCell }) {
  if (cell.kind === "unread") {
    return (
      <IntelBadge tone="neutral" title={COPY.modelOps.datasetUnread}>
        <CircleSlash className="h-3 w-3" aria-hidden /> unavailable
      </IntelBadge>
    );
  }
  if (cell.kind === "missing") {
    return (
      <IntelBadge tone="warn" title={COPY.modelOps.datasetMissingRow}>
        <TriangleAlert className="h-3 w-3" aria-hidden /> no row served
      </IntelBadge>
    );
  }
  if (cell.state === "ready") {
    return (
      <IntelBadge tone="ok">
        <CircleCheck className="h-3 w-3" aria-hidden /> ready
      </IntelBadge>
    );
  }
  if (cell.state === "below_floor") {
    return (
      <IntelBadge tone="danger" title={`below floor: ${cell.failures.join(", ")}`}>
        <OctagonX className="h-3 w-3" aria-hidden /> below floor
      </IntelBadge>
    );
  }
  return (
    <IntelBadge tone="warn" title={COPY.modelOps.coverageCellNotMeasured}>
      <TriangleAlert className="h-3 w-3" aria-hidden /> not measured
    </IntelBadge>
  );
}

/** EduCore scorecard verdict chip for one tutor — tri-state join. */
export function ScorecardCellChip({ cell }: { cell: TutorVerdictCell }) {
  if (cell.kind === "unread") {
    return (
      <IntelBadge tone="neutral" title={COPY.modelOps.scorecardUnread}>
        <CircleSlash className="h-3 w-3" aria-hidden /> unavailable
      </IntelBadge>
    );
  }
  if (cell.kind === "missing") {
    return (
      <IntelBadge tone="danger" title={COPY.modelOps.scorecardNoVerdict}>
        <CircleSlash className="h-3 w-3" aria-hidden /> {COPY.modelOps.certNoVerdict}{" "}
        <span className="font-extrabold uppercase tracking-[0.05em]" data-blocking="true">
          · blocking
        </span>
      </IntelBadge>
    );
  }
  return <VerdictChip verdict={cell.verdict} />;
}

/**
 * Specialist scorecard cell — renders ONLY where the applied routing policy
 * pins a specialist deployment for the tutor (spec 09). The specialist's
 * scorecard state is joined deployment → artifact digest → scorecard; a
 * failed link in that chain renders "unknown", never a pass.
 */
export function SpecialistCell({
  route,
  deployments,
  scorecards,
}: {
  route: TutorRouteCell;
  deployments: ModelOpsDeploymentRow[] | null;
  scorecards: ModelOpsScorecardRow[] | null;
}) {
  if (route.kind === "unread") {
    return <NotInstrumented label={COPY.modelOps.routeUnread} />;
  }
  if (route.kind !== "route" || route.specialistRef == null) {
    return <NotInstrumented label={COPY.modelOps.specialistNone} />;
  }
  const dep = deployments?.find((d) => d.deploymentId === route.specialistRef) ?? null;
  const scorecard =
    dep?.artifactDigest != null
      ? scorecards?.find((s) => s.artifactDigest === dep.artifactDigest) ?? null
      : null;
  return (
    <div className="min-w-0">
      <MonoCode>{route.specialistRef}</MonoCode>
      <div className="mt-0.5">
        {scorecard != null ? (
          <ApprovalStateChip state={scorecard.state} />
        ) : (
          <IntelBadge tone="neutral" title={COPY.modelOps.scorecardUnread}>
            <CircleSlash className="h-3 w-3" aria-hidden /> scorecard unknown
          </IntelBadge>
        )}
      </div>
    </div>
  );
}

/** Kill-switch cell — word + tone, never colour alone. */
export function KillSwitchCell({ engaged, reason }: { engaged: boolean; reason: string }) {
  if (engaged) {
    return (
      <IntelBadge tone="danger" title={reason || "kill switch engaged"}>
        <OctagonX className="h-3 w-3" aria-hidden /> engaged
      </IntelBadge>
    );
  }
  return (
    <IntelBadge tone="ok">
      <CircleCheck className="h-3 w-3" aria-hidden /> not engaged
    </IntelBadge>
  );
}

/* --------------------------- Aggregate banner --------------------------- */

/**
 * The exact-count aggregate banner (spec 09): "12 of 14 production-ready —
 * not “all ready”". The word "all" is never asserted — at 14 of 14 the claim
 * is still the exact count.
 */
export function TutorReadyBanner({ tutors }: { tutors: ModelOpsTutorRow[] }) {
  const { ready, total } = tutorReadyCount(tutors);
  const allReady = ready === total && total > 0;
  return (
    <div
      className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-[12.5px] font-bold ${
        allReady
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-amber-200 bg-amber-50 text-amber-700"
      }`}
      title={COPY.modelOps.tutorsExactRule}
    >
      <span
        className={`h-2 w-2 rounded-full ${allReady ? "bg-emerald-500" : "bg-amber-500"}`}
        aria-hidden
      />
      <span className="tabular-nums">{COPY.modelOps.tutorsReady(ready, total)}</span>
      {!allReady ? <span>— {COPY.modelOps.tutorsNotAllSuffix}</span> : null}
    </div>
  );
}

/* ------------------------------- Matrix -------------------------------- */

const TH_CLS = "px-3 py-3 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400";
const TD_CLS = "px-3 py-2.5 align-top";

/**
 * The 14-row readiness matrix. Renders EXACTLY the tutors tutor-svc served —
 * one row per tutor, the IEP Agent never among them. Sibling reads join per
 * cell; the per-source provenance strip below the table names every feed,
 * its read time and its state.
 */
export function TutorReadinessMatrix({ reads }: { reads: TutorReadinessReads }) {
  const tutors = reads.matrix.data?.tutors ?? [];
  const servingScorecard = educoreServingScorecard(
    reads.scorecards.data,
    reads.deployments.data,
  );

  return (
    <section className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-1 pt-4">
        <h2 className="font-heading text-[16px] font-semibold text-ink">
          Per-tutor readiness · {tutors.length} tutors
        </h2>
        <TutorReadyBanner tutors={tutors} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1180px] border-collapse text-left">
          <caption className="sr-only">
            Per-tutor model-plane readiness: dataset coverage, EduCore scorecard, specialist,
            serving route mix, invalid-action rate, tool-failure rate, p95 latency, safety
            incidents, rollout stage and kill-switch state
          </caption>
          <thead>
            <tr>
              <th scope="col" className={`${TH_CLS} pl-5`}>Tutor · profile</th>
              <th scope="col" className={TH_CLS}>Tools</th>
              <th scope="col" className={TH_CLS}>Dataset</th>
              <th scope="col" className={TH_CLS}>EduCore scorecard</th>
              <th scope="col" className={TH_CLS}>Specialist</th>
              <th scope="col" className={TH_CLS}>Serving route · self / hosted / deterministic</th>
              <th scope="col" className={TH_CLS}>Invalid-action</th>
              <th scope="col" className={TH_CLS}>Tool failure</th>
              <th scope="col" className={TH_CLS}>p95</th>
              <th scope="col" className={TH_CLS}>Incidents</th>
              <th scope="col" className={TH_CLS}>Stage</th>
              <th scope="col" className={TH_CLS}>Kill switch</th>
              <th scope="col" className={`${TH_CLS} pr-5`}>Controls</th>
            </tr>
          </thead>
          <tbody>
            {tutors.map((t) => {
              const dataset = tutorDatasetCell(reads.coverage.data, t.tutorKey);
              const verdict = tutorScorecardCell(servingScorecard, t.tutorKey);
              const route = tutorRouteCell(reads.routing.data, t.tutorKey);
              const evidence = tutorBlockEvidence(t, verdict, dataset);
              const blocked = evidence.length > 0;
              return (
                <tr
                  key={t.tutorKey}
                  data-tutor-row={t.tutorKey}
                  data-blocked={blocked ? "true" : undefined}
                  className={`border-t border-plane-100 text-[12.5px] font-semibold text-slate-600 ${
                    blocked ? "bg-red-50/60" : ""
                  }`}
                >
                  <td className={`${TD_CLS} pl-5`}>
                    <div className="flex items-center gap-1.5">
                      <span aria-hidden>{t.emoji}</span>
                      <Link
                        href={`/platform/model-ops/tutors/${encodeURIComponent(t.tutorKey)}`}
                        className="font-extrabold text-ink hover:text-aivo-primary"
                      >
                        {t.name}
                      </Link>
                      <MonoCode>{t.profileVersion}</MonoCode>
                    </div>
                    <div className="text-[11px] text-slate-400">{t.subject}</div>
                    {blocked ? (
                      <div className="mt-1 text-[10.5px] font-bold text-red-700">
                        {COPY.modelOps.tutorsBlockedEvidence}{" "}
                        {evidence.map((code) => (
                          <MonoCode key={code} className="mr-1 text-red-700">
                            {code}
                          </MonoCode>
                        ))}
                      </div>
                    ) : null}
                  </td>
                  <td className={`${TD_CLS} text-[11.5px] tabular-nums`}>
                    {t.domainTools.length} tool{t.domainTools.length === 1 ? "" : "s"}
                    {t.tools.some((tool) => tool.disabled) ? (
                      <div className="font-bold text-red-600">
                        {t.tools.filter((tool) => tool.disabled).length} disabled
                      </div>
                    ) : null}
                  </td>
                  <td className={TD_CLS}>
                    <DatasetCellChip cell={dataset} />
                  </td>
                  <td className={TD_CLS}>
                    <ScorecardCellChip cell={verdict} />
                    {servingScorecard != null && verdict.kind !== "unread" ? (
                      <div className="mt-0.5">
                        <MonoCode>{servingScorecard.scorecardId}</MonoCode>
                      </div>
                    ) : null}
                  </td>
                  <td className={TD_CLS}>
                    <SpecialistCell
                      route={route}
                      deployments={reads.deployments.data}
                      scorecards={reads.scorecards.data}
                    />
                  </td>
                  <td className={TD_CLS}>
                    {route.kind === "route" && route.primaryRef != null ? (
                      <div className="mb-1">
                        <MonoCode>{route.primaryRef}</MonoCode>
                      </div>
                    ) : route.kind === "unread" ? (
                      <div className="mb-1">
                        <NotInstrumented label={COPY.modelOps.routeUnread} />
                      </div>
                    ) : route.kind === "no_applied_policy" ? (
                      <div className="mb-1 text-[10.5px] text-slate-400">
                        {COPY.modelOps.routeNoAppliedPolicy}
                      </div>
                    ) : route.kind === "no_rule" ? (
                      <div className="mb-1 text-[10.5px] text-slate-400">
                        {COPY.modelOps.routeNoRule}
                      </div>
                    ) : null}
                    <RouteMixBar mix={t.routeMix} />
                  </td>
                  <td className={`${TD_CLS} tabular-nums`}>
                    {t.metrics.noTraffic ? (
                      <NotInstrumented label={COPY.modelOps.invalidActionNoTraffic} />
                    ) : (
                      `${(t.metrics.invalidActionRate * 100).toFixed(1)}%`
                    )}
                  </td>
                  <td className={TD_CLS}>
                    {/* Decision traces do not record per-tool results —
                        honestly absent for every row, never a fabricated 0%. */}
                    <NotInstrumented label={COPY.modelOps.toolFailureNotInstrumented} />
                  </td>
                  <td className={`${TD_CLS} tabular-nums`}>
                    {t.metrics.noTraffic || t.metrics.p95LatencyMs == null ? (
                      <NotInstrumented
                        label={
                          t.metrics.noTraffic
                            ? COPY.modelOps.invalidActionNoTraffic
                            : "p95 could not be computed from the trace store on this read"
                        }
                      />
                    ) : (
                      `${t.metrics.p95LatencyMs} ms`
                    )}
                  </td>
                  <td className={`${TD_CLS} tabular-nums`}>
                    {t.openIncidents.state === "ok" ? (
                      t.openIncidents.count
                    ) : (
                      <NotInstrumented label={COPY.modelOps.safetyIncidentsUnavailable} />
                    )}
                  </td>
                  <td className={TD_CLS}>
                    <ReadinessChip state={t.readinessState} />
                    <div className="mt-0.5 text-[10.5px] tabular-nums text-slate-400">
                      {t.lifecycle.stage} @ {t.lifecycle.rolloutPercent}%
                    </div>
                  </td>
                  <td className={TD_CLS}>
                    <KillSwitchCell engaged={t.control.killSwitch} reason={t.control.reason} />
                  </td>
                  <td className={`${TD_CLS} pr-5`}>
                    {/* Controls DEEP LINK — pause/kill/traffic live in tutor-ops. */}
                    <Link
                      href={`/platform/tutor-ops/${encodeURIComponent(t.tutorKey)}`}
                      className="whitespace-nowrap text-[11.5px] font-bold text-aivo-primary hover:text-aivo-primary-dark"
                      title={COPY.modelOps.tutorsControlsElsewhere}
                    >
                      Tutor ops →
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* Per-source provenance — every joined feed names itself + read time. */}
      <div className="space-y-0.5 border-t border-plane-100 px-5 py-2.5">
        {(
          [
            ["readiness", reads.matrix],
            ["coverage", reads.coverage],
            ["scorecards", reads.scorecards],
            ["deployments", reads.deployments],
            ["routing", reads.routing],
          ] as const
        ).map(([label, read]) => (
          <div key={label} className="flex items-center gap-2">
            <SourceLine source={read.source} updated={`read ${utcTime(read.readAt)} UTC`} />
            {read.data == null ? (
              <MonoCode className="text-red-600">
                {(read.reasonCode ?? "unavailable").toUpperCase()}
              </MonoCode>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------- IEP Agent (separate) ------------------------- */

/**
 * IEP verdict chip — its own stricter vocabulary (certified | blocked).
 * Any other served word renders through the lifecycle chip (e.g.
 * `evaluation_pending`), never coerced onto "certified".
 */
function IepVerdictChip({ verdict }: { verdict: string | null }) {
  if (verdict == null) {
    return (
      <IntelBadge tone="danger" title={COPY.modelOps.iepNotServed}>
        <CircleSlash className="h-3 w-3" aria-hidden /> not served · blocking
      </IntelBadge>
    );
  }
  if (verdict === "certified") {
    return (
      <IntelBadge tone="ok">
        <CircleCheck className="h-3 w-3" aria-hidden /> certified
      </IntelBadge>
    );
  }
  if (verdict === "blocked") {
    return <VerdictChip verdict="blocked" />;
  }
  return <ApprovalStateChip state={verdict} />;
}

/**
 * The IEP Agent section (spec 09) — a SEPARATE section below the matrix,
 * never a 15th row. Stricter certification copy, certified-artifact pinning
 * derived from the REAL scorecards × deployments join, the human-review
 * requirement, and no canary semantics anywhere in it.
 */
export function IepAgentSection({
  scorecards,
  deployments,
}: {
  scorecards: OverviewSourceResult<ModelOpsScorecardRow[]>;
  deployments: OverviewSourceResult<ModelOpsDeploymentRow[]>;
}) {
  const cards = scorecards.data;
  const deps = deployments.data;
  const sorted =
    cards == null
      ? []
      : [...cards].sort((a, b) => (b.evaluatedAt ?? "").localeCompare(a.evaluatedAt ?? ""));
  // Certified-artifact pinning: a certified IEP scorecard whose artifact
  // digest matches an ACTIVE deployment. Any failed read → pin unknown.
  const pinned =
    cards == null || deps == null
      ? null
      : (() => {
          for (const s of sorted) {
            if (s.iepAgentVerdict !== "certified" || s.artifactDigest == null) continue;
            const dep = deps.find((d) => d.active && d.artifactDigest === s.artifactDigest);
            if (dep) return { scorecard: s, deployment: dep };
          }
          return undefined; // read succeeded; nothing certified is serving
        })();

  return (
    <section
      data-iep-separate="true"
      className="mt-4 rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-heading text-[16px] font-semibold text-ink">
          <span aria-hidden>🧩</span> {COPY.modelOps.iepSectionHeading}
        </h2>
        {cards == null ? (
          <IntelBadge tone="neutral" title={COPY.modelOps.iepPinUnread}>
            <CircleSlash className="h-3 w-3" aria-hidden /> unavailable
          </IntelBadge>
        ) : pinned != null ? (
          <IntelBadge tone="ok" title={COPY.modelOps.iepHumanReview}>
            <CircleCheck className="h-3 w-3" aria-hidden />{" "}
            {COPY.modelOps.iepCertifiedServing(
              pinned.scorecard.artifactRef ?? pinned.deployment.deploymentId,
            )}
          </IntelBadge>
        ) : pinned === undefined ? (
          <IntelBadge tone="danger" title={COPY.modelOps.iepNoCertifiedServing}>
            <OctagonX className="h-3 w-3" aria-hidden /> no certified artifact serving
          </IntelBadge>
        ) : (
          <IntelBadge tone="neutral" title={COPY.modelOps.iepPinUnread}>
            <CircleSlash className="h-3 w-3" aria-hidden /> pin unknown
          </IntelBadge>
        )}
      </div>
      <p className="mt-1.5 max-w-[860px] text-[12.5px] font-semibold leading-relaxed text-slate-500">
        {COPY.modelOps.iepNeverFifteenthRow}
      </p>
      <p className="mt-1 max-w-[860px] text-[12.5px] font-semibold leading-relaxed text-slate-500">
        {COPY.modelOps.iepHumanReview}
      </p>

      {cards == null ? (
        <div className="mt-3">
          <UnavailableValue />
          {scorecards.reasonCode ? (
            <MonoCode className="ml-2 text-red-600">
              {scorecards.reasonCode.toUpperCase()}
            </MonoCode>
          ) : null}
          <p className="mt-1 text-[12px] font-semibold text-slate-500">
            {COPY.modelOps.iepPinUnread}
          </p>
        </div>
      ) : sorted.length === 0 ? (
        <p className="mt-3 text-[12.5px] font-semibold text-slate-400">
          No scorecards served — the IEP verdict is absent, and an absence is never a
          certification.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-plane-50">
          {sorted.map((s) => (
            <li key={s.scorecardId} className="flex flex-wrap items-center gap-2 py-2">
              <MonoCode>{s.scorecardId}</MonoCode>
              {s.artifactRef ? (
                <span className="text-[12px] font-bold text-slate-600">{s.artifactRef}</span>
              ) : null}
              {s.artifactDigest ? <DigestCode digest={s.artifactDigest} /> : null}
              <span className="ml-auto">
                <IepVerdictChip verdict={s.iepAgentVerdict} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 border-t border-plane-100 pt-2">
        <SourceLine
          source={scorecards.source}
          updated={`read ${utcTime(scorecards.readAt)} UTC`}
        />
      </div>
    </section>
  );
}

/* --------------------------- Per-tutor detail --------------------------- */

function DetailRow({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-plane-50 py-1.5 last:border-b-0">
      <span className="text-[11.5px] font-bold text-slate-500">{k}</span>
      <span className="text-right text-[12.5px] font-extrabold text-ink">{children}</span>
    </div>
  );
}

/**
 * Per-tutor detail body (spec 09 detail route): identity + versions, the
 * persisted lifecycle head, readiness history (honestly not served yet),
 * scorecard refs across every served scorecard, and deep links — controls
 * stay in /platform/tutor-ops.
 */
export function TutorDetailBody({
  tutor,
  scorecards,
  history,
}: {
  tutor: ModelOpsTutorRow;
  scorecards: OverviewSourceResult<ModelOpsScorecardRow[]>;
  history: OverviewSourceResult<never[]>;
}) {
  const cards = scorecards.data;
  const refs =
    cards == null
      ? null
      : [...cards]
          .sort((a, b) => (b.evaluatedAt ?? "").localeCompare(a.evaluatedAt ?? ""))
          .map((s) => ({ scorecard: s, verdict: s.perTutorVerdicts[tutor.tutorKey] ?? null }));

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      {/* Identity + lifecycle head */}
      <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-[16px] font-semibold text-ink">
            <span aria-hidden>{tutor.emoji}</span> {tutor.name} · {tutor.subject}
          </h2>
          <ReadinessChip state={tutor.readinessState} />
          <KillSwitchCell engaged={tutor.control.killSwitch} reason={tutor.control.reason} />
        </div>
        <div className="mt-3">
          <DetailRow k="Profile version"><MonoCode>{tutor.profileVersion}</MonoCode></DetailRow>
          <DetailRow k="Persona version"><MonoCode>{tutor.personaVersion}</MonoCode></DetailRow>
          <DetailRow k="Toolset version"><MonoCode>{tutor.toolsetVersion}</MonoCode></DetailRow>
          <DetailRow k="Action policy"><MonoCode>{tutor.actionPolicyVersion}</MonoCode></DetailRow>
          <DetailRow k="Model family binding"><MonoCode>{tutor.modelFamilyBinding}</MonoCode></DetailRow>
          <DetailRow k="Stage @ rollout">
            <span className="tabular-nums">
              {tutor.lifecycle.stage} @ {tutor.lifecycle.rolloutPercent}%
            </span>
          </DetailRow>
          <DetailRow k="Lifecycle row">
            {tutor.lifecycle.persisted ? (
              <>
                persisted
                {tutor.lifecycle.updatedBy ? ` · by ${tutor.lifecycle.updatedBy}` : ""}
                {tutor.lifecycle.updatedAt ? ` · ${tutor.lifecycle.updatedAt.slice(0, 10)}` : ""}
              </>
            ) : (
              "registry default — no operator decision exists"
            )}
          </DetailRow>
          {tutor.lifecycle.recertRequired ? (
            <DetailRow k="Recertification">
              <IntelBadge tone="danger">
                <OctagonX className="h-3 w-3" aria-hidden /> recert hold
              </IntelBadge>
            </DetailRow>
          ) : null}
          {tutor.reasonCodes.length > 0 ? (
            <DetailRow k="Reason codes">
              {tutor.reasonCodes.map((c) => (
                <MonoCode key={c} className="ml-1 text-red-700">
                  {c.toUpperCase()}
                </MonoCode>
              ))}
            </DetailRow>
          ) : null}
        </div>
        <div className="mt-3 border-t border-plane-100 pt-2 text-[11.5px] font-semibold text-slate-400">
          {COPY.modelOps.tutorsControlsElsewhere}{" "}
          <Link
            href={`/platform/tutor-ops/${encodeURIComponent(tutor.tutorKey)}`}
            className="font-bold text-aivo-primary underline"
          >
            Open in Tutor operations →
          </Link>
        </div>
      </section>

      <div className="flex flex-col gap-4">
        {/* Readiness history — honestly not served yet. */}
        <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
          <h2 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            Readiness history
          </h2>
          <div className="mt-2 text-[13px] font-semibold text-freshness-unavailable">
            Unavailable
            {history.reasonCode ? (
              <MonoCode className="ml-1.5 text-red-600">{history.reasonCode.toUpperCase()}</MonoCode>
            ) : null}
          </div>
          <p className="mt-1 text-[12px] font-semibold text-slate-500">
            {COPY.modelOps.tutorHistoryNotServed}
          </p>
          <div className="mt-2 border-t border-plane-100 pt-2">
            <SourceLine source={history.source} updated={`read ${utcTime(history.readAt)} UTC`} />
          </div>
        </section>

        {/* Scorecard refs — this tutor's verdict on every served scorecard. */}
        <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
          <h2 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            Scorecard refs · {tutor.name}
          </h2>
          {refs == null ? (
            <div className="mt-2">
              <UnavailableValue />
              {scorecards.reasonCode ? (
                <MonoCode className="ml-2 text-red-600">
                  {scorecards.reasonCode.toUpperCase()}
                </MonoCode>
              ) : null}
              <p className="mt-1 text-[12px] font-semibold text-slate-500">
                {COPY.modelOps.scorecardUnread}
              </p>
            </div>
          ) : refs.length === 0 ? (
            <p className="mt-2 text-[12.5px] font-semibold text-slate-400">
              {COPY.modelOps.tutorScorecardRefsEmpty}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-plane-50">
              {refs.map(({ scorecard, verdict }) => (
                <li key={scorecard.scorecardId} className="flex flex-wrap items-center gap-2 py-2">
                  <Link
                    href={`/platform/model-ops/evaluations/${encodeURIComponent(scorecard.scorecardId)}`}
                    className="font-mono text-[11px] font-bold text-aivo-primary hover:text-aivo-primary-dark"
                  >
                    {scorecard.scorecardId}
                  </Link>
                  {scorecard.artifactRef ? (
                    <span className="text-[12px] font-bold text-slate-600">{scorecard.artifactRef}</span>
                  ) : null}
                  {scorecard.evaluatedAt ? (
                    <span className="text-[11px] font-semibold tabular-nums text-slate-400">
                      {scorecard.evaluatedAt.slice(0, 10)}
                    </span>
                  ) : null}
                  <span className="ml-auto">
                    {verdict == null ? (
                      <IntelBadge tone="danger" title={COPY.modelOps.scorecardNoVerdict}>
                        <CircleSlash className="h-3 w-3" aria-hidden /> {COPY.modelOps.certNoVerdict}
                      </IntelBadge>
                    ) : (
                      <VerdictChip verdict={verdict} />
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 border-t border-plane-100 pt-2">
            <SourceLine
              source={scorecards.source}
              updated={`read ${utcTime(scorecards.readAt)} UTC`}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

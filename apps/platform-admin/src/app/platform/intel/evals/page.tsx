import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { EvaluationEvidence } from "@/components/intel/EvaluationEvidence";
import { unavailableIntel } from "@/lib/platform-api/intel-pipeline";
import { PipelineHeader, RestrictedStage } from "@/components/intel/Pipeline";
import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import {
  getIntelBaseModels,
  getIntelCandidates,
  nextActionLabel,
  type IntelBaseModelRow,
  type IntelCandidateRow,
  type OperatorEvidenceItem,
  type OperatorNextAction,
} from "@/lib/platform-api/intel";
import { EVALUATION_REGISTRY_NOT_SERVED, getEvaluationRegistry } from "./registry-read";
import { getTranslations } from "next-intl/server";

const BASE_TONE: Record<NonNullable<IntelBaseModelRow["evaluationState"]>, IntelTone> = {
  approved: "ok",
  rejected: "danger",
  evaluating: "warn",
  candidate: "neutral",
};
const QUALIFICATION_TONE: Record<IntelCandidateRow["qualificationState"], IntelTone> = {
  qualified: "ok",
  rejected: "danger",
  evaluating: "warn",
  unevaluated: "neutral",
  not_applicable: "neutral",
};
const EVIDENCE_TONE: Record<OperatorEvidenceItem["state"], IntelTone> = {
  measured: "ok",
  synthetic: "warn",
  stale: "warn",
  missing: "neutral",
};
const SAFETY_CATEGORY = /pii|privacy|safety|harm|injection|inversion|membership|poison/i;

/**
 * Evaluations — C13: two DISTINCT kinds rendered from typed fields.
 *
 *  - Base-model EVALUATION (registry rows, `base-model/1`):
 *    `evaluationState` ∈ candidate | evaluating | approved | rejected.
 *  - Derivative QUALIFICATION (completed campaigns as `candidate/1`):
 *    `qualificationState` ∈ unevaluated | evaluating | qualified | rejected |
 *    not_applicable, with the candidate's own evaluation record (status,
 *    failed categories, eligibility) beside it.
 *
 * Nothing here is computed from a label substring. Safety categories carry
 * "SAFETY · NO WAIVER": no role can waive them. The evaluation-only registry
 * section (CC-22) renders digests and states only — no item, answer, rubric
 * or holdout is ever rendered here.
 */
export default async function IntelEvalsPage({searchParams}: {searchParams?:Promise<{section?:string|string[];cursor?:string|string[]}>}) {
  const t = await getTranslations("platformB.intelPages");
  const common = await getTranslations("platformB.common");
  const view = await requireConsole("intel-evals");
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).canSummarize("evals")) {
    return <RestrictedStage view={view} stage="evals" />;
  }
  const canManage = mayManage(view, "intel-evals");
  const [models, candidates, registry] = await Promise.all([getIntelBaseModels(), getIntelCandidates(), enabled ? unavailableIntel(EVALUATION_REGISTRY_NOT_SERVED, "admin-svc.evaluation-registry") : getEvaluationRegistry()]);
  const rows = models.data ?? [];
  const cands = candidates.data ?? [];
  const reg = registry.data;
  const shortDigest = (d: string | null) => (d ? `${d.slice(0, 19)}…` : "—");
  const tx = t as unknown as EvalsTranslator;

  return (
    <>
      {enabled && <PipelineHeader view={view} selected="evals" />}
      <PageHeader
        title={t("evals.title")}
        subtitle={t("evals.subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: t("evals.stats.baseModels"), value: models.data == null ? null : String(rows.length) },
          {
            label: t("evals.stats.approvedBases"),
            value: models.data == null ? null : String(rows.filter((m) => m.evaluationState === "approved").length),
            tone: "ok",
          },
          {
            label: t("evals.stats.rejectedBases"),
            value: models.data == null ? null : String(rows.filter((m) => m.evaluationState === "rejected").length),
            tone: "neutral",
          },
          { label: t("evals.stats.candidates"), value: candidates.data == null ? null : String(cands.length), foot: t("evals.stats.candidatesFoot") },
          {
            label: t("evals.stats.eligibleCandidates"),
            value: candidates.data == null ? null : String(cands.filter((c) => c.eligible).length),
            tone: cands.some((c) => c.eligible) ? "ok" : "neutral",
            foot: t("evals.stats.eligibleFoot"),
          },
        ]}
        provenance={{ state: models.state, source: models.source, readAt: models.readAt }}
      />

      <section aria-labelledby="candidates-heading">
        <h2 id="candidates-heading" className="text-base font-extrabold text-ink">
          {t("evals.candidates.heading")}
        </h2>
        <p className="mt-1 text-xs font-semibold text-slate-500">
          {t.rich("evals.candidates.intro", { code: (chunks) => <MonoCode>{chunks}</MonoCode> })}
        </p>
        {candidates.data == null ? (
          <div className="mt-3 rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-freshness-unavailable ">
            {t("evals.candidates.unreadable")}
            {candidates.reasonCode ? <MonoCode className="ml-1.5 text-red-700">{candidates.reasonCode.toUpperCase()}</MonoCode> : null}
            {t("evals.notRealData")}
          </div>
        ) : cands.length === 0 ? (
          <div className="mt-3 rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-slate-500 ">
            {t("evals.candidates.empty")}
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            {cands.map((c) => (
              <article key={c.campaignId} className="rounded-lg border border-plane-200 bg-white p-5 ">
                <header className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink">{c.name ?? c.campaignId}</span>
                  <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-xs">{c.campaignId}</MonoCode>
                  <IntelBadge tone="violet">{c.candidateState}</IntelBadge>
                  <IntelBadge tone={c.eligible ? "ok" : "neutral"}>{c.eligible ? t("evals.candidates.eligible") : t("evals.candidates.notEligible")}</IntelBadge>
                  <IntelBadge tone={QUALIFICATION_TONE[c.qualificationState]} title={t("evals.candidates.qualificationSource", { source: c.qualificationSource })}>
                    {t("evals.candidates.qualification", { state: c.qualificationState.replace(/_/g, " ") })}
                  </IntelBadge>
                  <IntelBadge tone={c.evaluationStatus === "ran" ? "ok" : c.evaluationStatus === "failed" ? "danger" : "neutral"}>
                    {t("evals.candidates.evaluation", { status: c.evaluationStatus ?? t("evals.unknown") })}
                  </IntelBadge>
                  <IntelBadge tone="neutral" title={t("evals.candidates.identityKind")}>
                    {c.identityKind.replace(/_/g, " ")}
                  </IntelBadge>
                  <Link
                    href={`/platform/intel/campaigns/${encodeURIComponent(c.campaignId)}`}
                    className="text-xs font-bold text-aivo-primary hover:underline"
                    aria-label={t("evals.candidates.executionDetailFor", { name: c.name ?? c.campaignId })}
                  >
                    {t("evals.candidates.executionDetail")}
                  </Link>
                </header>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Fact label={t("evals.facts.familyVersion")} value={`${c.familyMember ?? "—"} · ${c.modelVersion ?? "—"}`} />
                  <Fact label={t("evals.facts.campaignStatus")} value={c.campaignStatus} />
                  <Fact label={t("evals.facts.bundleDigest")} value={shortDigest(c.bundleDigest)} />
                  <Fact label={t("evals.facts.receiptDigest")} value={shortDigest(c.receiptDigest)} />
                  <Fact label={t("evals.facts.remoteVerified")} value={c.remoteVerifiedAt ? c.remoteVerifiedAt.slice(0, 16).replace("T", " ") : t("evals.facts.notVerified")} />
                  <Fact label={t("evals.facts.poolStage")} value={`${c.pool ?? "—"} · ${c.highestStage ?? t("evals.facts.none")}`} />
                </dl>
                {c.failedCategories.length ? (
                  <div
                    tabIndex={0}
                    role="region"
                    aria-label={common("tableRegion")}
                    className="mt-3 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                  >
                    <table className="w-full min-w-[420px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                          <th className="py-2 pr-3">{t("evals.cols.failedCategory")}</th>
                          <th className="py-2">{t("evals.cols.status")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {c.failedCategories.map((cat) => (
                          <tr key={cat} className="border-b border-plane-50">
                            <td className="py-2 pr-3">
                              <span className="font-bold text-ink">{cat}</span>
                              {SAFETY_CATEGORY.test(cat) ? (
                                <span className="ml-2 inline-flex rounded-full bg-red-50 px-2 py-0.5 text-xs font-extrabold text-red-700 ring-1 ring-inset ring-red-200">
                                  {t("evals.candidates.safetyNoWaiver")}
                                </span>
                              ) : null}
                            </td>
                            <td className="py-2">
                              <IntelBadge tone="danger">{t("evals.candidates.fail")}</IntelBadge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                {c.blockers.length ? (
                  <div className="mt-2 text-xs font-semibold text-slate-500">
                    {c.blockers.map((b) => (
                      <MonoCode key={b} className="mr-1.5">
                        {b}
                      </MonoCode>
                    ))}
                  </div>
                ) : null}
                <EvidenceList items={c.evidence} t={tx} />
                <NextActions blockedReason={c.blockedReason} actions={enabled ? [] : c.nextActions} t={tx} />
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="mt-8" aria-labelledby="base-models-heading">
        <h2 id="base-models-heading" className="text-base font-extrabold text-ink">
          {t("evals.base.heading")}
        </h2>
        <p className="mt-1 text-xs font-semibold text-slate-500">
          {t.rich("evals.base.intro", { code: (chunks) => <MonoCode>{chunks}</MonoCode> })}
        </p>
        {models.data == null ? (
          <div className="mt-3 rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-freshness-unavailable ">
            {t("evals.base.unreadable")}
            {models.reasonCode ? <MonoCode className="ml-1.5 text-red-700">{models.reasonCode.toUpperCase()}</MonoCode> : null}
            {t("evals.notRealData")}
          </div>
        ) : rows.length === 0 ? (
          <div className="mt-3 rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-slate-500 ">
            {t("evals.base.empty")}
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            {rows.map((m) => (
              <article key={m.id} className="rounded-lg border border-plane-200 bg-white p-5 ">
                <header className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink">{m.displayName ?? m.modelRef ?? m.id}</span>
                  <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-xs">{m.modelRef ?? m.id}</MonoCode>
                  {m.provider ? <span className="text-xs font-semibold text-slate-500">{m.provider}</span> : null}
                  <IntelBadge tone={m.evaluationState ? BASE_TONE[m.evaluationState] : "neutral"}>{m.evaluationState ?? t("evals.base.unknownState")}</IntelBadge>
                </header>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Fact label={t("evals.facts.approvedBy")} value={m.approvedBy ?? "—"} />
                  <Fact label={t("evals.facts.approvedAt")} value={m.approvedAt ? m.approvedAt.slice(0, 16).replace("T", " ") : "—"} />
                  <Fact label={t("evals.facts.weightsDigest")} value={shortDigest(m.weightsDigest)} />
                  <Fact label={t("evals.facts.evaluationReport")} value={shortDigest(m.evaluationReportDigest)} />
                </dl>
                {m.evidence.length === 0 ? (
                  <p className="mt-2 text-xs font-semibold text-slate-500">
                    {t("evals.base.noEvidence")}
                  </p>
                ) : (
                  <EvidenceList items={m.evidence} t={tx} />
                )}
                <NextActions blockedReason={m.blockedReason} actions={enabled ? [] : m.nextActions} t={tx} />
              </article>
            ))}
          </div>
        )}
      </section>

      {enabled ? <EvaluationEvidence search={await searchParams ?? {}} /> :
      <section className="mt-8" aria-labelledby="evaluation-registry-heading">
        <h2 id="evaluation-registry-heading" className="text-base font-extrabold text-ink">
          {t("evals.registry.heading")}
        </h2>
        <p className="mt-1 text-xs font-semibold text-slate-500">
          {t("evals.registry.intro")}
        </p>
        <div className="mt-3">
          <StatStrip
            items={[
              { label: t("evals.registry.suiteVersions"), value: reg == null ? null : String(reg.suites.length) },
              {
                label: t("evals.registry.signedSuites"),
                value: reg == null ? null : String(reg.suites.filter((s) => s.signed).length),
                tone: "ok",
              },
              {
                label: t("evals.registry.holdoutPass"),
                value: reg == null ? null : String(reg.holdoutSets.filter((h) => h.coverageStatus === "PASS").length),
              },
              {
                label: t("evals.registry.benchmarksAdmitted"),
                value: reg == null ? null : String(reg.benchmarks.filter((b) => b.admissionState === "admitted").length),
              },
              {
                label: t("evals.registry.checksBlocked"),
                value: reg == null ? null : String(reg.contaminationChecks.filter((c) => c.outcome === "blocked").length),
                tone: "neutral",
              },
            ]}
            provenance={{ state: registry.state, source: registry.source, readAt: registry.readAt }}
          />
        </div>

        {reg == null ? (
          <div className="mt-3 rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-freshness-unavailable ">
            {t("evals.registry.unreadable")}
            {registry.reasonCode ? <MonoCode className="ml-1.5 text-red-700">{registry.reasonCode.toUpperCase()}</MonoCode> : null}
            .{" "}
            {registry.reasonCode === EVALUATION_REGISTRY_NOT_SERVED
              ? t("evals.registry.notServed")
              : t("evals.registry.notRealData")}
          </div>
        ) : registry.state === "empty" ? (
          <div className="mt-3 rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-slate-500 ">
            {t("evals.registry.empty")}
          </div>
        ) : (
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            <article className="rounded-lg border border-plane-200 bg-white p-5 ">
              <h3 className="text-sm font-extrabold text-ink">{t("evals.registry.suiteVersions")}</h3>
              {reg.suites.length === 0 ? (
                <p className="mt-2 text-xs font-semibold text-slate-500">{t("evals.registry.noSuite")}</p>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={common("tableRegion")}
                  className="mt-3 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                >
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                        <th className="py-2 pr-3">{t("evals.cols.version")}</th>
                        <th className="py-2 pr-3">{t("evals.cols.itemBank")}</th>
                        <th className="py-2 pr-3">{t("evals.cols.status")}</th>
                        <th className="py-2 pr-3">{t("evals.cols.signed")}</th>
                        <th className="py-2">{t("evals.cols.suiteDigest")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reg.suites.map((s) => (
                        <tr key={`${s.suiteId}:${s.version}`} className="border-b border-plane-50">
                          <td className="py-2 pr-3 font-bold text-ink">{s.version}</td>
                          <td className="py-2 pr-3 text-slate-600">{s.itemBankKind}</td>
                          <td className="py-2 pr-3">
                            <IntelBadge tone={s.status === "registered" ? "ok" : s.status === "revoked" ? "danger" : "neutral"}>
                              {s.status}
                            </IntelBadge>
                          </td>
                          <td className="py-2 pr-3">
                            <IntelBadge tone={s.signed ? "ok" : "warn"}>{s.signed ? t("evals.registry.signed") : t("evals.registry.unsigned")}</IntelBadge>
                          </td>
                          <td className="py-2">
                            <MonoCode className="text-xs">{shortDigest(s.suiteDigest)}</MonoCode>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>

            <article className="rounded-lg border border-plane-200 bg-white p-5 ">
              <h3 className="text-sm font-extrabold text-ink">{t("evals.registry.holdoutSets")}</h3>
              {reg.holdoutSets.length === 0 ? (
                <p className="mt-2 text-xs font-semibold text-slate-500">{t("evals.registry.noHoldout")}</p>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={common("tableRegion")}
                  className="mt-3 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                >
                  <table className="w-full min-w-[480px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                        <th className="py-2 pr-3">{t("evals.cols.set")}</th>
                        <th className="py-2 pr-3">{t("evals.cols.coverage")}</th>
                        <th className="py-2 pr-3">{t("evals.cols.releasedItems")}</th>
                        <th className="py-2">{t("evals.cols.indexDigest")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reg.holdoutSets.map((h) => (
                        <tr key={`${h.holdoutSetId}:${h.version}`} className="border-b border-plane-50">
                          <td className="py-2 pr-3 font-bold text-ink">{h.version}</td>
                          <td className="py-2 pr-3">
                            <IntelBadge tone={h.coverageStatus === "PASS" ? "ok" : h.coverageStatus === "HOLD" ? "warn" : "neutral"}>
                              {h.coverageStatus}
                            </IntelBadge>
                          </td>
                          <td className="py-2 pr-3 tabular-nums text-slate-600">{h.releasedItems ?? "—"}</td>
                          <td className="py-2">
                            <MonoCode className="text-xs">{shortDigest(h.fingerprintIndexDigest)}</MonoCode>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>

            <article className="rounded-lg border border-plane-200 bg-white p-5 ">
              <h3 className="text-sm font-extrabold text-ink">{t("evals.registry.benchmarks")}</h3>
              {reg.benchmarks.length === 0 ? (
                <p className="mt-2 text-xs font-semibold text-slate-500">{t("evals.registry.noBenchmark")}</p>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={common("tableRegion")}
                  className="mt-3 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                >
                  <table className="w-full min-w-[480px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                        <th className="py-2 pr-3">{t("evals.cols.benchmark")}</th>
                        <th className="py-2 pr-3">{t("evals.cols.admission")}</th>
                        <th className="py-2 pr-3">{t("evals.cols.licence")}</th>
                        <th className="py-2">{t("evals.cols.recommendation")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reg.benchmarks.map((b) => (
                        <tr key={b.benchmarkId} className="border-b border-plane-50">
                          <td className="py-2 pr-3 font-bold text-ink">{b.benchmarkId}</td>
                          <td className="py-2 pr-3">
                            <IntelBadge tone={b.admissionState === "admitted" ? "ok" : b.admissionState === "rejected" ? "danger" : "info"}>
                              {b.admissionState}
                            </IntelBadge>
                          </td>
                          <td className="py-2 pr-3 text-slate-600">{b.licenceIdentifier ?? "—"}</td>
                          <td className="py-2 text-slate-600">{b.recommendedDecision ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>

            <article className="rounded-lg border border-plane-200 bg-white p-5 ">
              <h3 className="text-sm font-extrabold text-ink">{t("evals.registry.contamination")}</h3>
              {reg.contaminationChecks.length === 0 ? (
                <p className="mt-2 text-xs font-semibold text-slate-500">{t("evals.registry.noContamination")}</p>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={common("tableRegion")}
                  className="mt-3 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                >
                  <table className="w-full min-w-[480px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                        <th className="py-2 pr-3">{t("evals.cols.subject")}</th>
                        <th className="py-2 pr-3">{t("evals.cols.outcome")}</th>
                        <th className="py-2 pr-3">{t("evals.cols.hits")}</th>
                        <th className="py-2">{t("evals.cols.checked")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reg.contaminationChecks.map((c, i) => (
                        <tr key={`${c.subjectKind}:${c.checkedAt ?? i}`} className="border-b border-plane-50">
                          <td className="py-2 pr-3 font-bold text-ink">{c.subjectKind}</td>
                          <td className="py-2 pr-3">
                            <IntelBadge tone={c.outcome === "clean" ? "ok" : "danger"}>{c.outcome}</IntelBadge>
                          </td>
                          <td className="py-2 pr-3 text-slate-600">
                            {Object.keys(c.hitCounts).length === 0
                              ? "—"
                              : Object.entries(c.hitCounts)
                                  .map(([k, n]) => `${k}:${n}`)
                                  .join(" · ")}
                          </td>
                          <td className="py-2 text-slate-600">{c.checkedAt ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          </div>
        )}
      </section>}

      <div className="mt-4 rounded-lg border border-plane-200 bg-white ">
        <ConsoleFooter>
          <span>{t("evals.footer.fairness")}</span>
          <span>{t("evals.footer.decisions")}</span>
        </ConsoleFooter>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-extrabold text-slate-500">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-bold text-ink" title={value}>{value}</dd>
    </div>
  );
}

/** Evidence chips — the producer's typed `state` (measured / synthetic /
 *  missing / stale) with the provenance and instant VISIBLE, not only in a
 *  tooltip: synthetic and stale read amber, missing grey, never green. */
type EvalsTranslator = (key: string, values?: Record<string, string | number>) => string;

function EvidenceList({ items, t }: { items: OperatorEvidenceItem[]; t: EvalsTranslator }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={t("evals.evidence.label")}>
      {items.map((e, i) => (
        <li key={`${e.name}-${i}`} className="inline-flex flex-col gap-0.5" data-evidence-state={e.state}>
          <IntelBadge tone={EVIDENCE_TONE[e.state]} title={e.provenance ?? t("evals.evidence.noProvenanceRecorded")}>
            {e.name} · {e.state}
          </IntelBadge>
          <span className="pl-1 text-xs font-semibold text-slate-500">
            {e.provenance ? <MonoCode title={e.provenance}>{e.provenance.length > 24 ? `${e.provenance.slice(0, 24)}…` : e.provenance}</MonoCode> : t("evals.evidence.noProvenance")}
            {" · "}
            {e.asOf ? t("evals.evidence.utc", { at: e.asOf.slice(0, 16).replace("T", " ") }) : t("evals.evidence.undated")}
            {e.note ? ` · ${e.note}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

function NextActions({ blockedReason, actions, t }: { blockedReason: string | null; actions: OperatorNextAction[]; t: EvalsTranslator }) {
  if (!blockedReason && actions.length === 0) return null;
  return (
    <div className="mt-3 rounded-xl border border-plane-200 bg-plane-100/60 p-3">
      {blockedReason ? (
        <div className="text-xs font-extrabold text-slate-500">
          {t("evals.next.blockedReason")} <MonoCode className="ml-1 normal-case tracking-normal text-amber-700">{blockedReason}</MonoCode>
        </div>
      ) : null}
      <ul className={`${blockedReason ? "mt-2" : ""} space-y-2`}>
        {actions.map((a, i) => (
          <li key={`${a.action}-${i}`} className="text-xs font-semibold text-slate-600">
            <span className="font-bold text-ink">{nextActionLabel(a)}</span>
            {a.reason ? <span className="ml-1 text-slate-500">— {a.reason}</span> : null}
            {a.kind === "cli" && a.command ? (
              <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 font-mono text-xs leading-snug text-slate-100">
                <code>{a.command}</code>
              </pre>
            ) : a.command ? (
              <div className="mt-0.5">
                <MonoCode>{a.command}</MonoCode>
              </div>
            ) : null}
            {a.runbook ? (
              <div className="mt-0.5 text-xs font-semibold text-slate-500">
                {t("evals.next.runbook")} <MonoCode>{a.runbook}</MonoCode>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

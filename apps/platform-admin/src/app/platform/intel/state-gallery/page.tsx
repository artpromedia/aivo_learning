import { notFound } from "next/navigation";
import { controlPlaneEnabled } from "@/lib/control-plane";
import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { StateGallery } from "@/components/adaptive-intel/StateGallery";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { ReadinessLadder } from "@/components/intel/execution/ReadinessLadder";
import { LiveStatePanel } from "@/components/intel/execution/LiveStatePanel";
import { IdentityPanel } from "@/components/intel/execution/IdentityPanel";
import { EnvironmentBudgetPanel } from "@/components/intel/execution/EnvironmentBudgetPanel";
import { CheckpointPanel } from "@/components/intel/execution/CheckpointPanel";
import { CandidatePanel } from "@/components/intel/execution/CandidatePanel";
import { BindingPanel } from "@/components/intel/execution/BindingPanel";
import { PrerequisitesPanel } from "@/components/intel/execution/PrerequisitesPanel";
import { ExecutionActions, IDLE_OUTCOME, OUTCOME_COPY, deriveExecutionActions, outcomeTitleKey } from "@/components/intel/execution/ExecutionActions";
import { EXECUTION_FIXTURES, EXECUTION_OUTCOME_FIXTURES, fixtureById } from "@/components/intel/execution/fixtures";
import { getTranslations } from "next-intl/server";
import type { IntelRoleTranslator } from "@/lib/rbac/intel";
import { wireValueLabel } from "@/i18n/wire-value-label";

/**
 * Adaptive Intelligence Operations — State Gallery (ADMIN-GALLERY-11;
 * doc 03: "Rendered live in the prototype: Platform Admin → State Gallery").
 *
 * The COMPLETE Day-One state vocabulary — data states, workflow states,
 * learner-state language, token mapping — as a living reference. Static
 * vocabulary rendering is legitimate here BY DESIGN: this page documents the
 * design system's closed vocabularies; it makes no claim about any runtime.
 * The one deliberately jarring tile is `mock` — red, internal-only,
 * impossible in production builds, exactly per doc 03.
 */
export default async function StateGalleryPage() {
  await requireConsole("intel-overview");
  if (controlPlaneEnabled()) notFound();
  const t = await getTranslations("platformB.intelPages.stateGallery");
  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={<ReadOnlyPill />}
      />
      <StateGallery />
      <ExecutionStateGallery />
    </>
  );
}

/**
 * Execution detail states (D01) — every campaign state the pack names,
 * rendered from the SYNTHETIC `campaign-detail/1` fixtures
 * (components/intel/execution/fixtures.ts) in preview mode: nothing is
 * wired, no read hits a service, ids and digests are visibly synthetic.
 * The first article is the full eight-panel composition; the rest show the
 * ladder, the live state, the prerequisites and the actions the fixture's
 * seat would see; the last table is the closed response-outcome vocabulary.
 */
async function ExecutionStateGallery() {
  const common = await getTranslations("platformB.common");
  const roles = await getTranslations("platformB.intelRoles");
  const roleTranslator = roles as unknown as IntelRoleTranslator;
  const t = await getTranslations("platformB.intelPages.stateGallery");
  const exec = await getTranslations("platformB.intelExecution");
  const full = fixtureById("canary-traffic-authorized");
  return (
    <section aria-labelledby="execution-gallery-heading" className="mt-6 space-y-4">
      <div className="rounded-lg border border-plane-200 bg-white p-5 ">
        <h2 id="execution-gallery-heading" className="font-heading text-sm font-semibold text-ink">
          {t("executionHeading")}
        </h2>
        <p className="mt-0.5 text-xs font-semibold text-slate-500">
          {t.rich("executionIntro", { count: EXECUTION_FIXTURES.length, code: (chunks) => <MonoCode>{chunks}</MonoCode> })}
        </p>
      </div>

      <article data-execution-fixture={`${full.id}:full`} className="rounded-lg border border-plane-200 bg-white p-5 ">
        <header className="flex flex-wrap items-center gap-2">
          <h3 className="font-heading text-sm font-semibold text-ink">{t("fullComposition", { title: full.title })}</h3>
          <IntelBadge tone="warn">{t("preview")}</IntelBadge>
        </header>
        <p className="mt-0.5 text-xs font-semibold text-slate-500">{full.note}</p>
        <div className="mt-3 space-y-4">
          <ReadinessLadder detail={full.detail} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <IdentityPanel detail={full.detail} />
            <EnvironmentBudgetPanel detail={full.detail} />
            <LiveStatePanel detail={full.detail} />
            <CheckpointPanel detail={full.detail} />
            <CandidatePanel detail={full.detail} tableRegionLabel={common("tableRegion")} />
            <BindingPanel detail={full.detail} tableRegionLabel={common("tableRegion")} />
          </div>
          <PrerequisitesPanel detail={full.detail} />
          <ExecutionActions detail={full.detail} actions={deriveExecutionActions(full.detail, { role: full.role, canManage: full.role !== "auditor" }, roleTranslator, (status) => wireValueLabel(status, (key) => common(key as never), "unknown"))} outcome={IDLE_OUTCOME} preview />
        </div>
      </article>

      {EXECUTION_FIXTURES.filter((f) => f.id !== full.id).map((f) => (
        <article key={f.id} data-execution-fixture={f.id} className="rounded-lg border border-plane-200 bg-white p-5 ">
          <header className="flex flex-wrap items-center gap-2">
            <h3 className="font-heading text-sm font-semibold text-ink">{f.title}</h3>
            <IntelBadge tone="neutral">{t("seat", { role: roles(`roles.${f.role}`) })}</IntelBadge>
            <IntelBadge tone="warn">{t("preview")}</IntelBadge>
          </header>
          <p className="mt-0.5 text-xs font-semibold text-slate-500">{f.note}</p>
          <div className="mt-3 space-y-4">
            <ReadinessLadder detail={f.detail} />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <LiveStatePanel detail={f.detail} />
              <PrerequisitesPanel detail={f.detail} />
            </div>
            <ExecutionActions detail={f.detail} actions={deriveExecutionActions(f.detail, { role: f.role, canManage: f.role !== "auditor" }, roleTranslator, (status) => wireValueLabel(status, (key) => common(key as never), "unknown"))} outcome={IDLE_OUTCOME} preview />
          </div>
        </article>
      ))}

      <article className="rounded-lg border border-plane-200 bg-white p-5 " aria-labelledby="execution-outcomes-heading">
        <h3 id="execution-outcomes-heading" className="font-heading text-sm font-semibold text-ink">
          {t("outcomesHeading")}
        </h3>
        <p className="mt-0.5 text-xs font-semibold text-slate-500">
          {t("outcomesIntro")}
        </p>
        <div
          tabIndex={0}
          role="region"
          aria-label={common("tableRegion")}
          className="mt-3 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                <th className="py-2 pr-3">{t("colOutcome")}</th>
                <th className="py-2 pr-3">{t("colWire")}</th>
                <th className="py-2 pr-3">{t("colHttp")}</th>
                <th className="py-2 pr-3">{t("colNext")}</th>
                <th className="py-2">{t("colRetryable")}</th>
              </tr>
            </thead>
            <tbody>
              {EXECUTION_OUTCOME_FIXTURES.map((f) => (
                <tr key={f.id} className="border-b border-plane-50" data-execution-outcome-fixture={f.id}>
                  <td className="py-2 pr-3">
                    <IntelBadge tone={OUTCOME_COPY[f.outcome.kind].tone}>{exec(outcomeTitleKey(f.outcome.kind))}</IntelBadge>
                  </td>
                  <td className="py-2 pr-3 text-slate-600">{f.note}</td>
                  <td className="py-2 pr-3">
                    <MonoCode>
                      {f.outcome.httpStatus ?? "—"}
                      {f.outcome.code ? ` · ${f.outcome.code}` : ""}
                    </MonoCode>
                  </td>
                  <td className="py-2 pr-3 text-slate-600">{exec(`actions.next.${f.outcome.next}`)}</td>
                  <td className="py-2 text-slate-600">{f.outcome.retryable ? t("yes") : t("no")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}

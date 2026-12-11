import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { readPolicy } from "@/lib/platform-api/intel-policy";
import { IntelOrigin } from "@/components/intel/IntelOrigin";
import css from "@/components/intel/Pipeline.module.css";
import { PipelineHeader, RestrictedStage } from "@/components/intel/Pipeline";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { FreshnessBadge, SourceLine, UnavailableValue } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { notServed } from "@/lib/platform-api/intel";
import { getTranslations } from "next-intl/server";

/**
 * Adaptive Policy — the two policy surfaces (lesson planner, difficulty
 * ranker) and the guardrail clamps that bound ANY policy version. No service
 * exposes a policy read model yet, so every live metric slot renders
 * Unavailable with the reason code — never invented serving/shadow numbers.
 * The GUARDRAIL table is different in kind: those rows are the platform's
 * contract statements (each enforced in the runtime and tested there), not
 * live measurements, and the table says so.
 */
export default async function IntelPolicyPage() {
  const common = await getTranslations("platformB.common");
  const t = await getTranslations("platformB.intelPages.policy");
  const view = await requireConsole("intel-policy");
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).canSummarize("policy")) {
    return <RestrictedStage view={view} stage="policy" />;
  }
  const verified = enabled ? await readPolicy() : null;
  const copy = await getTranslations("platformB.policyProof");
  const canManage = mayManage(view, "intel-policy");
  const read = notServed<never>("adaptive policy read model", "ADAPTIVE_POLICY_ENDPOINT_NOT_SERVED");

  const guardrails = (
    ["difficultyStep", "frustrationBreaker", "sessionLength", "accommodationFloor", "novelContent"] as const
  ).map((id) => ({
    id,
    name: t(`guardrails.${id}.name`),
    rule: t(`guardrails.${id}.rule`),
    why: t(`guardrails.${id}.why`),
  }));

  return (
    <>
      {enabled && <PipelineHeader view={view} selected="policy" />}
      <PageHeader
        title={t("title")}
        subtitle={enabled ? copy("purpose") : t("subtitle")}
        actions={!enabled && canManage ? undefined : <ReadOnlyPill />}
      />

      {verified ? <div className="grid gap-4 lg:grid-cols-2">
        {(["planner","ranker"] as const).map(surface => {
          const result = verified[surface];
          return <section key={surface} className={css.evidence}>
            <h2>{t(`${surface}.heading`)}</h2>
            {result.data && <dl>
              {(["revision","mode","decision","verifiedAt"] as const).map(field => <div key={field}>
                <dt>{copy(field)}</dt><dd><bdi>{result.data?.[field]}</bdi></dd>
              </div>)}
            </dl>}
            <IntelOrigin result={result}/>
          </section>;
        })}
      </div> : <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-plane-200 bg-white p-5 ">
          <header className="flex items-center gap-2">
            <h2 className="font-heading text-sm font-semibold text-ink">{t("planner.heading")}</h2>
            <IntelBadge tone="ok">{t("planner.badge")}</IntelBadge>
          </header>
          <p className="mt-1.5 text-xs font-semibold leading-relaxed text-slate-500">
            {t("planner.body")}
          </p>
          <div className="mt-3 rounded-xl border border-plane-100 bg-plane-50/60 p-3">
            <div className="text-xs font-extrabold text-slate-500">
              {t("planner.metrics")}
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <UnavailableValue />
              <MonoCode className="text-red-700">{read.reasonCode?.toUpperCase()}</MonoCode>
            </div>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              {t("planner.unavailable")}
            </p>
          </div>
        </section>

        <section className="rounded-lg border-2 border-aivo-primary/25 bg-white p-5 ">
          <header className="flex items-center gap-2">
            <h2 className="font-heading text-sm font-semibold text-ink">{t("ranker.heading")}</h2>
            <IntelBadge tone="violet">{t("ranker.badge")}</IntelBadge>
          </header>
          <p className="mt-1.5 text-xs font-semibold leading-relaxed text-slate-500">
            {t("ranker.body")}
          </p>
          <div className="mt-3 rounded-xl border border-plane-100 bg-plane-50/60 p-3">
            <div className="text-xs font-extrabold text-slate-500">
              {t("ranker.metrics")}
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <UnavailableValue />
              <MonoCode className="text-red-700">{read.reasonCode?.toUpperCase()}</MonoCode>
            </div>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              {t("ranker.unavailable")}
            </p>
          </div>
        </section>
      </div>}

      <section className="mt-4 rounded-lg border border-plane-200 bg-white ">
        <div className="px-5 pt-4">
          <h2 className="font-heading text-sm font-semibold text-ink">{t("guardrailsHeading")}</h2>
          <p className="mt-0.5 text-xs font-semibold text-slate-500">
            {enabled ? copy("specification") : t("guardrailsIntro")}
          </p>
        </div>
        <div
          tabIndex={0}
          role="region"
          aria-label={common("tableRegion")}
          className="mt-3 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                <th className="py-2.5 pl-5 pr-3">{t("cols.guardrail")}</th>
                <th className="py-2.5 pr-3">{t("cols.clamp")}</th>
                <th className="py-2.5 pr-5">{t("cols.why")}</th>
              </tr>
            </thead>
            <tbody>
              {guardrails.map((g) => (
                <tr key={g.id} className="border-b border-plane-50 align-top">
                  <td className="py-3 pl-5 pr-3 font-bold text-ink">{g.name}</td>
                  <td className="py-3 pr-3">
                    <MonoCode>{g.rule}</MonoCode>
                  </td>
                  <td className="max-w-[420px] py-3 pr-5 text-xs font-semibold leading-relaxed text-slate-500">
                    {g.why}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!enabled && <ConsoleFooter>
          <span className="flex items-center gap-2">
            <FreshnessBadge freshness={freshnessOf(read.state)} />
            <SourceLine source={read.source} updated={t("readAt", { at: utcTime(read.readAt) })} />
          </span>
          <span>{t("footerRoles")}</span>
        </ConsoleFooter>}
      </section>
    </>
  );
}

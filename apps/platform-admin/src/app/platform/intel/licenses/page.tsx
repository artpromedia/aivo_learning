import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { hasPlatformCapability } from "@aivo/security/platform";
import { PipelineHeader, RestrictedStage } from "@/components/intel/Pipeline";
import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode, RightsPills, type IntelTone } from "@/components/intel/IntelChrome";
import { intelRoleFor } from "@/lib/rbac/intel";
import { getIntelLicenses, getIntelSourceCards, type IntelLicenseRow } from "@/lib/platform-api/intel";
import { LicensesCardsClient } from "./LicensesCardsClient";
import { getTranslations } from "next-intl/server";

const TERM_TONE: Record<IntelLicenseRow["state"], IntelTone> = {
  current: "ok",
  expiring: "warn",
  expired: "danger",
  not_yet_effective: "info",
  rights_not_established: "neutral",
};

/**
 * Licenses — the rights inventory. Instructional vs model-training rights are
 * separate claims on every row (design principle 4; training defaults to
 * prohibited). Licence DECISIONS (verification, licensing metadata, dispute
 * resolution) are recorded through the audited source-registry write surface;
 * this console is the inventory + risk view that names each grant's state and
 * exposure honestly.
 */
export default async function IntelLicensesPage() {
  const t = await getTranslations("platformB.intelPages");
  const common = await getTranslations("platformB.common");
  const view = await requireConsole("intel-licenses");
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).canSummarize("licenses")) {
    return <RestrictedStage view={view} stage="licenses" />;
  }
  const canManage = mayManage(view, "intel-licenses");
  const [licenses, cards] = await Promise.all([getIntelLicenses(), getIntelSourceCards()]);
  const needs = licenses.data?.needsAttention ?? [];
  const current = licenses.data?.current ?? [];
  const all = [...needs, ...current];
  const nowIso = new Date().toISOString();

  return (
    <>
      {enabled && <PipelineHeader view={view} selected="licenses" />}
      <PageHeader
        title={t("licenses.title")}
        subtitle={t("licenses.subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: t("licenses.stats.grants"), value: licenses.data == null ? null : String(all.length) },
          {
            label: t("licenses.stats.needAttention"),
            value: licenses.data == null ? null : String(needs.length),
            tone: needs.some((l) => l.state === "expired") ? "danger" : needs.length > 0 ? "warn" : "ok",
          },
          {
            label: t("licenses.stats.trainingEligible"),
            value: licenses.data == null ? null : String(all.filter((l) => l.trainingAllowed).length),
            tone: "info",
          },
          {
            label: t("licenses.stats.rightsNotEstablished"),
            value: licenses.data == null ? null : String(all.filter((l) => l.state === "rights_not_established").length),
            tone: all.some((l) => l.state === "rights_not_established") ? "warn" : "ok",
          },
        ]}
        provenance={{ state: licenses.state, source: licenses.source, readAt: licenses.readAt }}
      />

      <section className="rounded-lg border border-plane-200 bg-white ">
        {licenses.data == null ? (
          <div className="px-5 py-10 text-center text-sm font-semibold text-freshness-unavailable">
            {t("licenses.unavailable")}
            {licenses.reasonCode ? (
              <MonoCode className="ml-1.5 text-red-700">{licenses.reasonCode.toUpperCase()}</MonoCode>
            ) : null}
            {t("licenses.unavailableDetail")}
          </div>
        ) : all.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm font-semibold text-slate-500">
            {t("licenses.empty")}
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label={common("tableRegion")}
            className="overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead>
                <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">{t("licenses.cols.source")}</th>
                  <th className="py-2.5 pr-3">{t("licenses.cols.grant")}</th>
                  <th className="py-2.5 pr-3">{t("licenses.cols.rights")}</th>
                  <th className="py-2.5 pr-3">{t("licenses.cols.term")}</th>
                  <th className="py-2.5 pr-3">{t("licenses.cols.evidence")}</th>
                  <th className="py-2.5 pr-5">{t("licenses.cols.state")}</th>
                </tr>
              </thead>
              <tbody>
                {[...needs, ...current].map((l) => (
                  <tr key={l.connectorId} className="border-b border-plane-50 hover:bg-aivo-primary/[0.03]">
                    <td className="py-3 pl-5 pr-3">
                      <div className="font-bold text-ink">{l.code}</div>
                      <div className="text-xs font-semibold text-slate-500">
                        {l.rightsHolder} · {l.jurisdiction}
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <MonoCode>{l.licenseIdentifier}</MonoCode>
                    </td>
                    <td className="py-3 pr-3">
                      <RightsPills instructional={l.instructionalAllowed} training={l.trainingAllowed} />
                    </td>
                    <td className="py-3 pr-3 text-xs font-semibold tabular-nums">
                      <span
                        className={
                          l.state === "expired"
                            ? "text-red-700"
                            : l.state === "expiring"
                              ? "text-amber-700"
                              : "text-slate-500"
                        }
                      >
                        {l.effectiveFrom ?? "—"} → {l.effectiveUntil ?? t("licenses.perpetual")}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      {l.agreementReference ? (
                        <MonoCode title={l.agreementReference}>
                          {l.agreementReference.length > 24 ? `${l.agreementReference.slice(0, 24)}…` : l.agreementReference}
                        </MonoCode>
                      ) : (
                        <IntelBadge tone="warn" title={t("licenses.noEvidenceTitle")}>
                          {t("licenses.noEvidence")}
                        </IntelBadge>
                      )}
                    </td>
                    <td className="py-3 pr-5">
                      <IntelBadge tone={TERM_TONE[l.state]}>{l.state.replace(/_/g, " ")}</IntelBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ConsoleFooter>
          <span>
            {t.rich("licenses.footerDecisions", {
              link: (chunks) => (
                <Link href="/platform/curriculum-ops" className="font-bold text-aivo-primary hover:underline">
                  {chunks}
                </Link>
              ),
            })}
          </span>
          <span>{t("licenses.footerRoles")}</span>
        </ConsoleFooter>
      </section>

      {/* Training-source cards — the per-source/asset/item rights record (CC-11).
          Every column is a real registry field from model-serving-svc; decide /
          revoke are the governed actions this console owns (BFF-proxied,
          attributed to the session identity, signed server-side). */}
      <LicensesCardsClient
        cards={cards.data}
        cardsState={cards.state}
        cardsSource={cards.source}
        cardsReadAt={cards.readAt}
        cardsReasonCode={cards.reasonCode ?? null}
        intelRole={intelRoleFor(view.role)}
        allowDecision={!enabled || (canManage && hasPlatformCapability(intelAccess(view).claims, "model_program.approve"))}
        allowRevocation={!enabled || (canManage && hasPlatformCapability(intelAccess(view).claims, "model_program.revoke"))}
        operatorId={view.operatorId}
        operatorName={view.name}
        operatorEmail={view.email}
        nowIso={nowIso}
      />
    </>
  );
}

/**
 * Compliance methodology drawer (SPEC §12). Zero-JS <details> disclosure:
 * the tenant-scoped control model, what is included/excluded with weights,
 * missing evidence, calculation version, and the remediation destination.
 * Until the tenant evidence model ships, this truthfully explains WHY no
 * score renders — never the platform SOC-2 register.
 */
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { DistrictOverview } from "@/lib/api";

export async function AdminMethodologyDrawer({
  compliance,
}: {
  compliance: DistrictOverview["compliance"];
}) {
  const t = await getTranslations();
  return (
    <details className="rounded-card border border-default bg-card">
      <summary className="cursor-pointer px-5 py-4 font-heading text-base font-bold text-ink">
        {t("admin.dashboard.compliance.drawerTitle")}
      </summary>
      <div className="space-y-3 border-t border-default px-5 py-4 text-sm">
        <p className="text-muted">{t("admin.dashboard.compliance.notConfiguredExplainer")}</p>
        <p className="text-xs text-muted">
          {t("admin.dashboard.compliance.calculationVersion", { version: compliance.calculationVersion })}
        </p>
        <div>
          <h4 className="mb-1 font-semibold text-ink">{t("admin.dashboard.compliance.controlModelHeading")}</h4>
          <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            {compliance.controlModel.map((controlId) => (
              <li key={controlId} className="flex items-baseline justify-between gap-2 py-1">
                <span className="text-muted">{t(`admin.dashboard.compliance.control.${controlId}`)}</span>
                <span className="text-xs text-amber-700">
                  {compliance.missingEvidence.includes(controlId)
                    ? t("admin.dashboard.compliance.missingEvidence")
                    : t("admin.dashboard.compliance.evidencePresent")}
                </span>
              </li>
            ))}
          </ul>
        </div>
        {compliance.excludedControls.length > 0 ? (
          <div>
            <h4 className="mb-1 font-semibold text-ink">{t("admin.dashboard.compliance.excludedHeading")}</h4>
            <ul>
              {compliance.excludedControls.map((excluded) => (
                <li key={excluded.id} className="py-0.5 text-muted">
                  {t(`admin.dashboard.compliance.control.${excluded.id}`)} — {excluded.reason}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <Link href={compliance.remediationPath} className="inline-flex items-center gap-1 font-semibold text-ink hover:underline">
          {t("admin.dashboard.compliance.setUpEvidence")} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </details>
  );
}

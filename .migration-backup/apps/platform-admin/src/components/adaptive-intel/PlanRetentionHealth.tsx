// Server-renderable, stateless. The honest cross-plane unavailable console
// for Today-Plan / Retention health — itself the deliverable until the
// aggregate telemetry feed exists (backend dependency 9).
import { useTranslations } from "next-intl";
import { MonoCode } from "@/components/intel/IntelChrome";
import { FreshnessBadge, SourceLine } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import type { PlanRetentionHealthPlane } from "@/lib/adaptive-intel/readers";

export function PlanRetentionHealth({ planes }: { planes: PlanRetentionHealthPlane[] }) {
  const t = useTranslations("platformB.intelPages.adaptiveHealth");
  const common = useTranslations("platformB.common");
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {planes.map((plane) => (
          <section key={plane.key} className="rounded-lg border border-plane-200 bg-white p-5 ">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-sm font-semibold text-ink">{t.has(`planes.${plane.key}`) ? t(`planes.${plane.key}`) : common("unknown")}</h2>
              <FreshnessBadge freshness={freshnessOf(plane.read.state)} />
            </div>
            <p className="mt-2 font-heading text-base font-semibold text-freshness-unavailable">
              {t("notExported")}
            </p>
            <p className="mt-1.5 text-xs font-semibold leading-relaxed text-slate-500">
              {t.rich("realStore", {
                store: plane.backingStore,
                code: (chunks) => <MonoCode>{chunks}</MonoCode>,
              })}
            </p>
            <p className="mt-2 text-xs font-semibold text-slate-500">
              {t("reason")} <MonoCode className="text-red-700">{(plane.read.reasonCode ?? "").toUpperCase()}</MonoCode>
            </p>
            <div className="mt-3 border-t border-plane-100 pt-2">
              <SourceLine source={plane.read.source} updated={t("readAt", { at: utcTime(plane.read.readAt) })} />
            </div>
          </section>
        ))}
      </div>

      <section className="rounded-lg border border-plane-200 bg-plane-50/60 p-5">
        <h2 className="font-heading text-sm font-semibold text-ink">{t("runbook.title")}</h2>
        <ul className="mt-2 space-y-1 text-xs font-semibold leading-relaxed text-slate-500">
          <li>
            · {t("runbook.live")}
          </li>
          <li>
            · {t("runbook.missing")}
          </li>
          <li>
            · {t.rich("runbook.replace", { code: (chunks) => <MonoCode>{chunks}</MonoCode> })}
          </li>
          <li>· {t("runbook.noProxy")}</li>
        </ul>
      </section>
    </div>
  );
}

"use client";

import * as React from "react";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type { ResidencyEvaluation, ResidencyPolicy, ResidencyRegion } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import {
  ADMIN_FIELD_LABEL,
  ADMIN_INPUT,
  ADMIN_PANEL,
  ADMIN_PANEL_TITLE,
  ADMIN_PRIMARY_BUTTON,
} from "@/components/admin/ui/admin-console-classes";
import { useToast } from "@/components/primitives/Toast";

const REGIONS: ResidencyRegion[] = ["us", "eu", "in", "africa"];

/**
 * Data-residency console (/admin/compliance/residency). View/edit the tenant
 * policy (GET/PUT /api/residency: home region, allowed processing regions,
 * enforcement toggle — the home region always stays allowed, mirroring the
 * service) plus an evaluate-access widget (POST /api/residency/evaluate) that
 * runs the data-localization gate for an origin IP and shows the verdict.
 */
export function ResidencyConsole() {
  const t = useTranslations("admin.residency");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const th = useTranslations("admin.complianceHub");
  const ts = useTranslations("admin.schoolConsole");
  const { toast } = useToast();

  const res = useResult<ResidencyPolicy>(() => api.getResidencyPolicy(), []);

  // Editable copy of the policy, seeded whenever a fresh policy arrives.
  const [homeRegion, setHomeRegion] = React.useState<ResidencyRegion>("us");
  const [allowed, setAllowed] = React.useState<ResidencyRegion[]>(["us"]);
  const [enforce, setEnforce] = React.useState(false);
  React.useEffect(() => {
    if (res.status === "success" && res.data) {
      setHomeRegion(res.data.homeRegion);
      setAllowed(res.data.allowedRegions);
      setEnforce(res.data.enforce);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [res.status === "success" ? res.data : null]);

  const toggleRegion = (region: ResidencyRegion) =>
    setAllowed((prev) => (prev.includes(region) ? prev.filter((r) => r !== region) : [...prev, region]));

  const [saving, setSaving] = React.useState(false);
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const r = await api.setResidencyPolicy({ homeRegion, allowedRegions: allowed, enforce });
      if (r.status === "success") {
        toast(t("saved"), { tone: "success" });
        res.reload();
      } else {
        toast(errorText(r.error, t("saveFailed")), { tone: "error" });
      }
    } catch {
      toast(t("saveFailed"), { tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  // Evaluate-access widget state.
  const [ip, setIp] = React.useState("");
  const [checking, setChecking] = React.useState(false);
  const [verdict, setVerdict] = React.useState<ResidencyEvaluation | null>(null);
  const [checkError, setCheckError] = React.useState<string | null>(null);
  const check = async () => {
    if (checking || !ip.trim()) return;
    setChecking(true);
    setCheckError(null);
    setVerdict(null);
    const r = await api.evaluateResidencyAccess(ip.trim());
    setChecking(false);
    if (r.status === "success" && r.data) setVerdict(r.data);
    else setCheckError(errorText(r.error, t("checkFailed")));
  };

  return (
    <div className="flex flex-col gap-4">
      <AdminPageHeader
        crumbs={[{ label: th("title"), href: "/admin/compliance" }, { label: t("title") }]}
        crumbsLabel={ts("breadcrumb")}
        title={t("title")}
        lede={t("sub")}
        className="mb-0"
      />

      {res.status === "error" ? (
        <AdminUnavailablePanel reason={ts("residency.unavailableReason")} reference={res.error?.ref} onRetry={res.reload} />
      ) : (
        <AdminStatStrip
          sourceId="residency-policy"
          label={ts("residency.summaryLabel")}
          items={[
            {
              id: "home",
              label: t("homeRegion"),
              value: res.status === "success" && res.data ? t(`regions.${res.data.homeRegion}`) : null,
            },
            {
              id: "allowed",
              label: t("allowedRegions"),
              value: res.status === "success" && res.data ? String(new Set([res.data.homeRegion, ...res.data.allowedRegions]).size) : null,
            },
            {
              id: "enforce",
              label: t("enforce"),
              value: res.status === "success" && res.data ? (res.data.enforce ? ts("residency.enforced") : ts("residency.notEnforced")) : null,
              tone: res.status === "success" && res.data ? (res.data.enforce ? "ok" : "warn") : "neutral",
            },
          ]}
        />
      )}
      {res.status === "loading" && <p role="status" className="text-sm text-ink-2">{tc("states.loading")}</p>}
      {res.status === "success" && res.data && (
        <div className="grid gap-4 min-[1200px]:grid-cols-2">
          {/* policy editor */}
          <section aria-labelledby="residency-policy-title" className={ADMIN_PANEL}>
            <h2 id="residency-policy-title" className={ADMIN_PANEL_TITLE}>{t("policyTitle")}</h2>
            <p className="mt-1 text-sm text-ink-2">{t("policySub")}</p>

            <label className="mt-4 block">
              <span className={ADMIN_FIELD_LABEL}>{t("homeRegion")}</span>
              <select
                value={homeRegion}
                onChange={(e) => setHomeRegion(e.target.value as ResidencyRegion)}
                className={`${ADMIN_INPUT} mt-1 block w-full max-w-[280px]`}
              >
                {REGIONS.map((region) => (
                  <option key={region} value={region}>
                    {t(`regions.${region}`)}
                  </option>
                ))}
              </select>
            </label>

            <fieldset className="mt-4">
              <legend className={ADMIN_FIELD_LABEL}>{t("allowedRegions")}</legend>
              <p className="text-xs text-ink-2">{t("allowedRegionsHint")}</p>
              <div className="mt-2 flex flex-wrap gap-3">
                {REGIONS.map((region) => (
                  <label key={region} className="flex items-center gap-2 text-sm font-bold text-ink">
                    <input
                      type="checkbox"
                      checked={allowed.includes(region) || region === homeRegion}
                      disabled={region === homeRegion}
                      onChange={() => toggleRegion(region)}
                      className="size-5 accent-primary"
                    />
                    {t(`regions.${region}`)}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="mt-4 flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={enforce}
                onChange={(e) => setEnforce(e.target.checked)}
                className="mt-0.5 size-5 accent-primary"
              />
              <span>
                <span className="block text-sm font-extrabold text-ink">{t("enforce")}</span>
                <span className="block text-xs text-ink-2">{t("enforceHint")}</span>
              </span>
            </label>

            <button type="button" disabled={saving} onClick={() => void save()} className={`${ADMIN_PRIMARY_BUTTON} mt-5`}>
              {saving ? t("saving") : t("save")}
            </button>
          </section>

          {/* evaluate-access widget */}
          <section aria-labelledby="residency-evaluate-title" className={ADMIN_PANEL}>
            <h2 id="residency-evaluate-title" className={ADMIN_PANEL_TITLE}>{t("evaluateTitle")}</h2>
            <p className="mt-1 text-sm text-ink-2">{t("evaluateSub")}</p>

            <div className="mt-4 flex flex-wrap gap-2">
              <label htmlFor="residency-ip" className="sr-only">
                {t("ipLabel")}
              </label>
              <input
                id="residency-ip"
                value={ip}
                onChange={(e) => setIp(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && ip.trim()) {
                    e.preventDefault();
                    void check();
                  }
                }}
                placeholder={t("ipPlaceholder")}
                className={`${ADMIN_INPUT} w-full max-w-[260px]`}
              />
              <button type="button" disabled={checking || !ip.trim()} onClick={() => void check()} className={ADMIN_PRIMARY_BUTTON}>
                {checking ? t("checking") : t("check")}
              </button>
            </div>

            {checkError && (
              <p role="status" className="mt-4 rounded-md bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-800">
                {checkError}
              </p>
            )}
            {verdict && (
              <div
                role="status"
                className={
                  verdict.allowed
                    ? "mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4"
                    : "mt-4 rounded-lg border border-red-200 bg-red-50 p-4"
                }
              >
                <div className="flex items-center gap-2 text-sm font-extrabold">
                  {verdict.allowed ? (
                    <>
                      <ShieldCheck className="size-4 text-emerald-700" aria-hidden />
                      <span className="text-emerald-800">{t("allowed")}</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="size-4 text-red-700" aria-hidden />
                      <span className="text-red-800">{t("blocked")}</span>
                    </>
                  )}
                </div>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-ink">
                  <dt className="font-extrabold">{t("resultCountry")}</dt>
                  <dd>{verdict.country}</dd>
                  <dt className="font-extrabold">{t("resultRegion")}</dt>
                  <dd>{t(`regions.${verdict.region}`)}</dd>
                  <dt className="font-extrabold">{t("resultReason")}</dt>
                  <dd>{verdict.reason}</dd>
                </dl>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

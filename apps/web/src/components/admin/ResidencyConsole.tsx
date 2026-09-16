"use client";

import * as React from "react";
import { Globe2, ShieldCheck, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type { ResidencyEvaluation, ResidencyPolicy, ResidencyRegion } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { Button } from "@/components/primitives/Button";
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
    <div>
      <div className="mb-5">
        <h1 className="flex items-center gap-3 font-heading text-[28px] font-bold text-ink">
          <Globe2 className="size-7 text-primary" aria-hidden />
          {t("title")}
        </h1>
        <p className="max-w-3xl text-sm text-muted-faint">{t("sub")}</p>
      </div>

      {res.status === "loading" && <Loading label={tc("states.loading")} />}
      {res.status === "error" && (
        <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      )}
      {res.status === "success" && res.data && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* policy editor */}
          <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="font-heading text-base font-bold text-ink">{t("policyTitle")}</div>
            <p className="mt-1 text-[13px] text-muted">{t("policySub")}</p>

            <label className="mt-4 block">
              <span className="text-xs font-extrabold text-muted">{t("homeRegion")}</span>
              <select
                value={homeRegion}
                onChange={(e) => setHomeRegion(e.target.value as ResidencyRegion)}
                className="mt-1 block w-full max-w-[280px] rounded-[11px] border border-default bg-surface px-3 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {REGIONS.map((region) => (
                  <option key={region} value={region}>
                    {t(`regions.${region}`)}
                  </option>
                ))}
              </select>
            </label>

            <fieldset className="mt-4">
              <legend className="text-xs font-extrabold text-muted">{t("allowedRegions")}</legend>
              <p className="text-[12px] text-muted-faint">{t("allowedRegionsHint")}</p>
              <div className="mt-2 flex flex-wrap gap-3">
                {REGIONS.map((region) => (
                  <label key={region} className="flex items-center gap-2 text-[13px] font-bold text-muted-strong">
                    <input
                      type="checkbox"
                      checked={allowed.includes(region) || region === homeRegion}
                      disabled={region === homeRegion}
                      onChange={() => toggleRegion(region)}
                      className="size-4 accent-primary"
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
                className="mt-0.5 size-4 accent-primary"
              />
              <span>
                <span className="block text-[13px] font-extrabold text-ink">{t("enforce")}</span>
                <span className="block text-[12px] text-muted-faint">{t("enforceHint")}</span>
              </span>
            </label>

            <Button variant="dark" size="sm" disabled={saving} onClick={save} className="mt-5">
              {saving ? t("saving") : t("save")}
            </Button>
          </div>

          {/* evaluate-access widget */}
          <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="font-heading text-base font-bold text-ink">{t("evaluateTitle")}</div>
            <p className="mt-1 text-[13px] text-muted">{t("evaluateSub")}</p>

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
                className="w-full max-w-[260px] rounded-[11px] border border-default bg-surface px-3 py-2.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
              <Button variant="dark" size="sm" disabled={checking || !ip.trim()} onClick={check}>
                {checking ? t("checking") : t("check")}
              </Button>
            </div>

            {checkError && (
              <p role="status" className="mt-4 rounded-[11px] bg-amber-50 px-3.5 py-2.5 text-[12.5px] font-bold text-amber-800">
                {checkError}
              </p>
            )}
            {verdict && (
              <div
                role="status"
                className={
                  verdict.allowed
                    ? "mt-4 rounded-[14px] border border-emerald-200 bg-emerald-50 p-4"
                    : "mt-4 rounded-[14px] border border-red-200 bg-red-50 p-4"
                }
              >
                <div className="flex items-center gap-2 text-[14px] font-extrabold">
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
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12.5px] text-muted-strong">
                  <dt className="font-extrabold">{t("resultCountry")}</dt>
                  <dd>{verdict.country}</dd>
                  <dt className="font-extrabold">{t("resultRegion")}</dt>
                  <dd>{t(`regions.${verdict.region}`)}</dd>
                  <dt className="font-extrabold">{t("resultReason")}</dt>
                  <dd>{verdict.reason}</dd>
                </dl>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

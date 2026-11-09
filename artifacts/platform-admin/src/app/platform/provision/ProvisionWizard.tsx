"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge, Button } from "@/components/primitives";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { createPilot } from "@/lib/platform-api";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

type OrgType = "district" | "nonprofit" | "foundation";
type Engagement = "pilot" | "subscription";

interface Draft {
  orgType: OrgType;
  engagement: Engagement;
  name: string;
  adminName: string;
  adminEmail: string;
  seatLimit: string;
  durationDays: string;
}

const STEPS = ["type", "organization", "seatsTerm", "curriculum", "review"] as const;

interface ProvisionResult {
  district?: { id: string; name: string; type: string };
  invite?: { id: string; email: string; expiresAt?: string };
  pilot?: { plan?: string; seatLimit?: number | null; expiresAt?: string | null };
  error?: string;
}

function Stepper({ step, labels }: { step: number; labels: readonly string[] }) {
  return (
    <ol className="mb-6 flex flex-wrap gap-2">
      {labels.map((label, i) => (
        <li
          key={label}
          className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
            i === step
              ? "bg-aivo-primary text-white"
              : i < step
                ? "bg-emerald-100 text-emerald-700"
                : "bg-plane-100 text-slate-500"
          }`}
        >
          <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-xs text-aivo-primary">
            {i < step ? <Check className="h-3 w-3" aria-hidden="true" /> : i + 1}
          </span>
          {label}
        </li>
      ))}
    </ol>
  );
}

export function ProvisionWizard({ canManage, operator }: { canManage: boolean; operator: Operator }) {
  const t = useTranslations("platformB.provision");
  const orgLabels: Record<OrgType, string> = {
    district: t("organizationTypes.district"),
    nonprofit: t("organizationTypes.nonprofit"),
    foundation: t("organizationTypes.foundation"),
  };
  const stepLabels = STEPS.map((key) => t(`steps.${key}`));
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Field-level errors (e.g. 409 against adminEmail). Keys mirror Draft inputs.
  const [fieldErr, setFieldErr] = useState<{ adminEmail?: string }>({});
  const [result, setResult] = useState<ProvisionResult | null>(null);
  const { run, node } = useStepUp(operator);

  const [draft, setDraft] = useState<Draft>({
    orgType: "district",
    engagement: "pilot",
    name: "",
    adminName: "",
    adminEmail: "",
    seatLimit: "250",
    durationDays: "180",
  });
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  // Pilot defaults to 180d, subscription to a 365d term — only when untouched.
  const onEngagement = (engagement: Engagement) =>
    set({ engagement, durationDays: engagement === "subscription" ? "365" : "180" });

  const stepValid = useMemo(() => {
    if (step === 1) {
      return draft.name.trim().length >= 2 && draft.adminName.trim().length >= 2 && /.+@.+\..+/.test(draft.adminEmail);
    }
    if (step === 2) {
      const days = Number(draft.durationDays);
      return Number.isInteger(days) && days >= 1 && days <= 3650 && (!draft.seatLimit || Number(draft.seatLimit) >= 1);
    }
    return true;
  }, [step, draft]);

  if (!canManage) {
    return <div className="rounded-2xl border border-plane-200 bg-white p-6 text-sm text-slate-500">{t("readOnly")}</div>;
  }

  async function provision() {
    setErr(null);
    setFieldErr({});
    setBusy(true);
    const input = {
      orgType: draft.orgType,
      districtName: draft.name.trim(),
      adminName: draft.adminName.trim(),
      adminEmail: draft.adminEmail.trim(),
      seatLimit: draft.seatLimit ? Number(draft.seatLimit) : undefined,
      durationDays: draft.durationDays ? Number(draft.durationDays) : undefined,
    };
    const attempt = async (stepUpToken?: string) => {
      const r = await createPilot(input, stepUpToken);
      if (r.status === "success") {
        setResult(r.data as ProvisionResult);
        setStep(STEPS.length); // → result screen
      } else if (r.status === "error" && r.error !== "step_up_required") {
        // If the backend pinned the conflict to a specific input (e.g. 409
        // against adminEmail), jump the operator back to that step and anchor
        // the message under the offending field instead of a generic banner.
        if (r.field === "adminEmail") {
          setFieldErr({ adminEmail: t("errors.field", { code: r.error }) });
          setStep(1);
        } else {
          setErr(r.error === "NETWORK" ? t("errors.network") : t("errors.failed", { code: r.error }));
        }
      }
      return r;
    };
    try {
      await run("pilot.create", t("runAction", { name: input.districtName }), attempt); // opens step-up dialog + retries if required
    } finally {
      setBusy(false);
    }
  }

  // ── Result screen ───────────────────────────────────────────────────────────
  if (result) {
    return (
      <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6">
        <h2 className="font-heading text-lg font-semibold text-emerald-900">{t("result.title")}</h2>
        <p className="mt-1 text-sm text-emerald-800">
          {t("result.body", {
            name: result.district?.name ?? "",
            orgType: orgLabels[draft.orgType],
            email: result.invite?.email ?? "",
          })}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl bg-white/70 p-3"><dt className="text-slate-500">{t("result.tenantId")}</dt><dd className="font-mono text-xs text-ink">{result.district?.id}</dd></div>
          <div className="rounded-xl bg-white/70 p-3"><dt className="text-slate-500">{t("result.seats")}</dt><dd className="font-bold text-ink">{result.pilot?.seatLimit ?? "—"}</dd></div>
          {result.invite?.id ? <div className="rounded-xl bg-white/70 p-3"><dt className="text-slate-500">{t("result.inviteId")}</dt><dd className="font-mono text-xs text-ink" data-testid="text-provision-invite-id">{result.invite.id}</dd></div> : null}
          {result.pilot?.expiresAt ? <div className="rounded-xl bg-white/70 p-3"><dt className="text-slate-500">{t("result.expires")}</dt><dd className="font-mono text-xs text-ink">{result.pilot.expiresAt}</dd></div> : null}
        </dl>
        <div className="mt-5">
          <p className="text-xs font-bold text-emerald-700">{t("result.nextSteps")}</p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-emerald-900">
            <li>{t("result.inviteStep")}</li>
            <li>{t("result.importLead")} <a className="underline" href="/admin/district/schools/import">{t("result.schools")}</a> {t("result.and")} <a className="underline" href="/admin/district/teachers/import">{t("result.teachers")}</a> {t("result.importTail")}</li>
            <li>{t("result.curriculumLead")} <a className="underline" href="/platform/curriculum-mappings">{t("result.curriculumMappings")}</a> {t("result.curriculumTail")}</li>
            <li>{t("result.capacityLead")} <a className="underline" href="/platform/seats">{t("result.seatEnforcement")}</a>.</li>
          </ul>
        </div>
        <div className="mt-5 flex gap-2.5">
          <Button onClick={() => { setResult(null); setStep(0); setDraft({ ...draft, name: "", adminName: "", adminEmail: "" }); }}>{t("result.another")}</Button>
          <Link href={result.district?.id ? `/platform/tenants?q=${encodeURIComponent(result.district.id)}` : "/platform/tenants"} className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-4 text-sm font-bold text-ink">{t("result.tenantsLink")}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-plane-200 bg-white p-6">
      <Stepper step={step} labels={stepLabels} />

      {step === 0 ? (
        <div>
          <h3 className="font-heading text-base font-semibold text-ink">{t("organizationPrompt")}</h3>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(Object.keys(orgLabels) as OrgType[]).map((type) => (
              <button
                key={type}
                onClick={() => set({ orgType: type })}
                className={`rounded-2xl border p-4 text-left ${draft.orgType === type ? "border-aivo-primary bg-aivo-primary/5" : "border-plane-200"}`}
              >
                <div className="font-semibold text-ink">{orgLabels[type]}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {type === "district" ? t("organizationTypes.districtDescription") : t("organizationTypes.sponsoredDescription")}
                </div>
              </button>
            ))}
          </div>
          <h3 className="mt-5 font-heading text-base font-semibold text-ink">{t("engagement")}</h3>
          <div className="mt-3 flex gap-2.5">
            {(["pilot", "subscription"] as Engagement[]).map((e) => (
              <button
                key={e}
                type="button"
                // POST /api/admin/pilots provisions ONLY the pilot (Enterprise
                // pilot plan) engagement; it has no subscription mode. A paid
                // subscription is sold through the enterprise deal workspace,
                // so this choice is shown but cannot submit a pilot under a
                // subscription label.
                disabled={e === "subscription"}
                aria-describedby={e === "subscription" ? "provision-subscription-note" : undefined}
                data-testid={`button-engagement-${e}`}
                onClick={() => onEngagement(e)}
                className={`rounded-xl border px-4 py-2 text-sm font-semibold capitalize disabled:cursor-not-allowed disabled:opacity-60 ${draft.engagement === e ? "border-aivo-primary bg-aivo-primary/5 text-ink" : "border-plane-200 text-slate-500"}`}
              >
                {t(`engagements.${e}`)}
              </button>
            ))}
          </div>
          <p id="provision-subscription-note" className="mt-2 text-xs text-slate-500">
            {t("subscriptionUnsupported")}{" "}
            <Link className="underline" href="/platform/leads">{t("subscriptionUnsupportedLink")}</Link>
          </p>
        </div>
      ) : null}

      {step === 1 ? (
        <div>
          <h3 className="font-heading text-base font-semibold text-ink">{t("organizationDetails", { orgType: orgLabels[draft.orgType] })}</h3>
          <label className="mt-3 block text-xs font-bold text-slate-600">{t("organizationName")}
            <input autoFocus value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder={t("placeholders.organizationName")} className={FIELD} />
          </label>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block text-xs font-bold text-slate-600">{t("firstAdminName")}
              <input value={draft.adminName} onChange={(e) => set({ adminName: e.target.value })} placeholder={t("placeholders.adminName")} className={FIELD} />
            </label>
            <label className="block text-xs font-bold text-slate-600">{t("firstAdminEmail")}
              <input
                value={draft.adminEmail}
                onChange={(e) => {
                  set({ adminEmail: e.target.value });
                  if (fieldErr.adminEmail) setFieldErr((f) => ({ ...f, adminEmail: undefined }));
                }}
                placeholder={t("placeholders.adminEmail")}
                aria-invalid={fieldErr.adminEmail ? true : undefined}
                aria-describedby={fieldErr.adminEmail ? "adminEmail-err" : undefined}
                className={`${FIELD} ${fieldErr.adminEmail ? "border-internal focus:border-internal focus:ring-internal/20" : ""}`}
              />
              {fieldErr.adminEmail ? (
                <p id="adminEmail-err" role="alert" className="mt-1.5 text-xs font-semibold text-internal">
                  {fieldErr.adminEmail}
                </p>
              ) : null}
            </label>
          </div>
          <p className="mt-2 text-xs text-slate-500">{t("inviteNote")}</p>
        </div>
      ) : null}

      {step === 2 ? (
        <div>
          <h3 className="font-heading text-base font-semibold text-ink">{t("seatsTermTitle")}</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block text-xs font-bold text-slate-600">{t("seatLimit")}
              <input value={draft.seatLimit} onChange={(e) => set({ seatLimit: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" placeholder={t("placeholders.seatLimit")} className={FIELD} />
            </label>
            <label className="block text-xs font-bold text-slate-600">{t("durationDays")}
              <input value={draft.durationDays} onChange={(e) => set({ durationDays: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" className={FIELD} />
            </label>
          </div>
          <p className="mt-2 text-xs text-slate-500">{t("seatCapNote")} {draft.engagement === "pilot" ? t("pilotDurationDefault") : t("subscriptionDurationDefault")}</p>
        </div>
      ) : null}

      {step === 3 ? (
        <div>
          <h3 className="font-heading text-base font-semibold text-ink">{t("curriculumTitle")}</h3>
          <p className="mt-2 text-sm text-slate-600">
            {t("curriculumBody")}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {t("curriculumManage")} <a className="underline" href="/platform/curriculum-mappings">{t("curriculumMappings")}</a>{t("curriculumSuffix")}
          </p>
        </div>
      ) : null}

      {step === 4 ? (
        <div>
          <h3 className="font-heading text-base font-semibold text-ink">{t("reviewTitle")}</h3>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-slate-500">{t("review.type")}</dt><dd className="font-semibold text-ink">{orgLabels[draft.orgType]} · <Badge tone="info">{t(`engagements.${draft.engagement}`)}</Badge></dd></div>
            <div><dt className="text-slate-500">{t("review.name")}</dt><dd className="font-semibold text-ink">{draft.name}</dd></div>
            <div><dt className="text-slate-500">{t("review.firstAdmin")}</dt><dd className="text-ink">{draft.adminName} &lt;{draft.adminEmail}&gt;</dd></div>
            <div><dt className="text-slate-500">{t("review.seatsTerm")}</dt><dd className="text-ink">{draft.seatLimit || "—"} {t("review.seatsUnit")} · {draft.durationDays} {t("review.daysUnit")}</dd></div>
            <div><dt className="text-slate-500">{t("review.curriculum")}</dt><dd className="text-ink">{t("review.autoLocation")}</dd></div>
          </dl>
          {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
          <p className="mt-3 text-xs text-slate-500">{t("confirmNote")}</p>
        </div>
      ) : null}

      <div className="mt-6 flex justify-between">
        <Button variant="ghost" disabled={step === 0 || busy} onClick={() => setStep((s) => Math.max(0, s - 1))}>{t("back")}</Button>
        {step < STEPS.length - 1 ? (
          <Button disabled={!stepValid} onClick={() => setStep((s) => s + 1)}>{t("next")}</Button>
        ) : (
          <Button disabled={busy} onClick={provision}>{busy ? t("provisioning") : t("confirmProvision")}</Button>
        )}
      </div>
      {node}
    </div>
  );
}

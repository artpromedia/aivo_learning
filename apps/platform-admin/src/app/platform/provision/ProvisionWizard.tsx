"use client";

import { useMemo, useState } from "react";
import { Badge, Button } from "@/components/primitives";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { createPilot } from "@/lib/platform-api";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

type OrgType = "district" | "nonprofit" | "foundation";
type Engagement = "pilot" | "subscription";

const ORG_LABEL: Record<OrgType, string> = {
  district: "District / school system",
  nonprofit: "Nonprofit",
  foundation: "Foundation",
};

interface Draft {
  orgType: OrgType;
  engagement: Engagement;
  name: string;
  adminName: string;
  adminEmail: string;
  seatLimit: string;
  durationDays: string;
}

const STEPS = ["Type", "Organization", "Seats & term", "Curriculum", "Review"] as const;

interface ProvisionResult {
  district?: { id: string; name: string; type: string };
  invite?: { id: string; email: string; expiresAt?: string };
  pilot?: { plan?: string; seatLimit?: number | null; expiresAt?: string | null };
  error?: string;
}

function Stepper({ step }: { step: number }) {
  return (
    <ol className="mb-6 flex flex-wrap gap-2">
      {STEPS.map((label, i) => (
        <li
          key={label}
          className={`flex items-center gap-2 rounded-full px-3 py-1 text-[12.5px] font-semibold ${
            i === step
              ? "bg-aivo-primary text-white"
              : i < step
                ? "bg-emerald-100 text-emerald-700"
                : "bg-plane-100 text-slate-400"
          }`}
        >
          <span className="grid h-5 w-5 place-items-center rounded-full bg-white/30 text-[11px]">
            {i < step ? "✓" : i + 1}
          </span>
          {label}
        </li>
      ))}
    </ol>
  );
}

export function ProvisionWizard({ canManage, operator }: { canManage: boolean; operator: Operator }) {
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
    return <div className="rounded-2xl border border-plane-200 bg-white p-6 text-sm text-slate-500">You have read-only access to provisioning.</div>;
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
          setFieldErr({ adminEmail: r.error });
          setStep(1);
        } else {
          setErr(r.error === "NETWORK" ? "Network error — please retry." : `Provisioning failed (${r.error}).`);
        }
      }
      return r;
    };
    try {
      await run("pilot.create", `Provision ${input.districtName}`, attempt); // opens step-up dialog + retries if required
    } finally {
      setBusy(false);
    }
  }

  // ── Result screen ───────────────────────────────────────────────────────────
  if (result) {
    return (
      <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6">
        <h2 className="font-heading text-lg font-semibold text-emerald-900">Organization provisioned</h2>
        <p className="mt-1 text-[13.5px] text-emerald-800">
          {result.district?.name} ({ORG_LABEL[draft.orgType]}) is created with its seat cap and entitlement, and the first
          admin invite was emailed to {result.invite?.email}.
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
          <div className="rounded-xl bg-white/70 p-3"><dt className="text-slate-500">Tenant ID</dt><dd className="font-mono text-[12px] text-ink">{result.district?.id}</dd></div>
          <div className="rounded-xl bg-white/70 p-3"><dt className="text-slate-500">Seats</dt><dd className="font-bold text-ink">{result.pilot?.seatLimit ?? draft.seatLimit}</dd></div>
        </dl>
        <div className="mt-5">
          <p className="text-[12.5px] font-bold uppercase tracking-wide text-emerald-700">Next steps</p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-[13px] text-emerald-900">
            <li>The admin accepts the email invite and sets their password, then signs in to their dashboard.</li>
            <li>Bulk-add <a className="underline" href="/admin/district/schools/import">schools</a> and <a className="underline" href="/admin/district/teachers/import">teachers</a> by CSV (teachers are auto-invited).</li>
            <li>Learners auto-resolve curriculum by location; review <a className="underline" href="/platform/curriculum-mappings">curriculum mappings</a> if needed.</li>
            <li>Track capacity in <a className="underline" href="/platform/seats">seat enforcement</a>.</li>
          </ul>
        </div>
        <div className="mt-5 flex gap-2.5">
          <Button onClick={() => { setResult(null); setStep(0); setDraft({ ...draft, name: "", adminName: "", adminEmail: "" }); }}>Provision another</Button>
          <a href="/platform/tenants" className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-4 text-[13px] font-bold text-ink">Go to tenants</a>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-plane-200 bg-white p-6">
      <Stepper step={step} />

      {step === 0 ? (
        <div>
          <h3 className="font-heading text-base font-semibold text-ink">What are you provisioning?</h3>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(Object.keys(ORG_LABEL) as OrgType[]).map((t) => (
              <button
                key={t}
                onClick={() => set({ orgType: t })}
                className={`rounded-2xl border p-4 text-left ${draft.orgType === t ? "border-aivo-primary bg-aivo-primary/5" : "border-plane-200"}`}
              >
                <div className="font-semibold text-ink">{ORG_LABEL[t]}</div>
                <div className="mt-1 text-[12px] text-slate-500">
                  {t === "district" ? "Schools, teachers, learners" : "Sponsored seats across sites/communities"}
                </div>
              </button>
            ))}
          </div>
          <h3 className="mt-5 font-heading text-base font-semibold text-ink">Engagement</h3>
          <div className="mt-3 flex gap-2.5">
            {(["pilot", "subscription"] as Engagement[]).map((e) => (
              <button
                key={e}
                onClick={() => onEngagement(e)}
                className={`rounded-xl border px-4 py-2 text-[13px] font-semibold capitalize ${draft.engagement === e ? "border-aivo-primary bg-aivo-primary/5 text-ink" : "border-plane-200 text-slate-500"}`}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {step === 1 ? (
        <div>
          <h3 className="font-heading text-base font-semibold text-ink">{ORG_LABEL[draft.orgType]} details</h3>
          <label className="mt-3 block text-xs font-bold text-slate-600">Organization name
            <input autoFocus value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Riverside USD" className={FIELD} />
          </label>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block text-xs font-bold text-slate-600">First admin name
              <input value={draft.adminName} onChange={(e) => set({ adminName: e.target.value })} placeholder="Jane Okafor" className={FIELD} />
            </label>
            <label className="block text-xs font-bold text-slate-600">First admin email
              <input
                value={draft.adminEmail}
                onChange={(e) => {
                  set({ adminEmail: e.target.value });
                  if (fieldErr.adminEmail) setFieldErr((f) => ({ ...f, adminEmail: undefined }));
                }}
                placeholder="admin@org.org"
                aria-invalid={fieldErr.adminEmail ? true : undefined}
                aria-describedby={fieldErr.adminEmail ? "adminEmail-err" : undefined}
                className={`${FIELD} ${fieldErr.adminEmail ? "border-internal focus:border-internal focus:ring-internal/20" : ""}`}
              />
              {fieldErr.adminEmail ? (
                <p id="adminEmail-err" role="alert" className="mt-1.5 text-[12.5px] font-semibold text-internal">
                  {fieldErr.adminEmail}
                </p>
              ) : null}
            </label>
          </div>
          <p className="mt-2 text-[12px] text-slate-400">The admin receives a single-use invite to set their password — no temporary password is created.</p>
        </div>
      ) : null}

      {step === 2 ? (
        <div>
          <h3 className="font-heading text-base font-semibold text-ink">Seats &amp; term</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block text-xs font-bold text-slate-600">Seat limit
              <input value={draft.seatLimit} onChange={(e) => set({ seatLimit: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" placeholder="250" className={FIELD} />
            </label>
            <label className="block text-xs font-bold text-slate-600">Duration (days)
              <input value={draft.durationDays} onChange={(e) => set({ durationDays: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" className={FIELD} />
            </label>
          </div>
          <p className="mt-2 text-[12px] text-slate-400">Provisioning is blocked past the seat cap (override later in Seat enforcement). {draft.engagement === "pilot" ? "Pilots default to 180 days." : "Subscriptions default to a 365-day term."}</p>
        </div>
      ) : null}

      {step === 3 ? (
        <div>
          <h3 className="font-heading text-base font-semibold text-ink">Curriculum</h3>
          <p className="mt-2 text-[13.5px] text-slate-600">
            Every learner&apos;s curriculum is resolved automatically from their location (school → district → ZIP →
            city → state → country → default) when they are created — no per-org curriculum choice is needed here.
          </p>
          <p className="mt-2 text-[13px] text-slate-500">
            Manage the location → framework mappings in <a className="underline" href="/platform/curriculum-mappings">Curriculum mappings</a>, and override an individual learner&apos;s curriculum from their profile (audited).
          </p>
        </div>
      ) : null}

      {step === 4 ? (
        <div>
          <h3 className="font-heading text-base font-semibold text-ink">Review</h3>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-[13px]">
            <div><dt className="text-slate-500">Type</dt><dd className="font-semibold text-ink">{ORG_LABEL[draft.orgType]} · <Badge tone="info">{draft.engagement}</Badge></dd></div>
            <div><dt className="text-slate-500">Name</dt><dd className="font-semibold text-ink">{draft.name}</dd></div>
            <div><dt className="text-slate-500">First admin</dt><dd className="text-ink">{draft.adminName} &lt;{draft.adminEmail}&gt;</dd></div>
            <div><dt className="text-slate-500">Seats / term</dt><dd className="text-ink">{draft.seatLimit || "—"} seats · {draft.durationDays} days</dd></div>
            <div><dt className="text-slate-500">Curriculum</dt><dd className="text-ink">Auto by learner location</dd></div>
          </dl>
          {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
          <p className="mt-3 text-[12px] text-slate-400">Confirm creates the tenant, allocates seats + entitlement, and emails the first-admin invite — atomically.</p>
        </div>
      ) : null}

      <div className="mt-6 flex justify-between">
        <Button variant="ghost" disabled={step === 0 || busy} onClick={() => setStep((s) => Math.max(0, s - 1))}>Back</Button>
        {step < STEPS.length - 1 ? (
          <Button disabled={!stepValid} onClick={() => setStep((s) => s + 1)}>Next</Button>
        ) : (
          <Button disabled={busy} onClick={provision}>{busy ? "Provisioning…" : "Confirm & provision"}</Button>
        )}
      </div>
      {node}
    </div>
  );
}

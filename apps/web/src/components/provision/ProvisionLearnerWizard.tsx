"use client";

import * as React from "react";
import Link from "next/link";
import {
  GraduationCap,
  Mail,
  School,
  MapPin,
  ClipboardCheck,
  ArrowRight,
  ArrowLeft,
  Check,
  Copy,
  UserPlus,
  HeartHandshake,
} from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";

const GRADES = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
const STEPS = ["Learner", "Guardian", "Teacher", "School & location", "Review"] as const;
/** The support-needs step sits at index 1, so Guardian is 2 and Review is last. */
const GUARDIAN_STEP = 2;
const REVIEW_STEP = STEPS.length;
/** FX05: optional support-needs hints. Never required; the parent assessment overrides them. */
const IEP_ON_FILE = ["yes", "no", "unsure"] as const;
type IepOnFile = (typeof IEP_ON_FILE)[number];
const FUNCTIONING_HINTS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;
type FunctioningHint = (typeof FUNCTIONING_HINTS)[number];
const SENSORY_FLAGS = ["auditory", "visual", "tactile", "vestibular"] as const;
type SensoryFlag = (typeof SENSORY_FLAGS)[number];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Form = {
  name: string;
  gradeLevel: string;
  guardianName: string;
  guardianEmail: string;
  teacherEmail: string;
  schoolId: string;
  zipCode: string;
  country: string;
  region: string;
  hasIep: IepOnFile | "";
  functioningLevelHint: FunctioningHint | "";
  sensoryFlags: SensoryFlag[];
};

const EMPTY: Form = {
  name: "",
  gradeLevel: "",
  guardianName: "",
  guardianEmail: "",
  teacherEmail: "",
  schoolId: "",
  zipCode: "",
  country: "US",
  region: "",
  hasIep: "",
  functioningLevelHint: "",
  sensoryFlags: [],
};

/**
 * Learner provisioning wizard, shared across the district, school-admin, and
 * teacher apps. Creates the canonical learner via identity-svc (seat-enforced,
 * curriculum-resolved), invites the guardian into the parent assessment +
 * learner baseline, and optionally links a teacher. The result screen shows
 * exactly what the backend did — resolved curriculum + real invite outcomes.
 *
 * `audience` controls scope UX: district admins pick a school explicitly; school
 * admins and teachers provision into their own school (resolved server-side), so
 * the picker is hidden for them.
 */
export function ProvisionLearnerWizard({
  audience = "district",
  backHref = "/admin/district/learners",
}: {
  audience?: "district" | "school" | "teacher";
  backHref?: string;
}) {
  const showSchoolPicker = audience === "district";
  const ts = useTranslations("provision.supportNeeds");
  const fullNameInputId = React.useId();
  const gradeSelectId = React.useId();
  const guardianEmailInputId = React.useId();
  const guardianNameInputId = React.useId();
  const teacherEmailInputId = React.useId();
  const schoolSelectId = React.useId();
  const zipCodeInputId = React.useId();
  const countryInputId = React.useId();
  const regionInputId = React.useId();
  const stepLabels = [STEPS[0], ts("stepLabel"), ...STEPS.slice(1)];
  const [step, setStep] = React.useState(0);
  const [form, setForm] = React.useState<Form>(EMPTY);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<api.ProvisionLearnerResult | null>(null);

  const schools = useResult(
    () => (showSchoolPicker ? api.listDistrictSchools() : Promise.resolve({ status: "success" as const, data: [] })),
    [showSchoolPicker],
  );
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  // Live curriculum preview — same resolver create-learner runs, debounced.
  const [preview, setPreview] = React.useState<api.CurriculumPreview | null>(null);
  const [previewing, setPreviewing] = React.useState(false);
  React.useEffect(() => {
    const zip = form.zipCode.trim();
    const country = form.country.trim();
    if (!zip && !country) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setPreviewing(true);
    const id = setTimeout(async () => {
      const res = await api.previewCurriculum({ zipCode: zip || undefined, country: country || undefined });
      if (cancelled) return;
      setPreviewing(false);
      setPreview(res.status === "success" ? res.data ?? null : null);
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [form.zipCode, form.country]);

  const stepValid = (i: number): boolean => {
    if (i === 0) return form.name.trim().length > 0;
    if (i === GUARDIAN_STEP) return EMAIL_RE.test(form.guardianEmail.trim());
    if (i === GUARDIAN_STEP + 1) return form.teacherEmail.trim() === "" || EMAIL_RE.test(form.teacherEmail.trim());
    return true;
  };

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await api.provisionLearner({
      name: form.name.trim(),
      gradeLevel: form.gradeLevel || undefined,
      guardianEmail: form.guardianEmail.trim().toLowerCase(),
      guardianName: form.guardianName.trim() || undefined,
      teacherEmail: form.teacherEmail.trim().toLowerCase() || undefined,
      schoolId: form.schoolId || undefined,
      zipCode: form.zipCode.trim() || undefined,
      country: form.country.trim() || undefined,
      region: form.region.trim() || undefined,
      hasIep: form.hasIep || undefined,
      functioningLevelHint: form.functioningLevelHint || undefined,
      sensoryFlags: form.sensoryFlags.length ? form.sensoryFlags : undefined,
    });
    setBusy(false);
    if (res.status === "success" && res.data) {
      setResult(res.data);
    } else {
      setError(
        res.status === "error"
          ? res.error?.message || "Could not provision this learner. Please try again."
          : "Could not provision this learner. Please try again.",
      );
    }
  };

  if (result) {
    return <ProvisionResult result={result} schoolName={schoolNameFor(schools.data, form.schoolId)} backHref={backHref} onAnother={() => { setResult(null); setForm(EMPTY); setStep(0); }} />;
  }

  return (
    <div className="mx-auto max-w-[680px]">
      <div className="mb-6 flex items-center gap-2">
        {stepLabels.map((label, i) => (
          <React.Fragment key={label}>
            <div className="flex items-center gap-2">
              <span
                className={`grid size-7 place-items-center rounded-full text-xs font-bold ${
                  i < step ? "bg-action text-action-fg" : i === step ? "bg-action/10 text-action" : "bg-surface text-muted-faint"
                }`}
              >
                {i < step ? <Check className="size-4" aria-hidden /> : i + 1}
              </span>
              <span className={`hidden text-xs font-extrabold sm:inline ${i === step ? "text-ink" : "text-muted-faint"}`}>
                {label}
              </span>
            </div>
            {i < stepLabels.length - 1 && <span className="h-px flex-1 bg-default" />}
          </React.Fragment>
        ))}
      </div>

      <div className="rounded-md border border-default bg-card p-5 sm:p-6">
        {step === 0 && (
          <Section icon={<GraduationCap className="size-5 text-action" />} title="About the learner" sub="Their name and grade help us place the right curriculum.">
            <Field label="Full name" required htmlFor={fullNameInputId}>
              <input id={fullNameInputId} className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Jordan Rivera" />
            </Field>
            <Field label={ts("gradeLabel")} htmlFor={gradeSelectId}>
              <select id={gradeSelectId} className={inputCls} value={form.gradeLevel} onChange={(e) => set({ gradeLevel: e.target.value })}>
                <option value="">Not specified</option>
                {GRADES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </Field>
          </Section>
        )}

        {step === 1 && (
          <Section icon={<HeartHandshake className="size-5 text-action" />} title={ts("title")} sub={ts("sub")}>
            <fieldset>
              <legend className="mb-1.5 block text-sm font-extrabold text-ink">{ts("iepLabel")}</legend>
              <div className="flex gap-2">
                {IEP_ON_FILE.map((o) => (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={form.hasIep === o}
                    data-testid={`support-iep-${o}`}
                    onClick={() => set({ hasIep: form.hasIep === o ? "" : o })}
                    className={`min-h-11 flex-1 rounded-md border px-3 text-sm font-extrabold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action ${
                      form.hasIep === o ? "border-action bg-action/5 text-action" : "border-default bg-card text-muted-strong"
                    }`}
                  >
                    {ts(`iep.${o}`)}
                  </button>
                ))}
              </div>
            </fieldset>
            <Field label={ts("functioningLabel")} htmlFor="support-functioning">
              <select
                id="support-functioning"
                className={inputCls}
                value={form.functioningLevelHint}
                onChange={(e) => set({ functioningLevelHint: e.target.value as FunctioningHint | "" })}
              >
                <option value="">{ts("functioningUnknown")}</option>
                {FUNCTIONING_HINTS.map((f) => (
                  <option key={f} value={f}>{ts(`functioning.${f}`)}</option>
                ))}
              </select>
            </Field>
            <fieldset>
              <legend className="mb-1.5 block text-sm font-extrabold text-ink">{ts("sensoryLabel")}</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SENSORY_FLAGS.map((f) => {
                  const checked = form.sensoryFlags.includes(f);
                  return (
                    <label key={f} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border border-default bg-card px-3 text-sm text-ink">
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--action-bg)]"
                        checked={checked}
                        data-testid={`support-sensory-${f}`}
                        onChange={() =>
                          set({ sensoryFlags: checked ? form.sensoryFlags.filter((x) => x !== f) : [...form.sensoryFlags, f] })
                        }
                      />
                      {ts(`sensory.${f}`)}
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <p className="rounded-md bg-action/5 px-3.5 py-2.5 text-xs leading-relaxed text-muted">{ts("assessmentWins")}</p>
          </Section>
        )}

        {step === GUARDIAN_STEP && (
          <Section icon={<Mail className="size-5 text-action" />} title="Guardian" sub="The guardian receives an onboarding invite to complete the parent assessment and help their child through the first activities.">
            <Field label="Guardian email" required htmlFor={guardianEmailInputId}>
              <input id={guardianEmailInputId} className={inputCls} type="email" value={form.guardianEmail} onChange={(e) => set({ guardianEmail: e.target.value })} placeholder="Guardian's email address" />
              {form.guardianEmail && !EMAIL_RE.test(form.guardianEmail.trim()) && (
                <p className="mt-1 text-xs font-semibold text-journey-status-failure-fg">Enter a valid email address.</p>
              )}
            </Field>
            <Field label="Guardian name" htmlFor={guardianNameInputId}>
              <input id={guardianNameInputId} className={inputCls} value={form.guardianName} onChange={(e) => set({ guardianName: e.target.value })} placeholder="Optional" />
            </Field>
          </Section>
        )}

        {step === GUARDIAN_STEP + 1 && (
          <Section
            icon={<UserPlus className="size-5 text-action" />}
            title="Teacher (optional)"
            sub={
              audience === "teacher"
                ? "You'll be linked to this learner's caseload automatically. Optionally assign another teacher too."
                : "Link a teacher to this learner's caseload. If they don't have an account yet, they'll get an invite."
            }
          >
            <Field label="Teacher email" htmlFor={teacherEmailInputId}>
              <input id={teacherEmailInputId} className={inputCls} type="email" value={form.teacherEmail} onChange={(e) => set({ teacherEmail: e.target.value })} placeholder="Teacher's email address (optional)" />
              {form.teacherEmail && !EMAIL_RE.test(form.teacherEmail.trim()) && (
                <p className="mt-1 text-xs font-semibold text-journey-status-failure-fg">Enter a valid email address.</p>
              )}
            </Field>
          </Section>
        )}

        {step === GUARDIAN_STEP + 2 && (
          <Section icon={<School className="size-5 text-action" />} title="School & location" sub="The location resolves the curriculum framework automatically; you can override it later.">
            {showSchoolPicker ? (
              <Field label="School" htmlFor={schoolSelectId}>
                <select id={schoolSelectId} className={inputCls} value={form.schoolId} onChange={(e) => set({ schoolId: e.target.value })}>
                  <option value="">No specific school</option>
                  {(schools.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </Field>
            ) : (
              <p className="rounded-md bg-action/5 px-3.5 py-2.5 text-sm text-muted">
                The learner will be added to your school.
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="ZIP / postal code" htmlFor={zipCodeInputId}>
                <input id={zipCodeInputId} className={inputCls} value={form.zipCode} onChange={(e) => set({ zipCode: e.target.value })} placeholder="e.g. 94016" />
              </Field>
              <Field label="Country" htmlFor={countryInputId}>
                <input id={countryInputId} className={inputCls} value={form.country} onChange={(e) => set({ country: e.target.value })} placeholder="US" />
              </Field>
            </div>
            <Field label="State / region" htmlFor={regionInputId}>
              <input id={regionInputId} className={inputCls} value={form.region} onChange={(e) => set({ region: e.target.value })} placeholder="Optional" />
            </Field>

            {/* Live curriculum preview — the exact resolver create-learner runs. */}
            <div className="mt-1 rounded-md border border-default bg-surface px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-faint">
                <MapPin className="size-3.5" aria-hidden /> Curriculum preview
              </div>
              {previewing ? (
                <p className="mt-1 text-sm text-muted">Resolving…</p>
              ) : preview?.curriculumFramework ? (
                <p className="mt-1 text-sm text-ink">
                  <span className="font-bold">{preview.curriculumFramework}</span>
                  {preview.districtName ? <span className="text-muted"> · {preview.districtName}</span> : null}
                </p>
              ) : (
                <p className="mt-1 text-sm text-muted-faint">
                  Enter a ZIP / country to preview the matched curriculum. Without a location, curriculum
                  alignment needs manual review.
                </p>
              )}
            </div>
          </Section>
        )}

        {step === REVIEW_STEP && (
          <Section icon={<ClipboardCheck className="size-5 text-action" />} title="Review" sub="Confirm the details before provisioning.">
            <dl className="divide-y divide-default rounded-md border border-default">
              <Row k="Learner" v={form.name + (form.gradeLevel ? ` · Grade ${form.gradeLevel}` : "")} />
              <Row k={ts("reviewLabel")} v={supportSummary(form, ts)} />
              <Row k="Guardian" v={`${form.guardianEmail}${form.guardianName ? ` (${form.guardianName})` : ""}`} />
              <Row k="Teacher" v={form.teacherEmail || "—"} />
              <Row k="School" v={showSchoolPicker ? schoolNameFor(schools.data, form.schoolId) || "—" : "Your school"} />
              <Row k="Curriculum" v={preview?.curriculumFramework ? preview.curriculumFramework + (preview.districtName ? ` · ${preview.districtName}` : "") : "Pending review"} />
              <Row k="Location" v={[form.zipCode, form.region, form.country].filter(Boolean).join(", ") || "—"} />
            </dl>
            {error && <p className="mt-3 rounded-md border border-journey-status-failure-border bg-journey-status-failure-bg px-3.5 py-2.5 text-sm font-semibold text-journey-status-failure-fg">{error}</p>}
          </Section>
        )}

        <div className="mt-6 flex items-center justify-between">
          {step > 0 ? (
            <button type="button" onClick={() => setStep((s) => s - 1)} className="inline-flex items-center gap-1.5 rounded-sm text-sm font-extrabold text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
              <ArrowLeft className="size-4" aria-hidden /> Back
            </button>
          ) : (
            <Link href={backHref} className="rounded-sm text-sm font-extrabold text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">Cancel</Link>
          )}

          {step < REVIEW_STEP ? (
            <button
              type="button"
              disabled={!stepValid(step)}
              onClick={() => setStep((s) => s + 1)}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-action px-5 font-heading text-base font-semibold text-action-fg hover:bg-action-hover disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              Continue <ArrowRight className="size-4" aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || !stepValid(GUARDIAN_STEP)}
              onClick={submit}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-action px-5 font-heading text-base font-semibold text-action-fg hover:bg-action-hover disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {busy ? "Provisioning…" : "Provision learner"} <Check className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function supportSummary(form: Form, ts: (key: string) => string): string {
  const parts = [
    form.hasIep ? `${ts("iepShort")}: ${ts(`iep.${form.hasIep}`)}` : null,
    form.functioningLevelHint ? ts(`functioning.${form.functioningLevelHint}`) : null,
    ...form.sensoryFlags.map((f) => ts(`sensory.${f}`)),
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : ts("reviewNone");
}

function schoolNameFor(rows: api.DistrictSchoolRow[] | undefined, id: string): string {
  if (!id) return "";
  return rows?.find((s) => s.id === id)?.name ?? "";
}

function ProvisionResult({
  result,
  schoolName,
  backHref,
  onAnother,
}: {
  result: api.ProvisionLearnerResult;
  schoolName: string;
  backHref: string;
  onAnother: () => void;
}) {
  const g = result.provisioning?.guardian;
  const tch = result.provisioning?.teacher;
  return (
    <div className="mx-auto max-w-[600px]">
      <div className="rounded-md border border-default bg-card p-5 sm:p-7">
        <div className="mb-3.5 grid size-[64px] place-items-center rounded-full bg-emerald-50">
          <Check className="size-9 text-emerald-500" strokeWidth={2.4} aria-hidden />
        </div>
        <h1 className="font-heading text-2xl font-bold text-ink">{result.learner.name} is provisioned</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          The learner is set up{schoolName ? ` at ${schoolName}` : ""}. Here&apos;s what happened next.
        </p>

        <dl className="mt-5 divide-y divide-default rounded-md border border-default">
          <Row k="Curriculum" v={result.learner.curriculumFramework || result.learner.districtName || "Pending review"} />
          {g && (
            <Row
              k="Guardian"
              v={
                g.status === "invited"
                  ? `Invited ${g.email}${g.emailSent ? " (email sent)" : " (email pending)"}`
                  : g.status === "linked"
                    ? `Linked to existing account ${g.email}`
                    : `Invite could not be sent to ${g.email}`
              }
            />
          )}
          {tch && (
            <Row
              k="Teacher"
              v={
                tch.status === "linked"
                  ? `Linked ${tch.email} to caseload`
                  : tch.status === "invited"
                    ? `Invited ${tch.email}${tch.emailSent ? " (email sent)" : " (email pending)"}`
                    : `Could not link ${tch.email}`
              }
            />
          )}
        </dl>

        {g?.inviteUrl && (
          <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-3">
            <p className="text-xs font-extrabold text-amber-800">Dev invite link (email not configured)</p>
            <div className="mt-1.5 flex items-center gap-2">
              <code className="flex-1 truncate rounded bg-white px-2 py-1 text-xs text-amber-900">{g.inviteUrl}</code>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(g.inviteUrl!)}
                className="inline-flex min-h-9 items-center gap-1 rounded-sm bg-amber-200 px-2 py-1 text-xs font-extrabold text-amber-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                <Copy className="size-3.5" aria-hidden /> Copy
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="button" onClick={onAnother} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-action px-5 font-heading text-base font-semibold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
            Provision another <ArrowRight className="size-4" aria-hidden />
          </button>
          <Link href={backHref} className="rounded-sm text-sm font-extrabold text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">Done</Link>
        </div>
      </div>
    </div>
  );
}

const inputCls =
  "w-full rounded-md border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

function Section({ icon, title, sub, children }: { icon: React.ReactNode; title: string; sub: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="mb-3 inline-flex size-[44px] items-center justify-center rounded-md bg-action/10">{icon}</span>
      <h2 className="font-heading text-xl font-bold text-ink">{title}</h2>
      <p className="mb-5 mt-1 text-sm leading-relaxed text-muted">{sub}</p>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function Field({
  label,
  required,
  htmlFor,
  children,
}: {
  label: string;
  required?: boolean;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-extrabold text-ink">
        {label}
        {required && <span className="text-journey-status-failure-fg"> *</span>}
      </label>
      {children}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-start justify-between gap-4 px-3.5 py-2.5">
      <dt className="text-sm font-extrabold text-muted-faint">{k}</dt>
      <dd className="text-right text-sm font-semibold text-ink">{v}</dd>
    </div>
  );
}

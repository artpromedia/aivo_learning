"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Check, Plus, Trash2, Loader2 } from "lucide-react";
import * as api from "@/lib/api";
import type { AuthorableLearner, IepPerson, CreateIepDraftInput } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

type StepId = "learner" | "levels" | "goals" | "accom" | "services" | "staff" | "dates" | "review";
const STEPS: StepId[] = ["learner", "levels", "goals", "accom", "services", "staff", "dates", "review"];

interface Draft {
  learnerId: string;
  schoolYear: string;
  reviewDate: string;
  reevalDue: string;
  eligibilityPrimary: string;
  eligibilitySecondary: string;
  signLangs: string;
  presentLevels: Array<{ area: string; text: string }>;
  goals: Array<{ domain: string; standard: string; text: string; baseline: string; target: string; measure: string }>;
  accommodations: Array<{ name: string; detail: string; kind: "accommodation" | "modification" }>;
  services: Array<{ name: string; freq: string; setting: string; providerName: string; minutesPerWeek: string }>;
  signers: Array<{ personId: string; role: string; required: boolean }>;
}

const emptyDraft = (learnerId = ""): Draft => ({
  learnerId, schoolYear: "2025–2026", reviewDate: "", reevalDue: "",
  eligibilityPrimary: "", eligibilitySecondary: "", signLangs: "English",
  presentLevels: [], goals: [], accommodations: [], services: [], signers: [],
});

export function IepCreateWizard({ learnerId, backHref = "/teacher/iep" }: { learnerId?: string; backHref?: string }) {
  const t = useTranslations("iep.create");
  const tc = useTranslations("common");
  const router = useRouter();
  const { toast } = useToast();
  const learners = useResult(() => api.listAuthorableLearners(), []);
  const people = useResult(() => api.listIepPeople(), []);
  const [stepIdx, setStepIdx] = React.useState(0);
  const [draft, setDraft] = React.useState<Draft>(emptyDraft(learnerId ?? ""));
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const step = STEPS[stepIdx];
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const validateStep = (): boolean => {
    setError(null);
    if (step === "learner" && !draft.learnerId) { setError(t("errors.learnerRequired")); return false; }
    if (step === "dates" && !draft.eligibilityPrimary.trim()) { setError(t("errors.eligibilityRequired")); return false; }
    if (step === "review" && draft.goals.filter((g) => g.text.trim()).length === 0) { setError(t("errors.goalRequired")); return false; }
    return true;
  };

  const next = () => { if (validateStep() && stepIdx < STEPS.length - 1) setStepIdx((i) => i + 1); };
  const prev = () => { setError(null); if (stepIdx > 0) setStepIdx((i) => i - 1); };

  const toInput = (): CreateIepDraftInput => ({
    learnerId: draft.learnerId,
    schoolYear: draft.schoolYear || undefined,
    reviewDate: draft.reviewDate ? new Date(draft.reviewDate).toISOString() : undefined,
    reevalDue: draft.reevalDue || undefined,
    eligibilityPrimary: draft.eligibilityPrimary,
    eligibilitySecondary: draft.eligibilitySecondary || undefined,
    signLangs: draft.signLangs || undefined,
    presentLevels: draft.presentLevels.filter((p) => p.area.trim() && p.text.trim()),
    goals: draft.goals.filter((g) => g.text.trim()).map((g) => ({ domain: g.domain, standard: g.standard, text: g.text, baseline: g.baseline, target: g.target, measure: g.measure })),
    accommodations: draft.accommodations.filter((a) => a.name.trim()),
    services: draft.services.filter((s) => s.name.trim()).map((s) => ({ name: s.name, freq: s.freq, setting: s.setting, providerName: s.providerName, minutesPerWeek: s.minutesPerWeek ? Number(s.minutesPerWeek) : undefined })),
    signers: draft.signers.filter((s) => s.personId && s.role.trim()),
  });

  // Draft save/resume: persists a real DRAFT IEP now (F-04), navigates to the IEP page to resume editing.
  const saveDraft = async () => {
    if (!draft.learnerId) { setError(t("errors.learnerRequired")); return; }
    if (!draft.eligibilityPrimary.trim()) { setStepIdx(STEPS.indexOf("dates")); setError(t("errors.eligibilityRequired")); return; }
    setBusy(true);
    const res = await api.createIepDraft(toInput());
    setBusy(false);
    if (res.status === "success" && res.data) { toast(t("toast.saved"), { tone: "success" }); router.push(`/learners/${res.data.learnerId}/iep`); }
    else { setError(t("errors.create")); toast(tc("states.errorTitle"), { tone: "error" }); }
  };

  const submit = async () => {
    if (!validateStep()) return;
    if (!draft.eligibilityPrimary.trim()) { setStepIdx(STEPS.indexOf("dates")); setError(t("errors.eligibilityRequired")); return; }
    setBusy(true);
    const res = await api.createIepDraft(toInput());
    setBusy(false);
    if (res.status === "success" && res.data) { toast(t("toast.created"), { tone: "success" }); router.push(`/learners/${res.data.learnerId}/iep`); }
    else { setError(t("errors.create")); toast(tc("states.errorTitle"), { tone: "error" }); }
  };

  const selectedLearner: AuthorableLearner | undefined =
    learners.status === "success" ? learners.data!.find((l) => l.id === draft.learnerId) : undefined;

  return (
    <div>
      <Link href={backHref} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-extrabold text-muted-faint hover:text-muted">
        <ChevronLeft className="size-4" aria-hidden /> {t("back")}
      </Link>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 max-w-[720px] text-[15px] text-muted">{t("subtitle")}</p>

      {/* stepper */}
      <ol className="mt-5 flex flex-wrap gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className={cn("flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-[12px] font-extrabold",
            i === stepIdx ? "bg-primary text-white" : i < stepIdx ? "bg-emerald-50 text-emerald-700" : "bg-surface text-muted-faint")}>
            {i < stepIdx ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : <span>{i + 1}</span>}
            {t(`steps.${s}`)}
          </li>
        ))}
      </ol>

      <div className="mt-5 rounded-[16px] border border-default bg-card p-5">
        {step === "learner" && (
          <LearnerStep learners={learners} selectedId={draft.learnerId} onSelect={(id) => set("learnerId", id)} />
        )}
        {step === "levels" && <LevelsStep draft={draft} set={set} />}
        {step === "goals" && <GoalsStep draft={draft} set={set} />}
        {step === "accom" && <AccomStep draft={draft} set={set} />}
        {step === "services" && <ServicesStep draft={draft} set={set} />}
        {step === "staff" && <StaffStep draft={draft} set={set} people={people} />}
        {step === "dates" && <DatesStep draft={draft} set={set} />}
        {step === "review" && <ReviewStep draft={draft} learner={selectedLearner} />}

        {error && <p className="mt-4 text-[13px] font-bold text-[#B91C1C]">{error}</p>}

        <div className="mt-6 flex items-center justify-between gap-2">
          <button type="button" onClick={prev} disabled={stepIdx === 0} className="inline-flex items-center gap-1.5 rounded-[11px] border border-default bg-card px-4 py-2.5 text-[13px] font-extrabold text-muted hover:bg-surface disabled:opacity-50">
            <ChevronLeft className="size-4" aria-hidden /> {t("back")}
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void saveDraft()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-[11px] border-[1.5px] border-violet-200 bg-card px-4 py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 disabled:opacity-60">
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null} {t("saveDraft")}
            </button>
            {step === "review" ? (
              <button type="button" onClick={() => void submit()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-primary px-5 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />} {t("submit")}
              </button>
            ) : (
              <button type="button" onClick={next} className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-primary px-5 py-2.5 text-[13px] font-extrabold text-white shadow-purple">
                {t("next")} <ChevronRight className="size-4" aria-hidden />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

type SetFn = <K extends keyof Draft>(k: K, v: Draft[K]) => void;

function LearnerStep({ learners, selectedId, onSelect }: { learners: ReturnType<typeof useResult<AuthorableLearner[]>>; selectedId: string; onSelect: (id: string) => void }) {
  const t = useTranslations("iep.create.learner");
  const tc = useTranslations("common");
  return (
    <div>
      <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("title")}</h2>
      {learners.status === "loading" && <Loading label={tc("states.loading")} />}
      {learners.status === "error" && <ErrorState title={tc("states.errorTitle")} onRetry={learners.reload} retryLabel={tc("actions.tryAgain")} />}
      {learners.status === "success" && (learners.data!.length === 0 ? (
        <p className="text-[13px] text-muted">{t("empty")}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {learners.data!.map((l) => (
            <button key={l.id} type="button" onClick={() => onSelect(l.id)}
              className={cn("flex items-center gap-3.5 rounded-[13px] border px-4 py-3 text-left transition-colors",
                selectedId === l.id ? "border-primary bg-primary/5" : "border-default bg-card hover:bg-surface")}>
              <span className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: l.avatarColor }}>{l.initials}</span>
              <div className="flex-1">
                <div className="text-[14px] font-extrabold text-ink">{l.name}</div>
                <div className="text-[12px] text-muted">{l.grade}</div>
              </div>
              {l.hasActive && <span className="rounded-pill bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-emerald-700">{t("hasIep")}</span>}
              {!l.hasActive && l.hasDraft && <span className="rounded-pill bg-[#FEF7E6] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#B45309]">{t("hasDraft")}</span>}
              {selectedId === l.id && <Check className="size-4 text-primary" strokeWidth={3} aria-hidden />}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function RowEditor<T>({ title, hint, items, blank, onChange, render }: {
  title: string; hint: string; items: T[]; blank: T;
  onChange: (items: T[]) => void; render: (item: T, i: number, update: (patch: Partial<T>) => void) => React.ReactNode;
}) {
  const ta = useTranslations("iep.create");
  return (
    <div>
      <h2 className="font-heading text-lg font-bold text-ink">{title}</h2>
      <p className="mb-3 text-[13px] text-muted">{hint}</p>
      <div className="flex flex-col gap-3">
        {items.map((item, i) => (
          <div key={i} className="rounded-[13px] border border-default p-3.5">
            {render(item, i, (patch) => onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it))))}
            <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="mt-2 inline-flex items-center gap-1 text-[12px] font-extrabold text-[#B91C1C] hover:underline">
              <Trash2 className="size-3.5" aria-hidden /> {ta("levels.remove")}
            </button>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => onChange([...items, { ...blank }])} className="mt-3 inline-flex items-center gap-1.5 rounded-[11px] border-[1.5px] border-violet-200 bg-card px-4 py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5">
        <Plus className="size-4" aria-hidden /> {ta("levels.add")}
      </button>
    </div>
  );
}

const inputCls = "w-full rounded-[10px] border border-subtle bg-surface px-3 py-2 text-[13.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary";

function LevelsStep({ draft, set }: { draft: Draft; set: SetFn }) {
  const t = useTranslations("iep.create.levels");
  return (
    <RowEditor
      title={t("title")} hint={t("hint")} items={draft.presentLevels}
      blank={{ area: "", text: "" }} onChange={(v) => set("presentLevels", v)}
      render={(item, _i, update) => (
        <div className="flex flex-col gap-2">
          <input className={inputCls} placeholder={t("areaPlaceholder")} aria-label={t("area")} value={item.area} onChange={(e) => update({ area: e.target.value })} />
          <textarea rows={3} className={inputCls} placeholder={t("textPlaceholder")} aria-label={t("text")} value={item.text} onChange={(e) => update({ text: e.target.value })} />
        </div>
      )}
    />
  );
}

function GoalsStep({ draft, set }: { draft: Draft; set: SetFn }) {
  const t = useTranslations("iep.create.goals");
  return (
    <RowEditor
      title={t("title")} hint={t("hint")} items={draft.goals}
      blank={{ domain: "", standard: "", text: "", baseline: "", target: "", measure: "" }} onChange={(v) => set("goals", v)}
      render={(item, _i, update) => (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <input className={inputCls} placeholder={t("domain")} aria-label={t("domain")} value={item.domain} onChange={(e) => update({ domain: e.target.value })} />
            <input className={inputCls} placeholder={t("standard")} aria-label={t("standard")} value={item.standard} onChange={(e) => update({ standard: e.target.value })} />
          </div>
          <textarea rows={2} className={inputCls} placeholder={t("textPlaceholder", { date: "May 2027" })} aria-label={t("text")} value={item.text} onChange={(e) => update({ text: e.target.value })} />
          <div className="flex gap-2">
            <input className={inputCls} placeholder={t("baseline")} aria-label={t("baseline")} value={item.baseline} onChange={(e) => update({ baseline: e.target.value })} />
            <input className={inputCls} placeholder={t("target")} aria-label={t("target")} value={item.target} onChange={(e) => update({ target: e.target.value })} />
            <input className={inputCls} placeholder={t("measure")} aria-label={t("measure")} value={item.measure} onChange={(e) => update({ measure: e.target.value })} />
          </div>
        </div>
      )}
    />
  );
}

function AccomStep({ draft, set }: { draft: Draft; set: SetFn }) {
  const t = useTranslations("iep.create.accom");
  const blank: Draft["accommodations"][number] = { name: "", detail: "", kind: "accommodation" };
  return (
    <RowEditor
      title={t("title")} hint={t("hint")} items={draft.accommodations}
      blank={blank} onChange={(v) => set("accommodations", v)}
      render={(item, _i, update) => (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <input className={inputCls} placeholder={t("name")} aria-label={t("name")} value={item.name} onChange={(e) => update({ name: e.target.value })} />
            <select className={inputCls} aria-label={t("kind")} value={item.kind} onChange={(e) => update({ kind: e.target.value as "accommodation" | "modification" })}>
              <option value="accommodation">{t("kindAccommodation")}</option>
              <option value="modification">{t("kindModification")}</option>
            </select>
          </div>
          <input className={inputCls} placeholder={t("detail")} aria-label={t("detail")} value={item.detail} onChange={(e) => update({ detail: e.target.value })} />
        </div>
      )}
    />
  );
}

function ServicesStep({ draft, set }: { draft: Draft; set: SetFn }) {
  const t = useTranslations("iep.create.services");
  return (
    <RowEditor
      title={t("title")} hint={t("hint")} items={draft.services}
      blank={{ name: "", freq: "", setting: "", providerName: "", minutesPerWeek: "" }} onChange={(v) => set("services", v)}
      render={(item, _i, update) => (
        <div className="flex flex-col gap-2">
          <input className={inputCls} placeholder={t("name")} aria-label={t("name")} value={item.name} onChange={(e) => update({ name: e.target.value })} />
          <div className="flex gap-2">
            <input className={inputCls} placeholder={t("freq")} aria-label={t("freq")} value={item.freq} onChange={(e) => update({ freq: e.target.value })} />
            <input className={inputCls} placeholder={t("setting")} aria-label={t("setting")} value={item.setting} onChange={(e) => update({ setting: e.target.value })} />
          </div>
          <div className="flex gap-2">
            <input className={inputCls} placeholder={t("provider")} aria-label={t("provider")} value={item.providerName} onChange={(e) => update({ providerName: e.target.value })} />
            <input type="number" min={0} className={inputCls} placeholder={t("minutes")} aria-label={t("minutes")} value={item.minutesPerWeek} onChange={(e) => update({ minutesPerWeek: e.target.value })} />
          </div>
        </div>
      )}
    />
  );
}

function StaffStep({ draft, set, people }: { draft: Draft; set: SetFn; people: ReturnType<typeof useResult<IepPerson[]>> }) {
  const t = useTranslations("iep.create.staff");
  const tc = useTranslations("common");
  const opts = people.status === "success" ? people.data! : [];
  return (
    <div>
      <h2 className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
      <p className="mb-3 text-[13px] text-muted">{t("hint")}</p>
      {people.status === "loading" && <Loading label={tc("states.loading")} />}
      {people.status === "error" && <ErrorState title={tc("states.errorTitle")} onRetry={people.reload} retryLabel={tc("actions.tryAgain")} />}
      {people.status === "success" && (opts.length === 0 ? <p className="text-[13px] text-muted">{t("empty")}</p> : (
        <>
          <div className="flex flex-col gap-3">
            {draft.signers.map((sg, i) => (
              <div key={i} className="rounded-[13px] border border-default p-3.5">
                <div className="flex gap-2">
                  <select className={inputCls} aria-label={t("title")} value={sg.personId} onChange={(e) => set("signers", draft.signers.map((s, j) => (j === i ? { ...s, personId: e.target.value } : s)))}>
                    <option value="">—</option>
                    {opts.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}
                  </select>
                  <input className={inputCls} placeholder={t("role")} aria-label={t("role")} value={sg.role} onChange={(e) => set("signers", draft.signers.map((s, j) => (j === i ? { ...s, role: e.target.value } : s)))} />
                </div>
                <label className="mt-2 flex items-center gap-2 text-[12.5px] font-bold text-muted">
                  <input type="checkbox" checked={sg.required} onChange={(e) => set("signers", draft.signers.map((s, j) => (j === i ? { ...s, required: e.target.checked } : s)))} /> {t("required")}
                </label>
                <button type="button" onClick={() => set("signers", draft.signers.filter((_, j) => j !== i))} className="mt-2 inline-flex items-center gap-1 text-[12px] font-extrabold text-[#B91C1C] hover:underline">
                  <Trash2 className="size-3.5" aria-hidden /> {t("remove")}
                </button>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => set("signers", [...draft.signers, { personId: "", role: "", required: true }])} className="mt-3 inline-flex items-center gap-1.5 rounded-[11px] border-[1.5px] border-[#DDD6FE] bg-card px-4 py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5">
            <Plus className="size-4" aria-hidden /> {t("add")}
          </button>
        </>
      ))}
    </div>
  );
}

function DatesStep({ draft, set }: { draft: Draft; set: SetFn }) {
  const t = useTranslations("iep.create.dates");
  return (
    <div>
      <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("title")}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("eligibilityPrimary")}><input className={inputCls} value={draft.eligibilityPrimary} onChange={(e) => set("eligibilityPrimary", e.target.value)} /></Field>
        <Field label={t("eligibilitySecondary")}><input className={inputCls} value={draft.eligibilitySecondary} onChange={(e) => set("eligibilitySecondary", e.target.value)} /></Field>
        <Field label={t("schoolYear")}><input className={inputCls} value={draft.schoolYear} onChange={(e) => set("schoolYear", e.target.value)} /></Field>
        <Field label={t("reviewDate")}><input type="date" className={inputCls} value={draft.reviewDate} onChange={(e) => set("reviewDate", e.target.value)} /></Field>
        <Field label={t("reevalDue")}><input className={inputCls} value={draft.reevalDue} onChange={(e) => set("reevalDue", e.target.value)} /></Field>
        <Field label={t("signLangs")}><input className={inputCls} value={draft.signLangs} onChange={(e) => set("signLangs", e.target.value)} /></Field>
      </div>
    </div>
  );
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-[12px] font-bold text-muted-faint">{label}</span>{children}</label>;
}

function ReviewStep({ draft, learner }: { draft: Draft; learner?: AuthorableLearner }) {
  const t = useTranslations("iep.create.review");
  return (
    <div>
      <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("title")}</h2>
      <dl className="flex flex-col gap-2 text-[13.5px]">
        <div className="flex justify-between"><dt className="text-muted">{t("learner")}</dt><dd className="font-bold text-ink">{learner?.name ?? draft.learnerId}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">{t("eligibility")}</dt><dd className="font-bold text-ink">{draft.eligibilityPrimary || "—"}</dd></div>
      </dl>
      <p className="mt-3 text-[13px] text-muted">
        {t("counts", { levels: draft.presentLevels.filter((p) => p.text.trim()).length, goals: draft.goals.filter((g) => g.text.trim()).length, accom: draft.accommodations.filter((a) => a.name.trim()).length, services: draft.services.filter((s) => s.name.trim()).length, signers: draft.signers.filter((s) => s.personId).length })}
      </p>
      <p className="mt-3 rounded-[11px] bg-[#FEF7E6] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#8A6A2C]">{t("note")}</p>
    </div>
  );
}

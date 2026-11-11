"use client";

/**
 * `/teacher/implementation/[learnerId]` — Surface F2, one learner's
 * active-version implementation view in THIS teacher's class context
 * (design handoff 2026-09; red-team P0-05 / P0-08).
 *
 * Reads `getTeacherImplementationLearner` (iep-svc teacher projection):
 * accommodation instruction cards, the measures assigned to this teacher,
 * their own responsibilities and blockers, the case-manager contact and the
 * next meeting time. The server pins the exact active version; if a newer
 * version activates or the roster relationship ends, the read flips to the
 * superseded / denied state on the next fetch.
 *
 * Controls (all server-authorized, all idempotent):
 *   - "Acknowledge received": one tap per pending assignment, receipt-not-
 *     consent copy verbatim, receipt rendered from the response.
 *   - Observation quick entry: date/setting prefilled, value first, notes
 *     optional; an unsent entry is shown as a local draft with retry (never
 *     silently dropped); corrections are append-only server-side.
 *   - "I can't implement this": reason / urgency / context / mitigation →
 *     case manager notified, receipt shown, plan never paused.
 * There are NO authoring, transition, approval, signing or activation
 * affordances on this surface.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  acknowledgeResponsibility,
  createObservation,
  getTeacherImplementationLearner,
  isCanonicalNotEnabled,
  raiseImplementationBlocker,
  type AssignedMeasureWire,
  type RaiseBlockerInput,
  type ResponsibilityWire,
  type TeacherLearnerImplementationWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { ReceiptChip } from "@/components/iep-canonical/ReceiptChip";
import { Freshness } from "@/components/iep-canonical/Freshness";
import { HomeSkeleton } from "../StaffHomeChrome";
import { LearnerSupportCasesCard } from "@/components/shared/LearnerSupportCasesCard";

const DENIED_CODES = new Set(["IEP_CAPABILITY_REQUIRED", "IEP_SUPPORT_REASON_REQUIRED", "FORBIDDEN", "SVC_403"]);

export function TeacherLearnerImplementation({ learnerId }: { learnerId: string }) {
  const t = useTranslations("staffIep.implement.learner");
  const tName = useTranslations("iep.canonical");
  const r = useResult(() => getTeacherImplementationLearner(learnerId), [learnerId]);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setFetchedAt(Date.now());
  }, [r.status, r.data]);

  if (r.status === "loading") {
    return (
      <div className="mx-auto max-w-[960px] p-5">
        <HomeSkeleton />
      </div>
    );
  }
  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) return <div className="mx-auto max-w-[960px] p-5"><NotEnabledState backHref="/teacher/implementation" /></div>;
    if (r.error && DENIED_CODES.has(r.error.code)) {
      return (
        <div className="mx-auto max-w-md py-10">
          <PermissionDenied title={t("revokedTitle")} body={t("revokedBody")} actionLabel={t("backToInbox")} actionHref="/teacher/implementation" />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-lg p-5">
        <ErrorState title={t("loadErrorTitle")} onRetry={r.reload} />
      </div>
    );
  }

  const data = r.data!;
  const name = data.learnerName ?? tName("nameUnavailable");
  if (data.state !== "active" || !data.activeVersion) {
    return (
      <div className="mx-auto flex max-w-[960px] flex-col gap-4 p-5">
        <h1 className="font-heading text-xl font-bold text-ink">{name}</h1>
        <EmptyState title={t("noActiveTitle")} body={t("noActiveBody")} />
        <Link href="/teacher/implementation" className="text-xs font-extrabold text-primary underline underline-offset-2">{t("backToInbox")}</Link>
        <LearnerSupportCasesCard learnerId={learnerId} />
      </div>
    );
  }

  return <ActiveLearnerView data={data} learnerId={learnerId} name={name} fetchedAt={fetchedAt} onRefresh={r.reload} />;
}

function ActiveLearnerView({
  data,
  learnerId,
  name,
  fetchedAt,
  onRefresh,
}: {
  data: TeacherLearnerImplementationWire;
  learnerId: string;
  name: string;
  fetchedAt: number | null;
  onRefresh: () => void;
}) {
  const t = useTranslations("staffIep.implement.learner");
  const version = data.activeVersion!;
  const responsibilities = data.responsibilities ?? [];
  const pending = responsibilities.filter((x) => !x.acknowledgedAt && x.state !== "superseded" && x.state !== "reassigned");
  const accommodations = data.accommodations ?? [];
  const measures = data.measures ?? [];

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-5 p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">{name}</h1>
          <p className="text-sm font-semibold text-muted-strong">
            {t("versionLine", { version: version.versionNumber, date: version.effectiveStart ? new Date(version.effectiveStart).toLocaleDateString() : "—" })}
            {data.caseManager ? ` · ${t("caseManager", { name: data.caseManager.name ?? data.caseManager.personId.slice(0, 8) })}` : ""}
          </p>
          <p className="mt-0.5 font-mono text-xs text-muted">sha256 · {version.contentHash8}</p>
        </div>
        <Freshness fetchedAt={fetchedAt} onRefresh={onRefresh} />
      </header>

      <LearnerSupportCasesCard learnerId={learnerId} />
      <AcknowledgeBar pending={pending} onDone={onRefresh} />

      <section aria-labelledby="impl-accommodations" className="flex flex-col gap-2.5">
        <h2 id="impl-accommodations" className="text-sm font-extrabold text-ink">{t("accommodationsHeading")}</h2>
        {accommodations.length === 0 ? (
          <EmptyState variant="compact" title={t("noAccommodationsTitle")} body={t("noAccommodationsBody")} />
        ) : (
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {accommodations.map((a) => (
              <li key={a.id} className="rounded-lg border border-default bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-extrabold text-ink">{a.name}</div>
                  {a.responsibilityId ? (
                    <span className={a.acknowledgedAt ? "rounded-pill bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-700" : "rounded-pill bg-amber-50 px-2 py-0.5 text-xs font-extrabold text-amber-800"}>
                      {a.acknowledgedAt ? t("acknowledgedOn", { date: new Date(a.acknowledgedAt).toLocaleDateString() }) : t("awaitingAck")}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-2">{a.description}</p>
                <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5 text-xs">
                  {a.frequency ? (<><dt className="font-bold text-muted">{t("frequency")}</dt><dd className="text-ink-2">{a.frequency}</dd></>) : null}
                  {a.settings.length > 0 ? (<><dt className="font-bold text-muted">{t("settings")}</dt><dd className="text-ink-2">{a.settings.join(", ")}</dd></>) : null}
                  {a.contexts.length > 0 ? (<><dt className="font-bold text-muted">{t("contexts")}</dt><dd className="text-ink-2">{a.contexts.join(", ")}</dd></>) : null}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="impl-measures" className="flex flex-col gap-2.5">
        <h2 id="impl-measures" className="text-sm font-extrabold text-ink">{t("measuresHeading")}</h2>
        {measures.length === 0 ? (
          <EmptyState variant="compact" title={t("noMeasuresTitle")} body={t("noMeasuresBody")} />
        ) : (
          <ul className="flex flex-col gap-2">
            {measures.map((m) => (
              <MeasureCard key={m.goalId} measure={m} learnerId={learnerId} onRecorded={onRefresh} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="impl-blocker" className="flex flex-col gap-2.5">
        <h2 id="impl-blocker" className="text-sm font-extrabold text-ink">{t("blockerHeading")}</h2>
        <p className="text-xs text-muted-strong">{t("blockerIntro")}</p>
        {responsibilities.length === 0 ? (
          <p className="text-xs text-muted">{t("blockerNoDuties")}</p>
        ) : (
          <BlockerEscalationForm responsibilities={responsibilities} caseManagerName={data.caseManager?.name ?? null} onRaised={onRefresh} />
        )}
        {(data.blockers ?? []).length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {data.blockers!.map((b) => (
              <li key={b.id} className="rounded-lg border border-default bg-surface px-3 py-2 text-xs">
                <span className="font-extrabold text-ink">{t(`blockerState.${b.state}` as "blockerState.open")}</span>
                {" · "}
                <span className="font-mono text-xs text-muted">{b.id.slice(0, 8)}</span>
                {b.response ? <p className="mt-1 text-ink-2">{b.response}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-xs text-muted-strong">
        <Link href="/teacher/implementation" className="font-extrabold text-primary underline underline-offset-2">{t("backToInbox")}</Link>
      </p>
    </div>
  );
}

/* ------------------------------ Acknowledge ------------------------------ */

function AcknowledgeBar({ pending, onDone }: { pending: ResponsibilityWire[]; onDone: () => void }) {
  const t = useTranslations("staffIep.implement.learner.acknowledge");
  const errorText = useErrorText();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [receipts, setReceipts] = React.useState<{ id: string; at: string | null }[]>([]);

  if (pending.length === 0 && receipts.length === 0) return null;

  const acknowledgeAll = async () => {
    setBusy(true);
    setError(null);
    const done: { id: string; at: string | null }[] = [];
    for (const r of pending) {
      const res = await acknowledgeResponsibility(r.id);
      if (res.status === "success" && res.data) {
        done.push({ id: res.data.receipt.id, at: res.data.receipt.acknowledgedAt ?? res.data.receipt.at });
      } else {
        setError(errorText(res.error, t("failed")));
        break;
      }
    }
    setReceipts((prev) => [...prev, ...done]);
    setBusy(false);
    if (done.length === pending.length) onDone();
  };

  return (
    <section aria-labelledby="impl-ack" className="rounded-lg border border-amber-200 bg-amber-50 p-4">
      <h2 id="impl-ack" className="text-sm font-extrabold text-amber-900">
        {pending.length > 0 ? t("heading", { count: pending.length }) : t("headingDone")}
      </h2>
      <p className="mt-1 text-xs text-amber-900">{t("statement")}</p>
      {pending.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1 text-xs text-amber-950">
          {pending.map((r) => (
            <li key={r.id}>
              • {r.subjectSummary}
              {r.classContext ? <span className="text-amber-800"> — {r.classContext}</span> : null}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-2 text-xs font-bold text-red-700">{error}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {pending.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void acknowledgeAll()}
            className="inline-flex min-h-[44px] items-center justify-center rounded-pill bg-primary px-5 text-sm font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
          >
            {busy ? t("working") : t("cta")}
          </button>
        )}
        {receipts.map((rc) => (
          <ReceiptChip key={rc.id} id={rc.id} at={rc.at} label={t("receiptLabel")} />
        ))}
      </div>
    </section>
  );
}

/* --------------------------- Observation entry --------------------------- */

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}
function nowIsoTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const SETTINGS = ["classroom", "small_group", "testing", "other"] as const;

interface DraftObservation {
  goalId: string;
  measurementPlanId: string;
  date: string;
  time: string;
  setting: string;
  value: string;
  /** Collected from the teacher — never defaulted: independent and supported evidence are never merged. */
  channel: "" | "independent" | "supported";
  quality: "" | "high" | "medium" | "low";
  instrument: string;
  support: string;
  sourceEventId: string;
}

const CHANNELS = ["independent", "supported"] as const;
const QUALITIES = ["high", "medium", "low"] as const;

function MeasureCard({ measure, learnerId, onRecorded }: { measure: AssignedMeasureWire; learnerId: string; onRecorded: () => void }) {
  const t = useTranslations("staffIep.implement.learner.observation");
  const errorText = useErrorText();
  const tMeasure = useTranslations("staffIep.implement.learner");
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<DraftObservation | null>(null);
  const [sending, setSending] = React.useState(false);
  const [unsent, setUnsent] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<{ id: string; at: string } | null>(null);
  const [review, setReview] = React.useState<string | null>(null);
  const valueRef = React.useRef<HTMLInputElement | null>(null);

  const start = () => {
    setDraft({
      goalId: measure.goalId,
      measurementPlanId: measure.measurementPlan?.id ?? "",
      date: todayIsoDate(),
      time: nowIsoTime(),
      setting: "classroom",
      value: "",
      channel: "",
      quality: "",
      instrument: measure.measurementPlan ? `plan-v${measure.measurementPlan.planVersion}` : "",
      support: "",
      // A stable client key per entry: a retry of the SAME draft re-sends
      // the same sourceEventId, so the server dedupes instead of duplicating.
      sourceEventId: `teacher-obs-${learnerId}-${measure.goalId}-${Date.now()}`,
    });
    setReceipt(null);
    setReview(null);
    setUnsent(null);
    setOpen(true);
    setTimeout(() => valueRef.current?.focus(), 0);
  };

  const save = async () => {
    if (!draft) return;
    const raw = Number(draft.value);
    if (!Number.isFinite(raw)) {
      setUnsent(t("invalidValue"));
      return;
    }
    if (!draft.channel) { setUnsent(t("chooseChannel")); return; }
    if (!draft.quality) { setUnsent(t("chooseQuality")); return; }
    if (draft.instrument.trim() === "") { setUnsent(t("instrumentRequired")); return; }
    if (draft.channel === "supported" && draft.support.trim() === "") { setUnsent(t("supportRequired")); return; }
    setSending(true);
    setUnsent(null);
    const observedAt = new Date(`${draft.date}T${draft.time}:00`).toISOString();
    const res = await createObservation({
      learnerId,
      goalId: draft.goalId,
      measurementPlanId: draft.measurementPlanId || undefined,
      sourceKind: "probe",
      instrument: draft.instrument.trim(),
      observerRole: "classroom_teacher",
      setting: draft.setting,
      channel: draft.channel,
      value: { raw },
      quality: draft.quality,
      observedAt,
      sourceEventId: draft.sourceEventId,
      ...(draft.support.trim() ? { supportDetail: draft.support.trim() } : {}),
    } as never);
    setSending(false);
    if (res.status === "success" && res.data) {
      const obs = res.data.observations?.[0];
      // Only a persisted observation id is a receipt; unlinked evidence is
      // held for review and says so instead of claiming it was recorded.
      if (obs?.id) setReceipt({ id: obs.id, at: observedAt });
      else setReview(t("reviewRequired"));
      setOpen(false);
      setDraft(null);
      onRecorded();
      return;
    }
    // Draft/offline honesty: the entry stays on this device and says so.
    setUnsent(errorText(res.error, t("notSent")));
  };

  return (
    <li className="rounded-lg border border-default bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-extrabold text-ink">{measure.statement}</div>
          <div className="mt-0.5 text-xs text-muted">
            {measure.measurementPlan
              ? tMeasure("measureMeta", { cadence: `${measure.measurementPlan.cadencePerPeriod}×/${measure.measurementPlan.cadencePeriod}`, version: measure.measurementPlan.planVersion, unit: measure.measurementPlan.unit })
              : tMeasure("measureNoPlan")}
          </div>
          {measure.lastObservationByMe ? (
            <div className="mt-0.5 text-xs text-ink-2">
              {tMeasure("lastByMe", { value: measure.lastObservationByMe.valueRaw, date: new Date(measure.lastObservationByMe.observedAt).toLocaleDateString() })}
              {measure.lastObservationByMe.corrected ? ` · ${tMeasure("corrected")}` : ""}
            </div>
          ) : (
            <div className="mt-0.5 text-xs text-muted">{tMeasure("noneByMe")}</div>
          )}
        </div>
        {!open && (
          <button
            type="button"
            onClick={start}
            className="inline-flex min-h-[44px] items-center rounded-pill bg-primary px-4 text-xs font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("cta")}
          </button>
        )}
      </div>

      {receipt && <div className="mt-2"><ReceiptChip id={receipt.id} at={receipt.at} label={t("receiptLabel")} /></div>}
      {review && <p role="status" className="mt-2 text-xs font-bold text-amber-800">{review}</p>}

      {open && draft && (
        <form
          className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-default bg-surface p-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          aria-label={t("formLabel")}
        >
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("date")}
            <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("time")}
            <input type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("setting")}
            <select value={draft.setting} onChange={(e) => setDraft({ ...draft, setting: e.target.value })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              {SETTINGS.map((s) => (
                <option key={s} value={s}>{t(`settings.${s}`)}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("value", { unit: measure.measurementPlan?.unit ?? "" })}
            <input
              ref={valueRef}
              type="number"
              inputMode="decimal"
              step="any"
              required
              value={draft.value}
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              className="min-h-[44px] rounded-input border border-default px-3 text-base font-bold text-ink"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("channelLabel")}
            <select required value={draft.channel} onChange={(e) => setDraft({ ...draft, channel: e.target.value as DraftObservation["channel"] })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              <option value="">{t("chooseChannel")}</option>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>{t(`channel_${c}`)}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("qualityLabel")}
            <select required value={draft.quality} onChange={(e) => setDraft({ ...draft, quality: e.target.value as DraftObservation["quality"] })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              <option value="">{t("chooseQuality")}</option>
              {QUALITIES.map((q) => (
                <option key={q} value={q}>{t(`quality_${q}`)}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
            {t("instrumentLabel")}
            <input required value={draft.instrument} onChange={(e) => setDraft({ ...draft, instrument: e.target.value })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
            {draft.channel === "supported" ? t("supportLabelRequired") : t("supportLabel")}
            <textarea value={draft.support} required={draft.channel === "supported"} onChange={(e) => setDraft({ ...draft, support: e.target.value })} rows={2} className="rounded-input border border-default px-3 py-2 text-sm text-ink" />
          </label>
          {unsent && (
            <p role="alert" className="text-xs font-bold text-amber-800 sm:col-span-2">{t("draftOnDevice", { reason: unsent })}</p>
          )}
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={sending}
              className="inline-flex min-h-[48px] items-center justify-center rounded-pill bg-primary px-5 text-sm font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
            >
              {sending ? t("sending") : unsent ? t("retry") : t("save")}
            </button>
            <button type="button" onClick={() => { setOpen(false); setDraft(null); setUnsent(null); }} className="inline-flex min-h-[48px] items-center rounded-pill border border-default bg-card px-4 text-sm font-extrabold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {t("cancel")}
            </button>
            <span className="text-xs text-muted">{t("correctionsNote")}</span>
          </div>
        </form>
      )}
    </li>
  );
}

/* --------------------------- Blocker escalation -------------------------- */

const REASON_CODES: RaiseBlockerInput["reasonCode"][] = ["scheduling", "staffing", "materials", "training", "conflict", "safety", "other"];
const URGENCIES: RaiseBlockerInput["urgency"][] = ["today", "this_week", "next_review"];
const CONTEXTS: NonNullable<RaiseBlockerInput["contextCode"]>[] = ["classroom", "testing", "transition", "related_service", "other"];

function BlockerEscalationForm({ responsibilities, caseManagerName, onRaised }: { responsibilities: ResponsibilityWire[]; caseManagerName: string | null; onRaised: () => void }) {
  const t = useTranslations("staffIep.implement.learner.blocker");
  const errorText = useErrorText();
  const live = responsibilities.filter((r) => r.state !== "superseded" && r.state !== "reassigned");
  const [open, setOpen] = React.useState(false);
  const [responsibilityId, setResponsibilityId] = React.useState(live[0]?.id ?? "");
  const [reasonCode, setReasonCode] = React.useState<RaiseBlockerInput["reasonCode"]>("scheduling");
  const [urgency, setUrgency] = React.useState<RaiseBlockerInput["urgency"]>("this_week");
  const [contextCode, setContextCode] = React.useState<NonNullable<RaiseBlockerInput["contextCode"]>>("classroom");
  const [reason, setReason] = React.useState("");
  const [mitigation, setMitigation] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<{ id: string; at: string; statement: string } | null>(null);
  const idemKey = React.useRef<string>(`blk-${Date.now()}`);

  if (live.length === 0) return null;

  const submit = async () => {
    if (!reason.trim()) {
      setError(t("reasonRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    const res = await raiseImplementationBlocker(responsibilityId, {
      reasonCode,
      reason: reason.trim(),
      urgency,
      contextCode,
      ...(mitigation.trim() ? { temporaryMitigation: mitigation.trim() } : {}),
      idempotencyKey: idemKey.current,
    });
    setBusy(false);
    if (res.status === "success" && res.data) {
      setReceipt({ id: res.data.receipt.id, at: res.data.receipt.at, statement: res.data.receipt.statement });
      setOpen(false);
      setReason("");
      setMitigation("");
      idemKey.current = `blk-${Date.now()}`;
      onRaised();
      return;
    }
    setError(errorText(res.error, t("failed")));
  };

  return (
    <div className="flex flex-col gap-2">
      {receipt && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          <p className="font-bold">{caseManagerName ? t("confirmationNamed", { name: caseManagerName }) : receipt.statement}</p>
          <div className="mt-1"><ReceiptChip id={receipt.id} at={receipt.at} label={t("receiptLabel")} /></div>
        </div>
      )}
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-[44px] w-fit items-center rounded-pill border border-red-300 bg-card px-4 text-xs font-extrabold text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("trigger")}
        </button>
      ) : (
        <form
          className="grid grid-cols-1 gap-3 rounded-lg border border-default bg-surface p-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          aria-label={t("formLabel")}
        >
          <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
            {t("which")}
            <select value={responsibilityId} onChange={(e) => setResponsibilityId(e.target.value)} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              {live.map((r) => (
                <option key={r.id} value={r.id}>{r.subjectSummary}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("reasonCode")}
            <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value as RaiseBlockerInput["reasonCode"])} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              {REASON_CODES.map((c) => (<option key={c} value={c}>{t(`reasons.${c}`)}</option>))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("urgency")}
            <select value={urgency} onChange={(e) => setUrgency(e.target.value as RaiseBlockerInput["urgency"])} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              {URGENCIES.map((u) => (<option key={u} value={u}>{t(`urgencies.${u}`)}</option>))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("context")}
            <select value={contextCode} onChange={(e) => setContextCode(e.target.value as NonNullable<RaiseBlockerInput["contextCode"]>)} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              {CONTEXTS.map((c) => (<option key={c} value={c}>{t(`contexts.${c}`)}</option>))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
            {t("reason")}
            <textarea required value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="rounded-input border border-default px-3 py-2 text-sm text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
            {t("mitigation")}
            <textarea value={mitigation} onChange={(e) => setMitigation(e.target.value)} rows={2} className="rounded-input border border-default px-3 py-2 text-sm text-ink" />
          </label>
          {error && <p role="alert" className="text-xs font-bold text-red-700 sm:col-span-2">{error}</p>}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" disabled={busy} className="inline-flex min-h-[48px] items-center justify-center rounded-pill bg-red-700 px-5 text-sm font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70">
              {busy ? t("sending") : t("submit")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="inline-flex min-h-[48px] items-center rounded-pill border border-default bg-card px-4 text-sm font-extrabold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {t("cancel")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

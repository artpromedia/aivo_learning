"use client";

/**
 * Adult oversight panel (Profile Visibility & Recap pack, Prompt 2 §5/§6;
 * P18–P20). Reads the frozen `adult-oversight/1` read model and renders it
 * in plain language for parents, teachers and care-team adults.
 *
 * Honesty rules this surface keeps:
 *  - Every state the server distinguishes stays distinguishable here: no
 *    data yet, too little evidence, partial, stale, unavailable support,
 *    temporarily unavailable (with retry) and not permitted. A failed read
 *    is never drawn as zero progress and never makes the panel disappear.
 *  - A support the device REPORTED is labelled as a report; an unavailable
 *    support is an access fact, never a learner weakness.
 *  - The recap is engagement, never learning evidence.
 *  - Actions come from the server (`permitted`, `requiresApproval`); nothing
 *    here edits a profile or a school objective.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type {
  LearnerOversight,
  OversightAction,
  OversightDataState,
  OversightGap,
  OversightOutcome,
  OversightSection,
  OversightSubjectCard,
  SubjectOversight,
} from "@aivo/lesson-shell";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { LEARNER_ACCESS_DENIED } from "@/lib/api/wire/transport";
import { getLearnerOversight, getSubjectOversight, oversightActionHref, runOversightAction } from "@/lib/api/profile-visibility";

type Reason = Exclude<OversightOutcome, "ok">;

const TONE: Record<OversightDataState, string> = {
  live: "bg-emerald-50 text-emerald-800 border-emerald-200",
  partial: "bg-amber-50 text-amber-800 border-amber-200",
  stale: "bg-amber-50 text-amber-800 border-amber-200",
  degraded: "bg-orange-50 text-orange-800 border-orange-200",
  unavailable: "bg-slate-100 text-slate-700 border-slate-200",
  unsupported: "bg-slate-100 text-slate-700 border-slate-200",
  "not-enough-evidence": "bg-sky-50 text-sky-800 border-sky-200",
  "not-run": "bg-slate-50 text-slate-700 border-slate-200",
};

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Map a failed fetch to the oversight vocabulary: refusal ≠ outage ≠ empty. */
export function failureReason(result: Result<unknown>): Reason {
  const code = result.status === "error" ? result.error?.code ?? "" : "";
  if (code === "SVC_403" || code === "SVC_401" || code === LEARNER_ACCESS_DENIED || code === "access_revoked" || code === "relationship_not_found" || code === "learner_not_permitted") {
    return "unauthorized";
  }
  return "service_unavailable";
}

export function StateChip({ state, reason }: { state: OversightDataState; reason?: Reason }) {
  const t = useTranslations("oversight.state");
  return (
    <span
      data-testid="oversight-state-chip"
      data-state={reason ?? "ok"}
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold ${TONE[state]}`}
    >
      {t(reason ?? "ok")}
    </span>
  );
}

/** A section that is not `ok` explains itself instead of rendering empty. */
function SectionStatus({ section, onRetry }: { section: OversightSection<unknown>; onRetry?: () => void }) {
  const t = useTranslations("oversight");
  if (!section.reason) return null;
  return (
    <div role="status" className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
      <StateChip state={section.state} reason={section.reason} />
      <span>{t(`stateHelp.${section.reason}`)}</span>
      {section.reason === "service_unavailable" && onRetry && (
        <button type="button" onClick={onRetry} className="min-h-11 rounded-lg px-2 font-extrabold text-primary underline">
          {t("retry")}
        </button>
      )}
    </div>
  );
}

type ActionResult = "opened" | "merged" | "unavailable" | "stale" | "ownPath" | "done" | "failed";
type ActionState = "idle" | "sending" | ActionResult;

function refusalCode(details: unknown): string | null {
  if (!details || typeof details !== "object") return null;
  const d = details as { code?: unknown; error?: unknown };
  if (typeof d.code === "string") return d.code;
  if (typeof d.error === "string") return d.error;
  const inner = d.error as { code?: unknown } | null;
  return inner && typeof inner === "object" && typeof inner.code === "string" ? inner.code : null;
}

function ActionButton({ action, gapId, onDone }: { action: OversightAction; gapId?: string; onDone: () => void }) {
  const t = useTranslations("oversight");
  const [state, setState] = React.useState<ActionState>("idle");
  if (!action.permitted) {
    return (
      <p className="text-[12px] text-muted" data-testid="oversight-action-not-permitted" data-action={action.action}>
        {t(`action.${action.action}`)} · {t(`actionOwner.${action.owner}`)}
      </p>
    );
  }
  const body = action.body ?? (gapId ? { gapId } : undefined);
  // Only POSTs the server fully specified (route + body) are one-tap; anything
  // needing more input lives on its own page and is listed, never faked.
  if (action.method !== "POST" || !oversightActionHref(action.route) || !body) {
    return (
      <p className="text-[12px] text-muted" data-testid="oversight-action-elsewhere" data-action={action.action}>
        {t(`action.${action.action}`)}
      </p>
    );
  }
  if (state !== "idle" && state !== "sending") {
    const shownResult: ActionResult = state;
    return (
      <p role="status" className="text-[12.5px] font-bold text-ink-2" data-testid="oversight-action-result" data-result={shownResult}>
        {t(`actionResult.${shownResult}`)}
      </p>
    );
  }
  return (
    <button
      type="button"
      disabled={state === "sending"}
      data-testid="oversight-action"
      data-action={action.action}
      onClick={async () => {
        setState("sending");
        const res = await runOversightAction({ ...action, body });
        if (res.status === "success" && res.data) {
          const st = res.data.status;
          setState(st === "opened" || st === "merged" || st === "unavailable" ? st : "done");
          onDone();
          return;
        }
        const details = res.status === "error" ? res.error?.details : undefined;
        const code = refusalCode(details);
        if ((details as { status?: unknown } | undefined)?.status === "unavailable") setState("unavailable");
        else if (code === "gap_not_open") {
          setState("stale");
          onDone();
        } else if (code === "gap_has_own_review_path") setState("ownPath");
        else setState("failed");
      }}
      className="min-h-11 rounded-xl border border-default bg-card px-3 text-[12.5px] font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {state === "sending" ? t("sending") : t(`action.${action.action}`)}
      {action.requiresApproval && <span className="ml-1 font-semibold text-muted">· {t("needsApproval")}</span>}
    </button>
  );
}

function GapRow({ gap, onDone }: { gap: OversightGap; onDone: () => void }) {
  const t = useTranslations("oversight");
  return (
    <li className="rounded-xl border border-orange-200 bg-orange-50/50 p-3" data-testid="oversight-gap" data-kind={gap.kind}>
      <div className="text-[13px] font-extrabold text-ink">{t(`gap.${gap.kind}`)}</div>
      {gap.since && <div className="text-[12px] text-muted">{t("since", { date: fmtDate(gap.since) })}</div>}
      <div className="mt-2">
        <ActionButton action={gap.reviewPath} gapId={gap.id} onDone={onDone} />
      </div>
    </li>
  );
}

export function SubjectOversightDetail({ learnerId, tutorSlug }: { learnerId: string; tutorSlug: string }) {
  const t = useTranslations("oversight");
  const res = useResult(() => getSubjectOversight(learnerId, tutorSlug), [learnerId, tutorSlug]);
  if (res.status === "loading") return <p className="text-[12.5px] text-muted">{t("loading")}</p>;
  if (res.status !== "success" || !res.data) {
    const reason = failureReason(res);
    return <SectionStatus section={{ state: "unavailable", data: null, reason }} onRetry={res.reload} />;
  }
  const s: SubjectOversight = res.data;
  const objective = s.objective.data;
  const supports = s.supports.data;
  const evidence = s.evidence.data;
  const adaptation = s.adaptation.data;
  const gaps = s.gaps.data ?? [];
  const recap = s.recap.data;
  const h = "text-[12px] font-extrabold uppercase tracking-wide text-muted";
  return (
    <div className="mt-3 space-y-4" data-testid="oversight-subject-detail">
      <section aria-labelledby={`ov-obj-${tutorSlug}`}>
        <h4 id={`ov-obj-${tutorSlug}`} className={h}>{t("objectiveHeading")}</h4>
        <SectionStatus section={s.objective} onRetry={res.reload} />
        {objective && (
          <div className="mt-1 text-[13.5px] text-ink">
            <p className="font-bold">{objective.objectiveText ?? t("objectiveUnknown")}</p>
            {objective.contentServed?.lessonTitle && (
              <p className="text-[12.5px] text-muted">{t("contentServed", { title: objective.contentServed.lessonTitle })}</p>
            )}
            {objective.bridge.active && <p className="mt-1 text-[12.5px] font-bold text-sky-800">{t("bridgeActive")}</p>}
            {objective.teacherPin && <p className="text-[12.5px] text-muted">{t("teacherPinned")}</p>}
          </div>
        )}
      </section>

      <section aria-labelledby={`ov-sup-${tutorSlug}`}>
        <h4 id={`ov-sup-${tutorSlug}`} className={h}>{t("supportsHeading")}</h4>
        <SectionStatus section={s.supports} onRetry={res.reload} />
        {supports && (
          <>
            <p className="mt-1 text-[12.5px] text-muted" data-testid="oversight-profile-status" data-status={supports.profileStatus}>
              {t(`profileStatus.${supports.profileStatus}`, { version: supports.profileVersion ?? 0 })}
            </p>
            {supports.pendingRevision && <p className="text-[12.5px] font-bold text-amber-800">{t("pendingRevision")}</p>}
            {supports.items.length === 0 ? (
              <p className="text-[12.5px] text-muted">{t("noSupports")}</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {supports.items.map((item) => (
                  <li key={item.key} className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]" data-testid="oversight-support" data-outcome={item.outcome}>
                    <span className="font-bold text-ink">
                      {item.label}
                      <span className="ml-1.5 font-semibold text-muted">· {t(`level.${item.level}`)}</span>
                    </span>
                    <span className="text-[12.5px] text-ink-2">
                      {t(`outcome.${item.outcome}`)}
                      {item.equivalent ? ` — ${item.equivalent}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {supports.unmappedRequired.length > 0 && <p className="mt-1 text-[12.5px] font-bold text-orange-800">{t("unmappedRequired")}</p>}
          </>
        )}
      </section>

      <section aria-labelledby={`ov-ev-${tutorSlug}`}>
        <h4 id={`ov-ev-${tutorSlug}`} className={h}>{t("evidenceHeading")}</h4>
        <SectionStatus section={s.evidence} onRetry={res.reload} />
        {evidence && (
          <div className="mt-1 space-y-1 text-[13px] text-ink">
            <p>{t("independentCount", { count: evidence.counts.independent })}</p>
            <p>{t("helpedCount", { count: evidence.counts.guided + evidence.counts.supported })}</p>
            {evidence.counts.accessBarrier > 0 && <p className="text-muted">{t("accessBarrierCount", { count: evidence.counts.accessBarrier })}</p>}
            <p className="text-[12.5px] text-muted">
              {t(`confidence.${evidence.confidence}`)} · {t(`freshness.${evidence.freshness}`)}
              {evidence.lastEvidenceAt ? ` · ${t("lastSeen", { date: fmtDate(evidence.lastEvidenceAt) })}` : ""}
            </p>
          </div>
        )}
      </section>

      <section aria-labelledby={`ov-ad-${tutorSlug}`}>
        <h4 id={`ov-ad-${tutorSlug}`} className={h}>{t("adaptationHeading")}</h4>
        <SectionStatus section={s.adaptation} onRetry={res.reload} />
        {adaptation && (
          <div className="mt-1 text-[13px] text-ink">
            {adaptation.reasons.slice(0, 3).map((r, i) => (
              <p key={`${r.decision}-${i}`} className="mb-1">{r.summary}</p>
            ))}
            <p className="font-bold" data-testid="oversight-next" data-kind={adaptation.nextAction.kind}>
              {t(`next.${adaptation.nextAction.kind}`)}
            </p>
          </div>
        )}
      </section>

      {(gaps.length > 0 || s.gaps.reason) && (
        <section aria-labelledby={`ov-gap-${tutorSlug}`}>
          <h4 id={`ov-gap-${tutorSlug}`} className={h}>{t("gapsHeading")}</h4>
          <SectionStatus section={s.gaps} onRetry={res.reload} />
          <ul className="mt-2 space-y-2">
            {gaps.map((g) => <GapRow key={g.id} gap={g} onDone={res.reload} />)}
          </ul>
        </section>
      )}

      {s.actions.length > 0 && (
        <section aria-labelledby={`ov-act-${tutorSlug}`}>
          <h4 id={`ov-act-${tutorSlug}`} className={h}>{t("actionsHeading")}</h4>
          <ul className="mt-1 space-y-2">
            {s.actions.map((a) => (
              <li key={`${a.action}-${a.route}`}><ActionButton action={a} onDone={res.reload} /></li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby={`ov-rc-${tutorSlug}`}>
        <h4 id={`ov-rc-${tutorSlug}`} className={h}>{t("recapHeading")}</h4>
        <p className="text-[12px] text-muted">{t("recapNotEvidence")}</p>
        <SectionStatus section={s.recap} onRetry={res.reload} />
        {recap && recap.items.length > 0 && (
          <ul className="mt-1 space-y-1 text-[13px]">
            {recap.items.slice(0, 4).map((r) => (
              <li key={`${r.lessonSessionId}-${r.kind}`} data-testid="oversight-recap" data-status={r.status}>
                {t(`recapKind.${r.kind}`)} · {t(`recapStatus.${r.status}`)}
                {r.playback.completedAt ? ` · ${t("recapWatched")}` : r.playback.skippedAt ? ` · ${t("recapSkipped")}` : ""}
                {r.language ? ` · ${r.language.toUpperCase()}` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SubjectRow({ card, learnerId }: { card: OversightSubjectCard; learnerId: string }) {
  const t = useTranslations("oversight");
  const [open, setOpen] = React.useState(false);
  const id = `ov-subject-${card.tutorSlug}`;
  return (
    <li className="rounded-[14px] border border-default bg-surface p-4" data-testid="oversight-subject" data-tutor={card.tutorSlug}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13.5px] font-extrabold capitalize text-ink">{card.subject}</span>
        <StateChip state={card.state} reason={card.reason ?? (card.lastActivityAt ? undefined : "no_data")} />
      </div>
      {card.objectiveText && <p className="mt-1 text-[13px] text-ink-2">{card.objectiveText}</p>}
      <p className="mt-1 text-[12px] text-muted">
        {card.lastActivityAt ? t("lastActivity", { date: fmtDate(card.lastActivityAt) }) : t("noActivity")}
        {card.openGaps > 0 ? ` · ${t("openGaps", { count: card.openGaps })}` : ""}
      </p>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="mt-2 min-h-11 rounded-lg px-1 text-[12.5px] font-extrabold text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {open ? t("hideDetails") : t("showDetails")}
      </button>
      {open && <div id={id}><SubjectOversightDetail learnerId={learnerId} tutorSlug={card.tutorSlug} /></div>}
    </li>
  );
}

export function OversightPanel({ learnerId }: { learnerId: string }) {
  const t = useTranslations("oversight");
  const res = useResult(() => getLearnerOversight(learnerId), [learnerId]);
  let body: React.ReactNode;
  if (res.status === "loading") {
    body = <p className="text-[12.5px] text-muted">{t("loading")}</p>;
  } else if (res.status !== "success" || !res.data) {
    body = <SectionStatus section={{ state: "unavailable", data: null, reason: failureReason(res) }} onRetry={res.reload} />;
  } else {
    const o: LearnerOversight = res.data;
    const subjects = o.subjects.data ?? [];
    const corrections = o.corrections.data ?? [];
    body = (
      <>
        <SectionStatus section={o.subjects} onRetry={res.reload} />
        {o.subjects.data && subjects.length === 0 && <p className="text-[13px] text-muted" data-testid="oversight-no-subjects">{t("stateHelp.no_data")}</p>}
        {subjects.length > 0 && (
          <ul className="mt-2 space-y-2.5">
            {subjects.map((c) => <SubjectRow key={c.tutorSlug} card={c} learnerId={learnerId} />)}
          </ul>
        )}
        {corrections.length > 0 && (
          <ul className="mt-3 space-y-1.5" aria-label={t("correctionsHeading")}>
            {corrections.map((c) => (
              <li key={c.incidentId} className="text-[12.5px] text-ink-2" data-testid="oversight-correction" data-status={c.status}>
                <span className="font-bold">{t(`correction.${c.status}`)}</span>
                {c.adultExplanation ? ` — ${c.adultExplanation}` : ""}
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }
  return (
    <section aria-labelledby="oversight-heading" data-testid="oversight-panel" className="rounded-2xl border border-default bg-card p-5 shadow-card">
      <h3 id="oversight-heading" className="font-heading text-[16px] font-bold text-ink">{t("title")}</h3>
      <p className="mt-0.5 text-[12.5px] text-muted">{t("subtitle")}</p>
      <div className="mt-3">{body}</div>
    </section>
  );
}

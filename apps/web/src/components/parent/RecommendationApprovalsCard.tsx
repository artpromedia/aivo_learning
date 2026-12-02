"use client";

/**
 * Parent approval card for recommendation-svc candidates (adaptive-learning
 * loop + tutor-agent proposals). Shows the pending, parent-approval-gated
 * changes for ONE learner — e.g. a delivery-level raise toward/above the
 * enrolled grade, a rebaseline request, or one of the tutor agents' bounded
 * proposals (strategy / preferred surface / self-regulation support) — with
 * the plain-language parentSummary and the from → to change, plus
 * Approve / Amend… / Decline. Design: AIVO Parent Educator Review spec §1.
 *
 * Receipts are honest: after a decision the receipt line renders the audit
 * event name plus the actor/time fields the SERVER response actually carries
 * (decidedRole/decidedAt, stamped from the verified session); when the
 * response omits them the line says what genuinely happened client-side —
 * the decision event, "you", "just now" — and claims nothing more.
 *
 * Quiet-surface contract, refined: in the self-contained PGlite topology
 * (no RECOMMENDATION_SVC_URL) the BFF answers 503 SERVICE_UNCONFIGURED and
 * the card renders NOTHING — the surface simply doesn't exist until the
 * service is wired. An OUTAGE of a configured service is different: the API
 * layer resolves it to RECOMMENDATIONS_UNAVAILABLE and the card renders an
 * honest "can't be reached" state with the reference code — never the
 * empty-state copy, which would claim nothing is waiting.
 *
 * Decide conflicts are typed too: a 409 already_decided / stale_recommendation
 * from accept/amend/decline renders its own inline state (someone decided
 * first / a newer profile exists) instead of the generic failure toast.
 */
import * as React from "react";
import { DifficultyDecisionForm } from "@/components/brain/DifficultyDecisionForm";
import { PlacementInUseNotice } from "@/components/brain/PlacementInUseNotice";
import { useTranslations } from "next-intl";
import { Check, CloudOff, PencilLine, ShieldCheck, X } from "lucide-react";
import type { Result } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { useResult } from "@/lib/api/useResult";
import { useToast } from "@/components/primitives/Toast";
import {
  amendProfileRecommendation,
  decideProfileRecommendation,
  decisionConflict,
  listPendingProfileRecommendations,
  type DecisionConflict,
  type ProfileRecommendation,
} from "@/lib/api/recommendation-approvals";

/**
 * Small uppercase badge per candidate type; unknown types show no badge.
 * The three tutor-agent proposal types mirror tutor-svc write-tools
 * TUTOR_PROPOSABLE_TYPES (enforced again server-side).
 */
const TYPE_KEY: Record<string, string> = {
  delivery_level_change: "typeDeliveryLevelChange",
  rebaseline_request: "typeRebaselineRequest",
  tutor_strategy_change: "typeTutorStrategyChange",
  preferred_surface_change: "typePreferredSurfaceChange",
  self_regulation_support_add: "typeSelfRegulationSupportAdd",
};

/** Confirmation lingers briefly, then the decided card leaves the list. */
const CONFIRMATION_MS = 8000;

type Outcome = "approved" | "declined" | "amended";

/** The audit action recommendation-svc writes for each decision. */
const OUTCOME_EVENT: Record<Outcome, string> = {
  approved: "profile_recommendation_approved",
  declined: "profile_recommendation_declined",
  amended: "profile_recommendation_amended",
};

interface Receipt {
  event: string;
  /** Server decidedRole when the response carried it, else the "you" fallback. */
  actor: string | null;
  /** Server decidedAt when the response carried it, else null → "just now". */
  at: string | null;
}

function renderableValue(v: unknown): v is string | number {
  return typeof v === "string" || typeof v === "number";
}

/** Build the honest receipt from what the server response actually carried. */
function buildReceipt(outcome: Outcome, rec: ProfileRecommendation | null): Receipt {
  return {
    event: OUTCOME_EVENT[outcome],
    actor: typeof rec?.decidedRole === "string" && rec.decidedRole ? rec.decidedRole : null,
    at: typeof rec?.decidedAt === "string" && rec.decidedAt ? rec.decidedAt : null,
  };
}

export function RecommendationApprovalsCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.recommendationApprovals");
  const tc = useTranslations("common");
  const { toast } = useToast();

  // Stay pending until the learner id resolves — never emit /learner/?status=… .
  const recs = useResult<ProfileRecommendation[]>(
    () => listPendingProfileRecommendations(learnerId, true),
    [learnerId],
    { enabled: Boolean(learnerId), identity: learnerId },
  );

  const [decided, setDecided] = React.useState<Record<string, Outcome>>({});
  const [receipts, setReceipts] = React.useState<Record<string, Receipt>>({});
  const [conflicts, setConflicts] = React.useState<Record<string, DecisionConflict>>({});
  const [hidden, setHidden] = React.useState<Set<string>>(new Set());
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [amendingId, setAmendingId] = React.useState<string | null>(null);
  const [amendNote, setAmendNote] = React.useState("");
  const [announcement, setAnnouncement] = React.useState("");
  const timers = React.useRef<number[]>([]);
  React.useEffect(
    () => () => {
      timers.current.forEach((h) => window.clearTimeout(h));
    },
    [],
  );

  const receiptText = (r: Receipt) =>
    t("receipt", {
      event: r.event,
      actor: r.actor ?? t("receiptYou"),
      time: r.at ? new Date(r.at).toLocaleString() : t("receiptJustNow"),
    });

  const settle = (rec: ProfileRecommendation, outcome: Outcome, serverRec: ProfileRecommendation | null) => {
    const receipt = buildReceipt(outcome, serverRec);
    setDecided((prev) => ({ ...prev, [rec.id]: outcome }));
    setReceipts((prev) => ({ ...prev, [rec.id]: receipt }));
    setAnnouncement(
      `${outcome === "approved" ? t("approvedConfirmation") : outcome === "amended" ? t("amendedConfirmation") : t("declinedConfirmation")} ${receiptText(receipt)}`,
    );
    timers.current.push(
      window.setTimeout(() => {
        setHidden((prev) => {
          const next = new Set(prev);
          next.add(rec.id);
          return next;
        });
      }, CONFIRMATION_MS),
    );
  };

  /** Typed 409s render their own inline state; anything else toasts. */
  const settleFailure = (rec: ProfileRecommendation, r: Result<ProfileRecommendation | null>) => {
    const conflict = decisionConflict(r);
    if (conflict) {
      setConflicts((prev) => ({ ...prev, [rec.id]: conflict }));
      setAnnouncement(
        conflict === "already_decided" ? t("conflictAlreadyDecided") : t("conflictStale"),
      );
      return;
    }
    toast(tc("states.errorToast"), { tone: "error" });
  };

  const decide = async (rec: ProfileRecommendation, decision: "accept" | "decline") => {
    setBusyId(rec.id);
    const r = await decideProfileRecommendation(rec.id, decision);
    setBusyId(null);
    if (r.status !== "success") {
      settleFailure(rec, r);
      return;
    }
    settle(rec, decision === "accept" ? "approved" : "declined", r.data ?? null);
  };

  const saveAmend = async (rec: ProfileRecommendation) => {
    const note = amendNote.trim();
    if (!note) return;
    setBusyId(rec.id);
    const r = await amendProfileRecommendation(rec.id, note);
    setBusyId(null);
    if (r.status !== "success") {
      setAmendingId(null);
      setAmendNote("");
      settleFailure(rec, r);
      return;
    }
    setAmendingId(null);
    setAmendNote("");
    settle(rec, "amended", r.data ?? null);
  };

  // Quiet while loading; quiet on SERVICE_UNCONFIGURED (the PGlite topology
  // has no recommendation service — the surface doesn't exist). An OUTAGE
  // (RECOMMENDATIONS_UNAVAILABLE) renders honestly: recommendations exist
  // but can't be reached — never the "nothing is waiting" empty copy.
  if (recs.status === "loading") return null;
  if (recs.status === "error") {
    if (recs.error?.code !== "RECOMMENDATIONS_UNAVAILABLE") return null;
    return (
      <section className="rounded-lg border border-default bg-card p-5 shadow-card">
        <div className="mb-1 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
          <CloudOff className="size-[17px] text-muted-strong" aria-hidden />
          {t("unavailableTitle")}
        </div>
        <p className="text-sm leading-relaxed text-muted">{t("unavailableBody")}</p>
        {recs.error?.ref && (
          <p className="mt-2 font-mono text-xs text-muted-faint">
            {tc("states.errorRef", { ref: recs.error.ref })}
          </p>
        )}
      </section>
    );
  }

  const items = (recs.data ?? []).filter((r) => r.status === "PENDING" && !hidden.has(r.id));

  return (
    <section className="rounded-lg border border-default bg-card p-5 shadow-card">
      <div className="mb-1 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
        <ShieldCheck className="size-[17px] text-primary" aria-hidden />
        {t("title")}
      </div>
      <p className="mb-3 text-xs text-muted-faint">{t("note")}</p>

      {/* Decisions are announced politely for screen readers. */}
      <p aria-live="polite" role="status" className="sr-only">
        {announcement}
      </p>

      {items.length === 0 ? (
        <p className="text-sm text-muted">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((r) => {
            // A typed decide conflict replaces the action row: the decision
            // is no longer this parent's to make here (someone decided
            // first, or a newer profile needs a fresh look after reload).
            const conflict = conflicts[r.id];
            if (conflict) {
              return (
                <li
                  key={r.id}
                  className="flex items-center gap-3 rounded-lg border border-default bg-surface p-4"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700">
                    <X className="size-[16px]" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-ink">{r.title}</div>
                    <div className="text-xs font-bold text-muted-strong" role="status">
                      {conflict === "already_decided"
                        ? t("conflictAlreadyDecided")
                        : t("conflictStale")}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setConflicts({});
                        recs.reload();
                      }}
                      className="mt-1 text-xs font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {tc("actions.tryAgain")}
                    </button>
                  </div>
                </li>
              );
            }

            const outcome = decided[r.id];
            if (outcome) {
              const approvedish = outcome === "approved" || outcome === "amended";
              const receipt = receipts[r.id];
              return (
                <li
                  key={r.id}
                  className="flex items-center gap-3 rounded-lg border border-default bg-surface p-4"
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full",
                      approvedish ? "bg-emerald-500 text-white" : "bg-slate-200 text-muted-strong",
                    )}
                  >
                    {approvedish ? (
                      <Check className="size-[17px]" strokeWidth={3} aria-hidden />
                    ) : (
                      <X className="size-[16px]" aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-ink">{r.title}</div>
                    <div
                      className={cn(
                        "text-xs font-bold",
                        approvedish ? "text-emerald-600" : "text-muted-strong",
                      )}
                    >
                      {outcome === "approved" && t("approvedConfirmation")}
                      {outcome === "amended" && t("amendedConfirmation")}
                      {outcome === "declined" && t("declinedConfirmation")}
                    </div>
                    {receipt && (
                      <div className="mt-0.5 font-mono text-xs text-muted-faint">
                        {receiptText(receipt)}
                      </div>
                    )}
                  </div>
                </li>
              );
            }

            const typeKey = TYPE_KEY[r.type];
            const hasChange = renderableValue(r.currentValue) && renderableValue(r.proposedValue);
            const changeKey = r.type === "delivery_level_change" ? "levelChange" : "proposedChange";
            const busy = busyId === r.id;
            const amending = amendingId === r.id;
            // Decision governance (recommendation-svc migration 0232): on a
            // school_governed row the SERVER refuses a parent decision with a
            // typed 403 — so no decision buttons render, only the honest
            // "your school decides this" state.
            const schoolGoverned = r.decisionScope === "school_governed";
            return (
              <li key={r.id} className="rounded-lg border border-default bg-surface p-4">
                {typeKey && (
                  <span className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                    {t(typeKey)}
                  </span>
                )}
                <div data-testid="recommendation-title" className="text-sm font-extrabold text-ink">{r.title}</div>
                <p className="mt-1 text-sm leading-relaxed text-muted">{r.parentSummary}</p>
                {hasChange && (
                  <div className="mt-2 rounded-md border border-subtle bg-card px-3.5 py-2 text-sm font-extrabold text-primary-dark">
                    {t(changeKey, {
                      from: r.currentValue as string | number,
                      to: r.proposedValue as string | number,
                    })}
                  </div>
                )}
                {/* E2E-11: a placement card states the level in use meanwhile. */}
                <PlacementInUseNotice recommendation={r} />

                {r.difficultyDecision ? (
                  <DifficultyDecisionForm recommendation={r} reload={recs.reload} />
                ) : schoolGoverned ? (
                  <p className="mt-3 rounded-md bg-slate-100 px-3.5 py-2.5 text-xs font-bold text-slate-600">
                    {t("schoolGoverned")}
                  </p>
                ) : amending ? (
                  <form
                    className="mt-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveAmend(r);
                    }}
                  >
                    <label
                      htmlFor={`amend-note-${r.id}`}
                      className="mb-1 block text-xs font-extrabold text-ink-2"
                    >
                      {t("amendLabel")}
                    </label>
                    <textarea
                      id={`amend-note-${r.id}`}
                      required
                      rows={3}
                      value={amendNote}
                      onChange={(e) => setAmendNote(e.target.value)}
                      disabled={busy}
                      placeholder={t("amendHint")}
                      className="w-full rounded-md border border-subtle bg-card px-3.5 py-2.5 text-sm text-ink placeholder:text-muted-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-2.5">
                      <button
                        type="submit"
                        disabled={busy || amendNote.trim().length === 0}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-gradient-primary px-5 py-2.5 text-sm font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                      >
                        <Check className="size-[15px]" strokeWidth={3} aria-hidden /> {t("amendSave")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAmendingId(null);
                          setAmendNote("");
                        }}
                        disabled={busy}
                        className="inline-flex min-h-11 items-center rounded-md px-3.5 py-2.5 text-sm font-extrabold text-muted-strong hover:bg-card disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {tc("actions.cancel")}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void decide(r, "accept")}
                      disabled={busy}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-gradient-primary px-5 py-2.5 text-sm font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      <Check className="size-[15px]" strokeWidth={3} aria-hidden /> {t("approve")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAmendingId(r.id);
                        setAmendNote("");
                      }}
                      disabled={busy}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-subtle bg-card px-3.5 py-2.5 text-sm font-extrabold text-ink-2 hover:bg-primary/5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <PencilLine className="size-[15px]" aria-hidden /> {t("amend")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void decide(r, "decline")}
                      disabled={busy}
                      className="inline-flex min-h-11 items-center rounded-md px-3.5 py-2.5 text-sm font-extrabold text-orange-600 hover:bg-orange-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {t("decline")}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

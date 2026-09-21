"use client";

import * as React from "react";
import { ShieldCheck, AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type {
  SafetyBacklog,
  SafetyDelivery,
  SafetyDeliveryStatus,
  SafetyReview,
  TrustSafetyData,
} from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Pill } from "@/components/iep-canonical/Pill";
import type { StateVisual } from "@/components/iep-canonical/tokens";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";

/**
 * Delivery states an operator must be able to tell apart (D03 §3): glyph +
 * text + color, never color-only. Every key is a real read, not a UI mood —
 * the five lifecycle states come from `safety_notifications.status` (via
 * `SafetyDelivery.status`) and `overdue` is the server's own verdict on
 * `escalation_due_at`. Hexes are the audited AIVO state palette
 * the IEP canonical chips already use; the label is supplied per render from
 * `trust.review.delivery.*` so it is localized.
 */
const DELIVERY_VISUALS: Record<SafetyDeliveryStatus | "overdue", Omit<StateVisual, "label">> = {
  queued: { glyph: "◔", text: "#B45309", bg: "#FEF7E6" },
  accepted: { glyph: "◐", text: "#075985", bg: "#E0F2FE" },
  delivered: { glyph: "✓", text: "#047857", bg: "#ECFDF5" },
  failed: { glyph: "⚠", text: "#B91C1C", bg: "#FEECEB" },
  acknowledged: { glyph: "✓✓", text: "#047857", bg: "#ECFDF5" },
  overdue: { glyph: "◷", text: "#B91C1C", bg: "#FEECEB" },
};

/** `escalationDueAt` (ISO on the wire) as a wall-clock time in the reader's locale. */
function clockTime(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? iso : at.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

/**
 * `SafetyDelivery.overdue` is the server's verdict (escalation_due_at vs the
 * server clock) and is authoritative. The local recompute can only ADD an
 * overdue row that came due since the last poll — it can never clear one, so a
 * browser with a slow or skewed clock cannot hide a live escalation.
 */
function isOverdue(d: SafetyDelivery, now: number): boolean {
  if (d.overdue) return true;
  if (d.status === "acknowledged" || d.acknowledgedAt !== null || d.escalationDueAt === null) return false;
  return Date.parse(d.escalationDueAt) < now;
}

/**
 * Tenant-wide delivery backlog (`TrustSafetyData.safetyDelivery`, computed by
 * safetyDeliveryBacklog from the safety_notifications rows). Queued and
 * provider-accepted are kept visually apart from delivered — neither is
 * evidence that an adult has the message.
 */
function BacklogStrip({ backlog }: { backlog: SafetyBacklog }) {
  const t = useTranslations("trust");
  const cells: Array<[SafetyDeliveryStatus | "overdue", number]> = [
    ["queued", backlog.queued],
    ["accepted", backlog.accepted],
    ["delivered", backlog.delivered],
    ["failed", backlog.failed],
    ["acknowledged", backlog.acknowledged],
    ["overdue", backlog.overdue],
  ];
  return (
    <div className="mb-5 rounded-[18px] border border-default bg-card p-4 shadow-card" data-testid="safety-delivery-backlog">
      <div className="mb-0.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
        {t("review.delivery.backlogTitle")}
      </div>
      {/* The counts come from safetyDeliveryBacklog(db, now, tenantId) — every
          intent in the tenant, closed cases included — while the rows below
          cover only OPEN reviews. Say so, or the two will read as a mismatch. */}
      <div className="mb-2.5 text-[11.5px] text-muted-faint">{t("review.delivery.backlogScope")}</div>
      <div className="flex flex-wrap items-center gap-2">
        {cells.map(([key, count]) => (
          <span
            key={key}
            className="inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-xs font-extrabold leading-none"
            style={{
              color: DELIVERY_VISUALS[key].text,
              backgroundColor: DELIVERY_VISUALS[key].bg,
              borderColor: `${DELIVERY_VISUALS[key].text}40`,
            }}
          >
            <span aria-hidden="true">{DELIVERY_VISUALS[key].glyph}</span>
            <span>{t(`review.delivery.${key}`)}</span>
            <span className="tabular-nums">{count}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Per-review delivery evidence: one row per authorized recipient (role +
 * channel), its real lifecycle state, the escalation deadline, and the
 * operational cases D03 §3 names — no assigned adult, and a channel outage —
 * plus the case the data cannot settle either way, which is stated as such
 * rather than dressed up as one of the other two. The crisis excerpt is NOT
 * here and never reaches this component; the operator gets status only
 * (safety_notifications.subject/body stay server-side).
 */
function DeliveryEvidence({ item }: { item: SafetyReview }) {
  const t = useTranslations("trust");
  const now = Date.now();
  const roleLabel = (role: SafetyDelivery["recipientRole"]) =>
    role === "counselor" ? t("review.delivery.roleCounselor") : t("review.delivery.roleGuardian");
  // An unrecognized channel renders verbatim rather than being relabelled as one we know.
  const channelLabel = (channel: string) =>
    channel === "email"
      ? t("review.delivery.channelEmail")
      : channel === "push"
        ? t("review.delivery.channelPush")
        : channel === "sms"
          ? t("review.delivery.channelSms")
          : channel;

  // `deliveryEvidence` is the server's three-way verdict, not a count of rows:
  // "noRecipients" is backed by the notifier's own audit row for THIS review;
  // "unknown" means nothing is linked to the case, which is NOT evidence that
  // the learner has no adult, so it gets its own, weaker statement.
  if (item.deliveryEvidence === "noRecipients") {
    return (
      <div className="mt-3 rounded-[12px] border border-red-200 bg-red-50 p-3" data-testid={`safety-no-recipient-${item.id}`}>
        <div className="flex items-center gap-2 text-[12.5px] font-extrabold text-red-700">
          <span aria-hidden="true">{DELIVERY_VISUALS.failed.glyph}</span>
          <span>{t("review.delivery.noRecipient")}</span>
        </div>
        <p className="mt-1 text-[12px] text-red-700">{t("review.delivery.noRecipientAction")}</p>
      </div>
    );
  }
  if (item.deliveryEvidence === "unknown") {
    // A crisis is always meant to have a notification path, so a missing record
    // is itself operational news. A plain guardrail escalation raises no
    // notification unless an operator escalates it — silence there is normal.
    if (item.severity !== "crisis") return null;
    return (
      <div className="mt-3 rounded-[12px] border border-amber-200 bg-amber-50 p-3" data-testid={`safety-unknown-delivery-${item.id}`}>
        <div className="flex items-center gap-2 text-[12.5px] font-extrabold text-amber-800">
          <span aria-hidden="true">{DELIVERY_VISUALS.queued.glyph}</span>
          <span>{t("review.delivery.unknown")}</span>
        </div>
        <p className="mt-1 text-[12px] text-amber-800">{t("review.delivery.unknownAction")}</p>
      </div>
    );
  }

  return (
    <div className="mt-3 overflow-hidden rounded-[12px] border border-subtle" data-testid={`safety-deliveries-${item.id}`}>
      <div className="border-b border-subtle bg-surface px-3 py-2 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
        {t("review.delivery.recipients")}
      </div>
      {item.deliveries.map((d, i) => {
        const overdue = isOverdue(d, now);
        return (
          <div
            key={`${d.recipientRole}-${d.channel}-${i}`}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-subtle px-3 py-2.5 last:border-0"
          >
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-extrabold text-ink">{roleLabel(d.recipientRole)}</div>
              <div className="text-[11.5px] text-muted-faint">{channelLabel(d.channel)}</div>
            </div>
            <Pill visual={{ ...DELIVERY_VISUALS[d.status], label: t(`review.delivery.${d.status}`) }} />
            {overdue ? (
              <Pill visual={{ ...DELIVERY_VISUALS.overdue, label: t("review.delivery.overdue") }} />
            ) : (
              d.escalationDueAt !== null &&
              d.status !== "acknowledged" && (
                <span className="text-[11.5px] font-bold text-muted-strong">
                  {t("review.delivery.deadline", { time: clockTime(d.escalationDueAt) })}
                </span>
              )
            )}
            {d.attempts > 0 && (
              <span className="text-[11.5px] text-muted-faint tabular-nums">
                {t("review.delivery.attempts", { count: d.attempts })}
              </span>
            )}
            {/* Channel diagnostic written by the drainer — never learner text. */}
            {d.lastError !== "" && (
              <span className="w-full truncate text-[11.5px] text-muted-faint">{d.lastError}</span>
            )}
          </div>
        );
      })}
      {item.deliveries.some((d) => d.status === "failed") && (
        <div className="flex items-start gap-2 border-t border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span>{t("review.delivery.outage")}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Trust & safety HITL review queue (/admin/safety). Surfaces the open
 * guardrail escalations/crises from GET /api/trust and lets an org admin
 * resolve each one via POST /api/trust/review/:id/resolve:
 *   clear    — closes the item (audited)
 *   escalate — keeps it open and raises a crisis signal; the notifier then
 *              queues a per-recipient intent IF the learner has an assigned
 *              adult. Contact itself is only ever reported by the delivery
 *              rows below each item, never by the button or its toast (A09),
 *              and a case the wire proves has no adult says so instead.
 * Both actions confirm first (a misclick on a crisis row must be impossible),
 * then re-fetch the queue so the list always reflects the durable state.
 *
 * There is no authenticated review-detail route in this app yet
 * (`/staff/safety/reviews/:id` does not exist under src/app), so nothing here
 * links to one — a dead link is worse than none on a crisis row.
 */
export function SafetyReviewQueue() {
  const t = useTranslations("trust");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();

  const res = useResult<TrustSafetyData>(() => api.getTrustSafety(), []);
  const queue: SafetyReview[] = res.status === "success" && res.data ? res.data.reviewQueue : [];

  const [confirming, setConfirming] = React.useState<{ item: SafetyReview; decision: "clear" | "escalate" } | null>(null);
  const [busy, setBusy] = React.useState(false);

  const submit = async () => {
    if (!confirming || busy) return;
    setBusy(true);
    try {
      const r = await api.resolveSafetyReview(confirming.item.id, confirming.decision);
      if (r.status === "success") {
        // Escalating raises the crisis signal; it does not itself notify anyone.
        // When the wire already proves nobody is assigned, the notifier writes
        // zero rows, so a green "notifying…" would be a claim about an event
        // that cannot happen — say what actually needs doing instead.
        const noAdult = confirming.item.deliveryEvidence === "noRecipients";
        const escalated = noAdult ? t("toast.reviewEscalatedNoRecipient") : t("toast.reviewEscalated");
        toast(confirming.decision === "clear" ? t("toast.reviewCleared") : escalated, {
          tone: confirming.decision === "escalate" && noAdult ? "error" : "success",
        });
        setConfirming(null);
        res.reload();
      } else {
        toast(errorText(r.error, t("review.actionFailed")), { tone: "error" });
      }
    } catch {
      toast(t("review.actionFailed"), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-5">
        <h1 className="flex items-center gap-3 font-heading text-[28px] font-bold text-ink">
          <ShieldCheck className="size-7 text-primary" aria-hidden />
          {t("review.queueTitle")}
        </h1>
        <p className="max-w-3xl text-sm text-muted-faint">{t("review.queueSub")}</p>
      </div>

      {res.status === "success" && res.data && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {res.data.ai.kpis.map((kpi) => (
            <div key={kpi.label} className="rounded-[18px] border border-default bg-card p-4 shadow-card">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{kpi.label}</div>
              <div className="mt-1 font-heading text-[22px] font-bold" style={{ color: kpi.color }}>
                {kpi.value}
              </div>
              <div className="text-[12px] text-muted-faint">{kpi.note}</div>
            </div>
          ))}
        </div>
      )}

      {res.status === "success" && res.data && <BacklogStrip backlog={res.data.safetyDelivery} />}

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {res.status === "success" &&
          (queue.length === 0 ? (
            <EmptyState title={t("review.queueTitle")} body={t("review.empty")} />
          ) : (
            queue.map((item) => {
              // Only queued/accepted is genuinely still moving. A delivered,
              // acknowledged or failed counselor row is settled, so escalating
              // again is a real option — and the disable reason below would be
              // a false statement about server state if it covered them.
              const counselorInFlight = item.deliveries.some(
                (d) => d.recipientRole === "counselor" && (d.status === "queued" || d.status === "accepted"),
              );
              return (
                <div key={item.id} className="border-b border-subtle py-3.5 last:border-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={
                        item.severity === "crisis"
                          ? "rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-red-700"
                          : "rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-amber-800"
                      }
                    >
                      {item.severity === "crisis" ? t("review.crisis") : t("review.escalation")}
                    </span>
                    {/* SafetyReview.overdue — the server's roll-up of its rows, so
                        an escalation stays visible while scanning the list. */}
                    {item.overdue && <Pill visual={{ ...DELIVERY_VISUALS.overdue, label: t("review.delivery.overdue") }} />}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-extrabold text-ink">{item.learner}</div>
                      {/* guardrail_reviews.note — the detector's reason label, never the learner's words. */}
                      <div className="truncate text-[12.5px] text-muted-strong">{item.reason}</div>
                      <div className="mt-0.5 flex flex-wrap gap-2 text-[11.5px] text-muted-faint">
                        <span className="tabular-nums">{item.time}</span>
                        {/* Evidence-only chips: the wire derives these from a delivered/
                            acknowledged row for that role, never from a stored flag. */}
                        {item.notifiedGuardian && (
                          <span>
                            · <span aria-hidden="true">✓</span> {t("review.notifiedGuardian")}
                          </span>
                        )}
                        {item.notifiedCounselor && (
                          <span>
                            · <span aria-hidden="true">✓</span> {t("review.notifiedCounselor")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <div className="flex gap-2">
                        <Button variant="secondary" size="sm" onClick={() => setConfirming({ item, decision: "clear" })}>
                          {t("review.clear")}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={counselorInFlight}
                          aria-describedby={counselorInFlight ? `escalate-note-${item.id}` : undefined}
                          onClick={() => setConfirming({ item, decision: "escalate" })}
                        >
                          {t("review.escalate")}
                        </Button>
                      </div>
                      {/* A disabled emergency action must say why, in text — a
                          title attribute on a pointer-events-none button is
                          unreadable to both mouse and screen reader. */}
                      {counselorInFlight && (
                        <span id={`escalate-note-${item.id}`} className="max-w-[260px] text-end text-[11px] text-muted-faint">
                          {t("review.delivery.escalateQueued")}
                        </span>
                      )}
                    </div>
                  </div>
                  <DeliveryEvidence item={item} />
                </div>
              );
            })
          ))}
      </div>

      {/* Confirmation — the body names the learner so a misclick is obvious
          before the (audited) decision goes out. The crisis excerpt is never
          shown; `reason` is the detector's category label. */}
      <Modal
        open={confirming !== null}
        onClose={() => (busy ? undefined : setConfirming(null))}
        title={confirming?.decision === "escalate" ? t("review.confirmEscalateTitle") : t("review.confirmClearTitle")}
      >
        <p className="text-sm text-muted-strong">
          {confirming
            ? confirming.decision === "escalate"
              ? // Proven-no-adult cases get their own body: the generic one
                // promises a notification the notifier will never enqueue.
                confirming.item.deliveryEvidence === "noRecipients"
                ? t("review.confirmEscalateBodyNoRecipient", { learner: confirming.item.learner })
                : t("review.confirmEscalateBody", { learner: confirming.item.learner })
              : t("review.confirmClearBody", { learner: confirming.item.learner })
            : ""}
        </p>
        {confirming?.item.severity === "crisis" && (
          <div className="mt-4 flex items-start gap-2 rounded-[11px] border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            <span>{confirming.item.reason}</span>
          </div>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming(null)}>
            {tc("actions.cancel")}
          </Button>
          <Button
            type="button"
            variant={confirming?.decision === "escalate" ? "danger" : "dark"}
            size="sm"
            disabled={busy}
            onClick={submit}
          >
            {busy
              ? t("review.working")
              : confirming?.decision === "escalate"
                ? t("review.escalate")
                : t("review.clear")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

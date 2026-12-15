"use client";

import * as React from "react";
import {
  AlarmClock,
  AlertTriangle,
  BadgeCheck,
  Check,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  Clock3,
  ListChecks,
  ShieldCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { ADMIN_TOKENS } from "@aivo/design-tokens";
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
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { AdminEmptyPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { SafetyRetentionBadge } from "@/components/admin/SafetyRetentionBadge";
import { Pill } from "@/components/iep-canonical/Pill";
import type { StateVisual } from "@/components/iep-canonical/tokens";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";

/**
 * Delivery states an operator must be able to tell apart (D03 §3, D01 §4):
 * glyph + text + color, never color-only. Every key is a real read, not a UI
 * mood — the lifecycle states come from `safety_notifications.status` (via
 * `SafetyDelivery.status`: queued, claimed = lease held and in flight,
 * accepted = provider took it, delivered = provider confirmed it, failed,
 * suppressed = cancelled before send after the adult lost access,
 * acknowledged = the adult's own action on the notice) and `overdue` is the
 * server's own verdict on `escalation_due_at`. Labels come from
 * `trust.review.delivery.*` on each render.
 */
/** Every delivery status the queue can label — the finite value set behind
 * the `trust.review.delivery.${status}` template keys below (the i18n
 * call-site gate expands the template against this list — its name must equal
 * the interpolated identifier, hence `STATUS` — so a status that
 * lands on an object key such as `delivery.next` cannot slip through). */
const STATUS = ["queued", "claimed", "accepted", "delivered", "failed", "suppressed", "acknowledged", "overdue"] as const;
type DeliveryVisualStatus = (typeof STATUS)[number];
// Pill also uses the resolved foreground to derive a translucent border.
function deliveryTone(tone: "warning" | "info" | "success" | "danger") {
  return { text: ADMIN_TOKENS.status[`${tone}-fg`], bg: ADMIN_TOKENS.status[`${tone}-bg`] };
}

const DELIVERY_VISUALS: Record<DeliveryVisualStatus, Omit<StateVisual, "label">> = {
  queued: { glyph: "", Icon: Clock3, iconName: "clock-3", ...deliveryTone("warning") },
  claimed: { glyph: "", Icon: CircleDashed, iconName: "circle-dashed", ...deliveryTone("warning") },
  accepted: { glyph: "", Icon: CircleCheck, iconName: "circle-check", ...deliveryTone("info") },
  delivered: { glyph: "", Icon: BadgeCheck, iconName: "badge-check", ...deliveryTone("success") },
  failed: { glyph: "", Icon: CircleAlert, iconName: "circle-alert", ...deliveryTone("danger") },
  suppressed: { glyph: "", Icon: CircleSlash, iconName: "circle-slash", text: ADMIN_TOKENS.muted, bg: ADMIN_TOKENS.plane[100] },
  acknowledged: { glyph: "", Icon: ListChecks, iconName: "list-checks", ...deliveryTone("success") },
  overdue: { glyph: "", Icon: AlarmClock, iconName: "alarm-clock", ...deliveryTone("danger") },
};

/** services/safety/authority.ts reason codes a `suppressed` row can carry (D01 §4). */
const SUPPRESSED_REASONS = [
  "guardian_removed",
  "assignment_removed",
  "assignment_archived",
  "assignment_revoked",
  "learner_missing",
  "no_relationship",
] as const;
type SuppressedReason = (typeof SUPPRESSED_REASONS)[number];
const isKnownSuppressedReason = (code: string): code is SuppressedReason =>
  (SUPPRESSED_REASONS as readonly string[]).includes(code);

/**
 * Reason codes a queued row can be HELD on (`SafetyDelivery.deferredReason`,
 * D01 §4 / verify-2 F-2): the drainer could not decide the recipient's
 * authority, so nothing was sent and the attempt budget was not charged
 * (services/safety/delivery.ts deferClaimedRow). Today only the canonical
 * guardian roster being unreadable.
 */
const DEFERRED_REASONS = ["canonical_unavailable"] as const;
type DeferredReason = (typeof DEFERRED_REASONS)[number];
const isKnownDeferredReason = (code: string): code is DeferredReason =>
  (DEFERRED_REASONS as readonly string[]).includes(code);

/**
 * The OTHER hold codes a queued row can carry (`SafetyDelivery.holdReason`,
 * D01 verify-3 F-1): the drainer claimed the row and put it back without
 * charging an attempt for a reason that is not the recipient's authority —
 * no delivery channel is configured (finalizeNonAccepted `no_channel`), or
 * the intra-pass loop guard released it (releaseReclaimedRow). `unknown` is
 * the wire's verdict on a bounce it does not recognise; the row then quotes
 * the drainer's diagnostic verbatim rather than relabelling it.
 */
const HOLD_REASONS = ["no_channel", "requeued"] as const;
type HoldReason = (typeof HOLD_REASONS)[number];
const isKnownHoldReason = (code: string): code is HoldReason => (HOLD_REASONS as readonly string[]).includes(code);

/**
 * The operator's next action for one delivery row, decided ONLY from the
 * row's server fields (D01 §4): overdue outranks the lifecycle state because
 * it is the one that needs a person now; otherwise `status` decides. Returns
 * the `trust.review.delivery.next.*` key and its ICU values.
 */
export function rowNextAction(d: SafetyDelivery, overdue: boolean): { key: string; values: Record<string, string | number> } {
  if (overdue) return { key: "overdue", values: {} };
  switch (d.status) {
    case "claimed":
      // attempts is bumped when a send finalizes (or on a lease takeover), so
      // the send in flight under this lease is attempt n+1. `leaseExpired` is
      // the server's verdict on lease_expires_at: the worker stopped
      // responding mid-send and the recovery pass will take the row over —
      // "being sent now" would be a claim the row no longer supports.
      return d.leaseExpired
        ? { key: "claimedStalled", values: { count: d.attempts + 1 } }
        : { key: "claimed", values: { count: d.attempts + 1 } };
    case "queued":
      // A HELD row (server `deferredReason`): the drainer could not decide the
      // recipient's authority, sent nothing and charged no attempt — so it is
      // neither "nothing to do yet" nor a provider attempt that failed. The
      // honest next action is a person's: the hold can last as long as the
      // learner record cannot be confirmed, and an Escalate leaves a live
      // queued row alone (notify.ts enqueueSafetyIntents).
      if (d.deferredReason !== "") {
        return d.nextAttemptAt !== null ? { key: "deferredAt", values: { time: clockTime(d.nextAttemptAt) } } : { key: "deferred", values: {} };
      }
      // Any other hold (server `holdReason`: no channel configured, released
      // by the loop guard, or an unrecognised bounce): the drainer touched
      // the row and sent nothing, so "waiting for a sender — nothing to do
      // yet" would contradict the row's own diagnostic (verify-3 F-1). The
      // row states the hold beside the reason line; the next action is a
      // person's.
      if (d.holdReason !== "") {
        return d.nextAttemptAt !== null ? { key: "heldAt", values: { time: clockTime(d.nextAttemptAt) } } : { key: "held", values: {} };
      }
      if (d.attempts === 0) return { key: "queued", values: {} };
      // next_attempt_at is the drainer's own backoff schedule; when it is on
      // the wire the row says WHEN, not just that a retry is scheduled.
      return d.nextAttemptAt !== null
        ? { key: "retryingAt", values: { count: d.attempts, time: clockTime(d.nextAttemptAt) } }
        : { key: "retrying", values: { count: d.attempts } };
    case "accepted":
      return { key: "accepted", values: {} };
    case "delivered":
      return { key: "delivered", values: {} };
    case "acknowledged":
      return { key: "acknowledged", values: {} };
    case "suppressed":
      return { key: "suppressed", values: {} };
    case "failed":
      return { key: "failed", values: { count: d.attempts } };
  }
}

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
  // A suppressed intent was never sent to that adult: no escalation duty on it.
  if (d.status === "acknowledged" || d.status === "suppressed" || d.acknowledgedAt !== null || d.escalationDueAt === null) return false;
  return Date.parse(d.escalationDueAt) < now;
}

/**
 * Tenant-wide delivery backlog (`TrustSafetyData.safetyDelivery`, computed by
 * safetyDeliveryBacklog from the safety_notifications rows). Queued, claimed
 * and provider-accepted are kept visually apart from delivered — none is
 * evidence that an adult has the message — and suppressed (cancelled before
 * send) is kept apart from failed, so the strip never contradicts the
 * per-row states beneath it (D01 §4).
 */
function BacklogStrip({ backlog }: { backlog: SafetyBacklog }) {
  const t = useTranslations("trust");
  const cells: Array<[SafetyDeliveryStatus | "overdue", number]> = [
    ["queued", backlog.queued],
    ["claimed", backlog.claimed],
    ["accepted", backlog.accepted],
    ["delivered", backlog.delivered],
    ["failed", backlog.failed],
    ["suppressed", backlog.suppressed],
    ["acknowledged", backlog.acknowledged],
    ["overdue", backlog.overdue],
  ];
  return (
    <div className="mb-5 rounded-lg border border-default bg-card p-4" data-testid="safety-delivery-backlog">
      <div className="mb-0.5 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
        {t("review.delivery.backlogTitle")}
      </div>
      {/* The counts come from safetyDeliveryBacklog(db, now, tenantId) — every
          intent in the tenant, closed cases included — while the rows below
          cover only OPEN reviews. Say so, or the two will read as a mismatch. */}
      <div className="mb-2.5 text-xs text-muted-faint">{t("review.delivery.backlogScope")}</div>
      <div className="flex flex-wrap items-center gap-2">
        {cells.map(([status, count]) => {
          const Icon = DELIVERY_VISUALS[status].Icon;
          return (
            <span
              key={status}
              className="inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs font-extrabold leading-none"
              style={{
                color: DELIVERY_VISUALS[status].text,
                backgroundColor: DELIVERY_VISUALS[status].bg,
                borderColor: `${DELIVERY_VISUALS[status].text}40`,
              }}
            >
              {Icon ? <Icon className="size-3.5" data-icon={DELIVERY_VISUALS[status].iconName} aria-hidden="true" /> : null}
              <span>{t(`review.delivery.${status}`)}</span>
              <span className="tabular-nums">{count}</span>
            </span>
          );
        })}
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
      <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3" data-testid={`safety-no-recipient-${item.id}`}>
        <div className="flex items-center gap-2 text-xs font-extrabold text-red-700">
          <CircleAlert className="size-3.5" data-icon="circle-alert" aria-hidden="true" />
          <span>{t("review.delivery.noRecipient")}</span>
        </div>
        <p className="mt-1 text-xs text-red-700">{t("review.delivery.noRecipientAction")}</p>
      </div>
    );
  }
  if (item.deliveryEvidence === "unknown") {
    // A crisis is always meant to have a notification path, so a missing record
    // is itself operational news. A plain guardrail escalation raises no
    // notification unless an operator escalates it — silence there is normal.
    if (item.severity !== "crisis") return null;
    return (
      <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3" data-testid={`safety-unknown-delivery-${item.id}`}>
        <div className="flex items-center gap-2 text-xs font-extrabold text-amber-800">
          <Clock3 className="size-3.5" data-icon="clock-3" aria-hidden="true" />
          <span>{t("review.delivery.unknown")}</span>
        </div>
        <p className="mt-1 text-xs text-amber-800">{t("review.delivery.unknownAction")}</p>
      </div>
    );
  }

  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-subtle" data-testid={`safety-deliveries-${item.id}`}>
      <div className="border-b border-subtle bg-surface px-3 py-2 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
        {t("review.delivery.recipients")}
      </div>
      {item.deliveries.map((d, i) => {
        const overdue = isOverdue(d, now);
        const next = rowNextAction(d, overdue);
        // The reason code is localized when it is one of the authority
        // module's codes; an unknown code renders verbatim rather than being
        // relabelled as one we know.
        const suppressedReason =
          d.status === "suppressed"
            ? isKnownSuppressedReason(d.suppressedReason)
              ? t(`review.delivery.reason.${d.suppressedReason}`)
              : d.suppressedReason || t("review.delivery.reason.unknown")
            : "";
        // A held (deferred) row is a queued row by status; the hold reason is
        // the server's fact, localized when known, the unknown label otherwise.
        const deferred = d.status === "queued" && d.deferredReason !== "";
        const deferredReason = deferred
          ? isKnownDeferredReason(d.deferredReason)
            ? t(`review.delivery.reason.${d.deferredReason}`)
            : t("review.delivery.reason.unknown")
          : "";
        // A queued row the drainer bounced without charging an attempt for a
        // NON-authority reason (server `holdReason`: no channel configured,
        // loop-guard release, or an unrecognised bounce quoted verbatim from
        // the drainer's own diagnostic) — verify-3 F-1.
        const bounced = d.status === "queued" && !deferred && d.holdReason !== "";
        const holdReason = bounced
          ? isKnownHoldReason(d.holdReason)
            ? t(`review.delivery.reason.${d.holdReason}`)
            : d.lastError || d.holdReason
          : "";
        const held = deferred || bounced;
        // A crisis send that is held before sending needs a person as much as
        // a failed one: worded + red, never colour alone.
        const urgent = overdue || d.status === "failed" || held;
        const showLastError = d.lastError !== "" && d.status !== "suppressed" && !held;
        return (
          <div
            key={`${d.recipientRole}-${d.channel}-${i}`}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-subtle px-3 py-2.5 last:border-0"
            data-testid="safety-delivery-row"
            data-status={d.status}
            data-overdue={overdue ? "true" : "false"}
            data-deferred={deferred ? "true" : "false"}
            data-held={held ? "true" : "false"}
          >
            <div className="min-w-0 flex-1 basis-40">
              {/* The responsible adult by name (people.name on the wire), with
                  the role as the fallback when the person row is gone. */}
              <div className="break-words text-sm font-extrabold text-ink">
                {d.recipientName !== "" ? d.recipientName : roleLabel(d.recipientRole)}
              </div>
              <div className="text-xs text-muted-faint">
                {d.recipientName !== "" && <span>{roleLabel(d.recipientRole)} · </span>}
                <span>{channelLabel(d.channel)}</span>
              </div>
            </div>
            {/* A claimed row whose lease lapsed (server `leaseExpired`) is no
                longer "sending": the chip says stalled, in step with the
                next action beside it (verify-1 F-2). */}
            <Pill
              visual={{
                ...DELIVERY_VISUALS[d.status],
                label: d.status === "claimed" && d.leaseExpired ? t("review.delivery.claimedStalled") : t(`review.delivery.${d.status}`),
              }}
            />
            {overdue ? (
              <Pill visual={{ ...DELIVERY_VISUALS.overdue, label: t("review.delivery.overdue") }} />
            ) : (
              d.escalationDueAt !== null &&
              d.status !== "acknowledged" &&
              d.status !== "suppressed" && (
                <span className="text-xs font-bold text-muted-strong">
                  {t("review.delivery.deadline", { time: clockTime(d.escalationDueAt) })}
                </span>
              )
            )}
            {d.attempts > 0 && (
              <span className="text-xs text-muted-faint tabular-nums">
                {t("review.delivery.attempts", { count: d.attempts })}
              </span>
            )}
            {/* Next action — decided from the row's server fields only (D01 §4).
                Wraps in full: a long translation must never clip the one line
                that says what to do. Urgent rows are word + glyph, not color alone. */}
            <p
              className={
                urgent
                  ? "w-full break-words text-xs font-bold text-red-700"
                  : "w-full break-words text-xs text-muted-strong"
              }
              data-testid="safety-next-action"
            >
              {/* The label carries its own punctuation in the catalog (French
                  spaces before the colon, Japanese uses a full-width one). */}
              <span className="font-extrabold">{t("review.delivery.nextAction")}</span>{" "}
              {t(`review.delivery.next.${next.key}`, next.values)}
              {d.status === "suppressed" && (
                <>
                  {" "}
                  <span data-testid="safety-suppressed-reason">{t("review.delivery.suppressedReason", { reason: suppressedReason })}</span>
                </>
              )}
              {/* Why the row is held and where the fix is (the learner's
                  record) — rendered on the held row even when the overdue
                  instruction has taken over the next action, so the operator
                  never loses the one sentence that names this row's recovery. */}
              {deferred && (
                <>
                  {" "}
                  <span data-testid="safety-deferred-reason">{t("review.delivery.deferredReason", { reason: deferredReason })}</span>
                </>
              )}
              {/* A non-authority hold names its reason the same way (the fix
                  is the district's delivery configuration or simply the next
                  pass, not the learner's record) and stays on the row under
                  an overdue instruction too. */}
              {bounced && (
                <>
                  {" "}
                  <span data-testid="safety-hold-reason">{t("review.delivery.holdReason", { reason: holdReason })}</span>
                </>
              )}
            </p>
            {/* Channel diagnostic written by the drainer — never learner text.
                A suppressed row's lastError is the raw authority code
                ("suppressed: <code>") that the localized reason above already
                states, and a held row's is the drainer's hold text that the
                localized (or, for an unrecognised bounce, verbatim) hold
                reason above states — none is repeated. */}
            {showLastError && (
              <span className="w-full truncate text-xs text-muted-faint">{d.lastError}</span>
            )}
          </div>
        );
      })}
      {item.deliveries.some((d) => d.status === "failed") && (
        <div className="flex items-start gap-2 border-t border-red-200 bg-red-50 px-3 py-2  text-red-700">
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
    <div className="flex flex-col gap-4">
      <AdminPageHeader title={t("review.queueTitle")} lede={t("review.queueSub")} className="mb-0" />

      {res.status === "success" && res.data && res.data.ai.kpis.length > 0 && (
        <AdminStatStrip
          sourceId="safety-review"
          label={t("review.queueTitle")}
          items={res.data.ai.kpis.map((kpi) => ({
            id: kpi.label,
            label: kpi.label,
            value: kpi.value == null ? null : String(kpi.value),
            foot: kpi.note,
          }))}
        />
      )}

      {res.status === "success" && res.data && <BacklogStrip backlog={res.data.safetyDelivery} />}

      <div className="rounded-lg border border-default bg-card p-4 min-[834px]:p-5">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <AdminUnavailablePanel className="border-0" reference={res.error?.ref} onRetry={res.reload} />
        )}
        {res.status === "success" &&
          (queue.length === 0 ? (
            <AdminEmptyPanel className="border-0" title={t("review.queueTitle")} body={t("review.empty")} />
          ) : (
            queue.map((item) => {
              // Only queued/claimed/accepted is genuinely still moving. A
              // delivered, acknowledged, failed or suppressed counselor row is
              // settled, so escalating again is a real option — and the disable
              // reason below would be a false statement about server state if
              // it covered them. An OVERDUE case never disables Escalate: its
              // rows tell the operator to act now, and the same screen must not
              // block the control that re-checks who is responsible and
              // re-queues any failed send (D01 §4). The server's per-row and
              // per-review verdicts both count, plus the local recompute that
              // can only add an overdue row, never clear one — and the rule is
              // decided for the CASE, not per row: with two counselor rows, one
              // overdue and one still in flight, the overdue row's instruction
              // and the control are on the same screen, so the in-flight row
              // must not disable it (verify-1 F-1). The same holds for a
              // FAILED or SUPPRESSED row anywhere on the case (verify-4 F-1):
              // the failed row's own instruction ends "then escalate to queue
              // a new attempt", and that is exactly what an escalate does —
              // notify.ts enqueueSafetyIntents revives a failed/suppressed
              // row as a new send epoch while leaving the live counselor row
              // alone. So the decision is made from what the escalate would
              // actually change: disable only when EVERY row is live or
              // settled-and-done and a counselor send is still moving — then,
              // and only then, is "changes nothing" a true statement.
              // "Still moving" excludes a HELD queued row (verify-5 F-1): a
              // row the drainer parked without charging an attempt —
              // `deferredReason` (authority undecidable) or `holdReason` (no
              // channel configured, loop-guard release, unrecognised bounce)
              // — reads "Nothing was sent yet …" on its own line, so the note
              // "still in flight … until that send settles" would describe
              // the same row falsely. An escalate leaves that queued row
              // alone too, but the honest control state for a parked case is
              // enabled: the held copy already sends the operator to reach
              // an adult another way, and the escalate is the only way to
              // enqueue an adult newly assigned during the hold (the confirm
              // dialog promises exactly and only the roster replay).
              const now = Date.now();
              const anyOverdue = item.overdue || item.deliveries.some((d) => isOverdue(d, now));
              const settledRowToRevive = item.deliveries.some((d) => d.status === "failed" || d.status === "suppressed");
              const counselorInFlight =
                !anyOverdue &&
                !settledRowToRevive &&
                item.deliveries.some(
                  (d) =>
                    d.recipientRole === "counselor" &&
                    (d.status === "claimed" ||
                      d.status === "accepted" ||
                      (d.status === "queued" && d.holdReason === "" && d.deferredReason === "")),
                );
              return (
                <div key={item.id} className="border-b border-subtle py-3.5 last:border-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={
                        item.severity === "crisis"
                          ? "rounded-sm bg-red-100 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide text-red-700"
                          : "rounded-sm bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide text-amber-800"
                      }
                    >
                      {item.severity === "crisis" ? t("review.crisis") : t("review.escalation")}
                    </span>
                    {/* SafetyReview.overdue — the server's roll-up of its rows, so
                        an escalation stays visible while scanning the list. */}
                    {item.overdue && <Pill visual={{ ...DELIVERY_VISUALS.overdue, label: t("review.delivery.overdue") }} />}
                    {/* A real flex-basis (as the delivery rows below): `flex-1`
                        alone is `1 1 0%`, which contributes nothing to the
                        wrap decision, so at phone width the two nowrap 44 px
                        controls beside it fit on the line and this column —
                        the one that says WHICH child — was squeezed to the
                        leftover pixels and truncated (verify-4 F-2). With a
                        basis the controls wrap to their own line instead. */}
                    <div className="min-w-0 flex-1 basis-40">
                      <div className="truncate text-sm font-extrabold text-ink">{item.learner}</div>
                      {/* guardrail_reviews.note — the detector's reason label, never the learner's words. */}
                      <div className="truncate text-xs text-muted-strong">{item.reason}</div>
                      <div className="mt-0.5 flex flex-wrap gap-2  text-muted-faint">
                        <span className="tabular-nums">{item.time}</span>
                        {/* Evidence-only chips: the wire derives these from a delivered/
                            acknowledged row for that role, never from a stored flag. */}
                        {item.notifiedGuardian && (
                          <span>
                            · <Check className="size-3.5" aria-hidden="true" /> {t("review.notifiedGuardian")}
                          </span>
                        )}
                        {item.notifiedCounselor && (
                          <span>
                            · <Check className="size-3.5" aria-hidden="true" /> {t("review.notifiedCounselor")}
                          </span>
                        )}
                      </div>
                    </div>
                    {/* `ms-auto`: on the wide line the learner column grows into the
                        free space, so the auto margin is 0; on the phone line the
                        controls wrapped onto by themselves it keeps them at the end,
                        as in the confirmation dialog. */}
                    <div className="ms-auto flex max-w-full flex-col items-end gap-1">
                      {/* Long translations may move a whole action to the next
                          line. Keep each label intact and the learner visible. */}
                      <div className="flex max-w-full flex-wrap justify-end gap-2">
                        <Button
                          variant="secondary"
                          size="md"
                          style={{ whiteSpace: "nowrap" }}
                          onClick={() => setConfirming({ item, decision: "clear" })}
                        >
                          {t("review.clear")}
                        </Button>
                        <Button
                          variant="danger"
                          size="md"
                          style={{ whiteSpace: "nowrap" }}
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
                        <span id={`escalate-note-${item.id}`} className="max-w-[260px] text-end  text-muted-faint">
                          {t("review.delivery.escalateQueued")}
                        </span>
                      )}
                    </div>
                  </div>
                  <DeliveryEvidence item={item} />
                  <SafetyRetentionBadge retention={item.retention} />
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
          <div className="mt-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            <span>{confirming.item.reason}</span>
          </div>
        )}
        {/* ≥44px hit targets here too (verify-3 F-3): every urgent next action
            sends the operator through this dialog's commit control, including
            at phone width. */}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" size="md" disabled={busy} onClick={() => setConfirming(null)}>
            {tc("actions.cancel")}
          </Button>
          <Button
            type="button"
            variant={confirming?.decision === "escalate" ? "danger" : "dark"}
            size="md"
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

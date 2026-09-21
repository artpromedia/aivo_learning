"use client";
import { useTranslations } from "next-intl";
import type { SafetyState } from "../../lib/types";
import clsx from "clsx";

/** Queued ≠ delivered. UI reflects the true durable state of the notification saga
 *  and never claims a human is present until an ack is actually recorded (A09). */
const STAGE_INDEX: Record<SafetyState, number> = { queued: 0, accepted: 1, delivered: 2, ack: 3, failed: 1, norecipient: 0, outage: 0 };
const COPY: Record<SafetyState, { tagKey: string; color: string; head: string; body: string; learner: string }> = {
  queued: { tagKey: "safStageQueued", color: "var(--fg-3)", head: "Notification queued", body: "A safety case was created and a delivery is queued for the assigned adults. No one has been contacted yet.", learner: "We've saved what you shared and a trusted adult will see it soon." },
  accepted: { tagKey: "safStageAccepted", color: "var(--aivo-info)", head: "Handed to provider", body: "The messaging provider accepted the notification and returned a message ID. Delivery is not yet confirmed.", learner: "Your message is on its way to a trusted adult." },
  delivered: { tagKey: "safStageDelivered", color: "var(--aivo-success)", head: "Delivered to assigned adults", body: "Delivery was confirmed to the assigned responsible adults. Escalation deadline is paused pending acknowledgement.", learner: "A trusted adult has received your message." },
  ack: { tagKey: "safStageAck", color: "var(--aivo-success)", head: "Acknowledged by a responsible adult", body: "Ms. Rivera acknowledged the case at 3:42pm. The case is now with the assigned adult to follow up.", learner: "A trusted adult has seen your message and will follow up." },
  failed: { tagKey: "safStageQueued", color: "var(--aivo-error)", head: "Delivery failed, escalating", body: "The provider reported a permanent failure. The case is unresolved and escalating to the next assigned adult.", learner: "We're still working to reach a trusted adult for you." },
  norecipient: { tagKey: "safStageQueued", color: "var(--aivo-error)", head: "No assigned adult available", body: "No assigned responsible adult with a valid channel was found. The case stays open and is escalated to the operator on-call.", learner: "We're finding the right trusted adult to help you." },
  outage: { tagKey: "safStageQueued", color: "var(--aivo-warning)", head: "Channel outage, retrying", body: "The configured channel is unavailable. The accepted case remains durably queued and retries with backoff.", learner: "Your message is saved and we'll keep trying to reach an adult." },
};
const RECIPIENTS = [{ name: "Ms. Rivera", role: "Assigned teacher", channel: "Secure app + email" }, { name: "J. Ellis", role: "Primary parent", channel: "Secure app" }];

export function SafetyCaseOps({ state = "delivered" }: { state?: SafetyState }) {
  const t = useTranslations("journeys");
  const c = COPY[state];
  const active = STAGE_INDEX[state];
  const steps = ["safStageQueued", "safStageAccepted", "safStageDelivered", "safStageAck"];
  const paused = state === "delivered" || state === "ack";
  return (
    <section className="min-h-[560px] bg-slate-50 p-8.5">
      <div className="mx-auto flex max-w-[640px] flex-col gap-4">
        <div className="overflow-hidden rounded-card border border-slate-200/70 bg-white shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 px-6.5 py-5.5">
            <div><p className="mb-1 text-xs font-extrabold uppercase tracking-[.12em] text-primary">{t("safEyebrow")}</p>
            <h2 className="font-heading text-[21px] font-bold text-ink">{c.head}</h2></div>
            <span className="inline-flex items-center rounded-pill px-3 py-1.25 text-xs font-extrabold text-white" style={{ background: c.color }}>{t(c.tagKey)}</span>
          </div>
          <div className="px-6.5 py-5.5">
            <ol className="mb-4.5 flex items-center">
              {steps.map((k, i) => (
                <li key={k} className={clsx("flex items-center", i < 3 && "flex-1")}>
                  <div className="flex w-[74px] flex-col items-center gap-1.5">
                    <span className={clsx("flex h-6.5 w-6.5 items-center justify-center rounded-pill text-[12px] font-extrabold",
                      i < active ? "bg-success text-white" : i === active ? "text-white" : "bg-slate-200 text-muted")}
                      style={i === active ? { background: c.color } : undefined}>{i < active ? "✓" : i + 1}</span>
                    <span className={clsx("text-[11px] font-bold", i <= active ? "text-ink-2" : "text-muted")}>{t(k)}</span>
                  </div>
                  {i < 3 && <span className={clsx("h-0.5 flex-1", i < active ? "bg-success" : "bg-slate-300")} />}
                </li>
              ))}
            </ol>
            <p className="mb-4 text-sm leading-relaxed text-ink-2">{c.body}</p>
            <div className="overflow-hidden rounded-[14px] border border-slate-200/70">
              <div className="border-b border-slate-200/70 bg-slate-50 px-3.5 py-2.5 text-[11px] font-extrabold uppercase tracking-[.06em] text-muted">{t("safRecipients")}</div>
              {RECIPIENTS.map((r) => (
                <div key={r.name} className="flex items-center justify-between gap-2.5 border-b border-slate-200/70 px-3.5 py-2.75">
                  <div><div className="text-[13.5px] font-extrabold text-ink">{r.name}</div><div className="text-xs text-muted">{r.role}</div></div>
                  <div className="text-[11.5px] font-bold text-muted">{r.channel}</div>
                </div>
              ))}
              <div className="flex items-center gap-2 px-3.5 py-2.75 text-[12.5px] font-bold text-ink-2"><span>⏱</span>{paused ? t("safDeadlinePaused") : t("safDeadlineActive")}</div>
            </div>
          </div>
        </div>
        <div className="rounded-[18px] bg-ink px-5.5 py-5 text-white">
          <div className="mb-2 text-[11px] font-extrabold uppercase tracking-[.06em] text-white/50">{t("safLearnerSees")}</div>
          <p className="text-[14.5px] leading-snug text-white/90">"{c.learner}"</p>
          <p className="mt-2.5 text-[11.5px] text-white/50">{t("safLearnerNote")}</p>
        </div>
      </div>
    </section>
  );
}

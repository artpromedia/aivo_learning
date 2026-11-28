import { newClientRequestId, type LogServiceDeliveryInput } from "@/lib/api/iepCanonical";

export type DeliveryOutcome = LogServiceDeliveryInput["outcome"];
export const deliveryOutcomeLabels = {
  delivered: "delivered", partial: "partial", missed_learner_absent: "missedLearnerAbsent",
  missed_provider_cancelled: "missedProviderCancelled", missed_school_closed: "missedSchoolClosed", missed_other: "missedOther",
} as const satisfies Record<DeliveryOutcome, string>;

export function attendanceFor(outcome: DeliveryOutcome) {
  return {
    learnerAttended: outcome === "delivered" || outcome === "partial",
    providerAttended: outcome === "delivered" || outcome === "partial" || outcome === "missed_learner_absent",
  };
}

/** Parse an explicitly entered local date and time. Reject rollover of invalid days or times. */
function localTimestamp(value: string): string | undefined {
  const match = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)$/.exec(value.trim());
  if (!match) return;
  const [year, month, day, hours, minutes] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day, hours, minutes);
  if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day &&
      date.getHours() === hours && date.getMinutes() === minutes) return date.toISOString();
}

type DeliveryBody = Omit<LogServiceDeliveryInput, "sourceEventId">;
export function deliveryBody(form: {
  prescriptionId: string; scheduledFor: string; outcome: DeliveryOutcome; minutes: string;
  learnerAttended: boolean; providerAttended: boolean; reason: string; note: string;
  goalIds: string[]; makeupId: string;
}): DeliveryBody | null {
  const scheduledFor = localTimestamp(form.scheduledFor);
  const missed = form.outcome.startsWith("missed_");
  const minutes = missed ? 0 : Number(form.minutes);
  if (!scheduledFor || !form.prescriptionId) return null;
  if (!missed && (!Number.isInteger(minutes) || minutes <= 0 || !form.learnerAttended || !form.providerAttended)) return null;
  if (form.outcome === "missed_other" && !form.reason.trim()) return null;
  return {
    servicePrescriptionId: form.prescriptionId, scheduledFor, outcome: form.outcome, deliveredMinutes: minutes,
    learnerAttended: form.learnerAttended, providerAttended: form.providerAttended,
    cancellationReason: missed ? form.reason.trim() || undefined : undefined,
    goalIds: !missed && form.goalIds.length ? [...form.goalIds].sort() : undefined,
    makeupOfDeliveryId: !missed ? form.makeupId || undefined : undefined,
    note: form.note.trim() || undefined,
  };
}

export type DeliveryAttempt = { fingerprint: string; id: string };
export function deliveryAttempt(previous: DeliveryAttempt | null, body: DeliveryBody): DeliveryAttempt {
  const fingerprint = JSON.stringify(body);
  return previous?.fingerprint === fingerprint ? previous : { fingerprint, id: newClientRequestId("delivery") };
}

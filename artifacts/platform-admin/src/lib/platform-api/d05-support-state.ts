import { record } from "./d05-read-state";
import { z } from "zod";
import type { D05Read } from "./d05-read-state";

export const supportConsentSchema = z.object({
  contract: z.literal("support-consent-state/v1"),
  sessionId: z.string().min(1),
  consent: z
    .object({
      id: z.string().min(1),
      subjectUserId: z.string(),
      tenantId: z.string(),
      policyVersion: z.string(),
      scope: z.literal("read_only"),
      grantedAt: z.string(),
      expiresAt: z.string(),
      revokedAt: z.string().nullable(),
    })
    .nullable(),
  revocations: z.array(
    z.object({
      event: z.literal("support.consent.revoked"),
      actorId: z.string(),
      actorRole: z.string().nullable(),
      reason: z.string().nullable(),
      at: z.string(),
    }),
  ),
  asOf: z.string(),
});
export type SupportConsent = z.infer<typeof supportConsentSchema>;
export function classifySupportConsent(
  session: SupportSession,
  read: D05Read<SupportConsent>,
) {
  if (read.state !== "ok") return { state: read.state, mismatch: false };
  const { data } = read;
  const consent = data.consent;
  const mismatch =
    data.sessionId !== session.id ||
    (!!consent &&
      (consent.id !== session.consentId ||
        consent.subjectUserId !== session.subjectId ||
        consent.tenantId !== session.tenantId)) ||
    (!consent && !!session.consentId);
  const now = Date.parse(read.readAt);
  const asOf = Date.parse(data.asOf);
  const validTimestamp = (value: string) =>
    z.string().datetime({ offset: true }).safeParse(value).success;
  if (
    mismatch ||
    !validTimestamp(read.readAt) ||
    !validTimestamp(data.asOf) ||
    asOf > now ||
    data.revocations.some(
      (event) => !validTimestamp(event.at) || Date.parse(event.at) > now,
    )
  )
    return { state: "unknown", mismatch };
  if (!consent)
    return { state: now - asOf > 300_000 ? "stale" : "unknown", mismatch };
  const start = Date.parse(consent.grantedAt),
    end = Date.parse(consent.expiresAt),
    revoked = consent.revokedAt === null ? null : Date.parse(consent.revokedAt);
  if (
    !validTimestamp(consent.grantedAt) ||
    !validTimestamp(consent.expiresAt) ||
    end <= start ||
    (revoked !== null &&
      (!validTimestamp(consent.revokedAt!) || revoked < start || revoked > now))
  )
    return { state: "unknown", mismatch };
  if (now - asOf > 300_000) return { state: "stale", mismatch };
  return {
    state:
      revoked !== null ||
      data.revocations.some((event) => Date.parse(event.at) <= now)
        ? "revoked"
        : start > now
          ? "not-yet-valid"
          : end <= now
            ? "expired"
            : "current",
    mismatch,
  };
}

export interface SupportSession {
  id?: string;
  actorId?: string;
  subjectId?: string;
  tenantId?: string;
  startedAt?: string;
  endsAt?: string;
  endedAt?: string | null;
  reason?: string;
  justificationTicketId?: string | null;
  consentBasis?: string | null;
  consentId?: string;
  allowWrites?: boolean;
}
export function supportHistoryForDisplay(
  active: D05Read<SupportSession | null>,
  history: D05Read<SupportSession[]>,
): SupportSession[] {
  if (history.state !== "ok") return [];
  const current = active.state === "ok" ? active.data : null;
  return history.data
    .filter((session) => !current?.id || session.id !== current.id)
    .slice(0, current ? 24 : 25);
}
export type SupportState =
  "active" | "expired-unrecorded" | "ended" | "unknown";
export function parseSupportSession(value: unknown): SupportSession {
  const row = record(value);
  for (const key of [
    "id",
    "actorId",
    "subjectId",
    "tenantId",
    "startedAt",
    "endsAt",
    "endedAt",
    "reason",
    "justificationTicketId",
    "consentBasis",
    "consentId",
  ]) {
    if (row[key] != null && typeof row[key] !== "string")
      throw new Error("invalid session field");
  }
  if (row.allowWrites != null && typeof row.allowWrites !== "boolean")
    throw new Error("invalid write flag");
  return row as SupportSession;
}
export function classifySupportSession(
  session: SupportSession,
  now: number,
): SupportState {
  const start = Date.parse(session.startedAt ?? "");
  const end = Date.parse(session.endsAt ?? "");
  if (
    !Number.isFinite(now) ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end < start
  )
    return "unknown";
  if (session.endedAt != null) {
    const ended = Date.parse(session.endedAt);
    return Number.isFinite(ended) && ended >= start && ended <= now
      ? "ended"
      : "unknown";
  }
  if (start > now) return "unknown";
  return end <= now ? "expired-unrecorded" : "active";
}

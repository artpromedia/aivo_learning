import { record } from "./d05-read-state";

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
export type SupportState = "active" | "expired-unrecorded" | "ended" | "unknown";
export function parseSupportSession(value: unknown): SupportSession {
  const row = record(value);
  for (const key of ["id", "actorId", "subjectId", "tenantId", "startedAt", "endsAt", "endedAt", "reason", "justificationTicketId", "consentBasis", "consentId"]) {
    if (row[key] != null && typeof row[key] !== "string") throw new Error("invalid session field");
  }
  if (row.allowWrites != null && typeof row.allowWrites !== "boolean") throw new Error("invalid write flag");
  return row as SupportSession;
}
export function classifySupportSession(session: SupportSession, now: number): SupportState {
  const start = Date.parse(session.startedAt ?? "");
  const end = Date.parse(session.endsAt ?? "");
  if (!Number.isFinite(now) || !Number.isFinite(start) || !Number.isFinite(end) || end < start) return "unknown";
  if (session.endedAt != null) {
    const ended = Date.parse(session.endedAt);
    return Number.isFinite(ended) && ended >= start && ended <= now ? "ended" : "unknown";
  }
  if (start > now) return "unknown";
  return end <= now ? "expired-unrecorded" : "active";
}

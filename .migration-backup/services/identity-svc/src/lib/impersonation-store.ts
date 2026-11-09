/**
 * Impersonation session store (Sprint 9).
 *
 * The authoritative table is `impersonation_sessions` (Drizzle schema +
 * migration 0049). identity-svc keeps an in-process index for fast active /
 * history lookups and so the route layer is unit-testable without a DB. A
 * DB-backed implementation mirrors this interface.
 */
import { randomUUID } from "node:crypto";

export interface ImpersonationSession {
  id: string;
  actorId: string;
  subjectId: string;
  tenantId: string;
  startedAt: string;
  endsAt: string;
  endedAt: string | null;
  reason: string;
  allowWrites: boolean;
  consentBasis: string | null;
  ip: string | null;
  ua: string | null;
  justificationTicketId: string | null;
  consentId?: string;
  actorAuthSessionId?: string;
  operationKey?: string;
  ttlSeconds?: number;
}

/**
 * Keyset position inside a history snapshot: rows are ordered
 * (startedAt DESC, id DESC) and a page continues strictly below the last
 * row it returned. `snapshotAt` pins the page set (and the total) to the
 * instant the first page was read, so sessions started while an operator
 * pages never shift rows between pages or move the total.
 */
export interface HistoryPageQuery {
  /** Restrict to one acting operator; omitted = every operator. */
  actorId?: string;
  limit: number;
  snapshotAt: string;
  after?: { startedAt: string; id: string };
}

export interface HistoryPage {
  sessions: ImpersonationSession[];
  /** Rows matching the filter with startedAt <= snapshotAt. */
  total: number;
  hasMore: boolean;
}

/** Shared in-process implementation over an already-materialized list. */
export function pageSessionsInMemory(
  sessions: ImpersonationSession[],
  query: HistoryPageQuery,
): HistoryPage {
  const snap = new Date(query.snapshotAt).getTime();
  const ordered = sessions
    .filter((s) => (query.actorId === undefined || s.actorId === query.actorId) && new Date(s.startedAt).getTime() <= snap)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  const after = query.after;
  const rest = after
    ? ordered.filter((s) => {
        const t = new Date(s.startedAt).getTime();
        const at = new Date(after.startedAt).getTime();
        return t < at || (t === at && s.id < after.id);
      })
    : ordered;
  return {
    sessions: rest.slice(0, query.limit),
    total: ordered.length,
    hasMore: rest.length > query.limit,
  };
}

export interface ImpersonationStore {
  durable?: boolean;
  /** Snapshot-pinned keyset page of session history (newest first). */
  historyPage?(query: HistoryPageQuery): Promise<HistoryPage> | HistoryPage;
  create(session: Omit<ImpersonationSession, "id">): Promise<ImpersonationSession> | ImpersonationSession;
  get(id: string): Promise<ImpersonationSession | undefined> | ImpersonationSession | undefined;
  end(id: string, endedAt: string): Promise<ImpersonationSession | undefined> | ImpersonationSession | undefined;
  activeForActor(actorId: string, now?: number): Promise<ImpersonationSession | undefined> | ImpersonationSession | undefined;
  historyForActor(actorId: string): Promise<ImpersonationSession[]> | ImpersonationSession[];
  all(): Promise<ImpersonationSession[]> | ImpersonationSession[];
}

export function createInMemoryImpersonationStore(): ImpersonationStore {
  const byId = new Map<string, ImpersonationSession>();

  return {
    create(input) {
      const session: ImpersonationSession = { id: `imp_${randomUUID()}`, ...input };
      byId.set(session.id, session);
      return session;
    },
    get(id) {
      return byId.get(id);
    },
    end(id, endedAt) {
      const s = byId.get(id);
      if (!s) return undefined;
      s.endedAt = endedAt;
      byId.set(id, s);
      return s;
    },
    activeForActor(actorId, now = Date.now()) {
      const nowMs = now;
      return [...byId.values()].find(
        (s) => s.actorId === actorId && s.endedAt === null && new Date(s.endsAt).getTime() > nowMs,
      );
    },
    historyForActor(actorId) {
      return [...byId.values()]
        .filter((s) => s.actorId === actorId)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    },
    all() {
      return [...byId.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    },
    historyPage(query) {
      return pageSessionsInMemory([...byId.values()], query);
    },
  };
}

/** Process-wide default store (replaced by DB-backed impl in production). */
let singleton: ImpersonationStore | null = null;
export function getImpersonationStore(): ImpersonationStore {
  if (!singleton) singleton = createInMemoryImpersonationStore();
  return singleton;
}
export function resetImpersonationStore(): ImpersonationStore {
  singleton = createInMemoryImpersonationStore();
  return singleton;
}

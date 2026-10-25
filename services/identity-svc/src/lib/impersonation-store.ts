/**
 * Impersonation session store (Sprint 9; async + revocation in B11).
 *
 * The authoritative table is `impersonation_sessions` (Drizzle schema +
 * migration 0049, revoked_at in 0342). Production uses the Postgres-backed
 * implementation (impersonation-store-db.ts) so a session started on one
 * replica is visible — and stoppable — on every other; this in-memory
 * implementation remains so the route layer is unit-testable without a DB.
 * The interface is Promise-based for that reason.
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
  /** Revocation stamp (B11): set when /stop or the remote kill switch ends
   * the session; the shared verifier refuses the token from then on. */
  revokedAt: string | null;
  reason: string;
  allowWrites: boolean;
  consentBasis: string | null;
  ip: string | null;
  ua: string | null;
  justificationTicketId: string | null;
}

export interface ImpersonationStore {
  create(
    session: Omit<ImpersonationSession, "id" | "revokedAt">,
  ): Promise<ImpersonationSession>;
  get(id: string): Promise<ImpersonationSession | undefined>;
  /** Stamp endedAt AND revokedAt — ending a session always revokes its token. */
  end(id: string, endedAt: string): Promise<ImpersonationSession | undefined>;
  activeForActor(actorId: string, now?: number): Promise<ImpersonationSession | undefined>;
  historyForActor(actorId: string): Promise<ImpersonationSession[]>;
  all(): Promise<ImpersonationSession[]>;
}

export function createInMemoryImpersonationStore(): ImpersonationStore {
  const byId = new Map<string, ImpersonationSession>();

  return {
    async create(input) {
      const session: ImpersonationSession = {
        id: `imp_${randomUUID()}`,
        revokedAt: null,
        ...input,
      };
      byId.set(session.id, session);
      return session;
    },
    async get(id) {
      return byId.get(id);
    },
    async end(id, endedAt) {
      const s = byId.get(id);
      if (!s) return undefined;
      s.endedAt = endedAt;
      s.revokedAt = s.revokedAt ?? endedAt;
      byId.set(id, s);
      return s;
    },
    async activeForActor(actorId, now = Date.now()) {
      const nowMs = now;
      return [...byId.values()].find(
        (s) => s.actorId === actorId && s.endedAt === null && new Date(s.endsAt).getTime() > nowMs,
      );
    },
    async historyForActor(actorId) {
      return [...byId.values()]
        .filter((s) => s.actorId === actorId)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    },
    async all() {
      return [...byId.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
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

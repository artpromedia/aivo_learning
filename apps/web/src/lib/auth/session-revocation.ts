/**
 * Server-side revocation for sealed web sessions (red team 4 Nov 2026, S6).
 *
 * Two kinds of entry:
 *   - a revoked session id (`sid`): sign-out, or an ended impersonation;
 *   - a per-user watermark: every session of that user ISSUED AT OR BEFORE
 *     the watermark is refused. identity-svc sets it on deactivation, role
 *     change and password reset (POST /api/internal/sessions/revoke), and it
 *     also covers cookies sealed before session ids existed.
 *
 * Entries live as long as the longest possible session, so the store never
 * grows without bound. Production uses Redis (REDIS_URL, the same instance
 * as the rate limiter) and fails CLOSED: no store, or a Redis error, means
 * the check is "unavailable", which every caller treats as revoked. The one
 * exception is the urgent safety notice (h4): see checkSessionRevocation and
 * resolveSession's `revocationOutage`. Outside production an in-process map
 * keeps local development and unit tests working.
 */
import { maxSessionLifetimeSeconds } from "./session-policy";

export interface SessionRevocationStore {
  revokeSession(sid: string, ttlSeconds: number): Promise<void>;
  revokeUserBefore(userId: string, atSeconds: number, ttlSeconds: number): Promise<void>;
  /** sid revoked, or issuedAt at/before the user's watermark. */
  isRevoked(input: { sid: string | null; userId: string; issuedAt: number | null }): Promise<boolean>;
}

/** The ioredis surface used here (and what test fakes implement). */
export interface RevocationRedisClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: "EX", seconds: number): Promise<unknown>;
}

const SID_KEY = (sid: string) => `aivo:web-session:revoked:${sid}`;
const USER_KEY = (userId: string) => `aivo:web-session:user-before:${userId}`;

const isProduction = () => process.env.NODE_ENV === "production";

export class MemoryRevocationStore implements SessionRevocationStore {
  private sids = new Map<string, number>();
  private users = new Map<string, { at: number; until: number }>();
  private now(): number {
    return Math.floor(Date.now() / 1000);
  }
  async revokeSession(sid: string, ttlSeconds: number): Promise<void> {
    this.sids.set(sid, this.now() + ttlSeconds);
  }
  async revokeUserBefore(userId: string, atSeconds: number, ttlSeconds: number): Promise<void> {
    const prev = this.users.get(userId);
    this.users.set(userId, { at: Math.max(prev?.at ?? 0, atSeconds), until: this.now() + ttlSeconds });
  }
  async isRevoked({ sid, userId, issuedAt }: { sid: string | null; userId: string; issuedAt: number | null }): Promise<boolean> {
    const now = this.now();
    if (sid) {
      const until = this.sids.get(sid);
      if (until && until > now) return true;
    }
    const mark = this.users.get(userId);
    if (mark && mark.until > now && (issuedAt == null || issuedAt <= mark.at)) return true;
    return false;
  }
}

export class RedisRevocationStore implements SessionRevocationStore {
  constructor(private client: RevocationRedisClient) {}
  async revokeSession(sid: string, ttlSeconds: number): Promise<void> {
    await this.client.set(SID_KEY(sid), "1", "EX", Math.max(1, ttlSeconds));
  }
  async revokeUserBefore(userId: string, atSeconds: number, ttlSeconds: number): Promise<void> {
    const prev = Number((await this.client.get(USER_KEY(userId))) ?? 0);
    const at = Math.max(Number.isFinite(prev) ? prev : 0, atSeconds);
    await this.client.set(USER_KEY(userId), String(at), "EX", Math.max(1, ttlSeconds));
  }
  async isRevoked({ sid, userId, issuedAt }: { sid: string | null; userId: string; issuedAt: number | null }): Promise<boolean> {
    if (sid && (await this.client.get(SID_KEY(sid))) !== null) return true;
    const mark = await this.client.get(USER_KEY(userId));
    if (mark === null) return false;
    const at = Number(mark);
    if (!Number.isFinite(at)) return true; // unreadable watermark → fail closed
    return issuedAt == null || issuedAt <= at;
  }
}

/** Production with no usable store: every check is "unavailable" (never "active"). */
const failClosedStore: SessionRevocationStore = {
  async revokeSession() {
    throw new Error("session revocation store unavailable");
  },
  async revokeUserBefore() {
    throw new Error("session revocation store unavailable");
  },
  async isRevoked() {
    throw new Error("session revocation store unavailable");
  },
};

let override: SessionRevocationStore | null = null;
let storePromise: Promise<SessionRevocationStore> | null = null;
const memory = new MemoryRevocationStore();

async function resolveStore(): Promise<SessionRevocationStore> {
  const url = process.env.REDIS_URL;
  if (!url) {
    if (isProduction()) {
      console.error(
        JSON.stringify({ level: "error", msg: "session_revocation_store_missing", detail: "REDIS_URL unset in production; sessions fail closed" }),
      );
      return failClosedStore;
    }
    return memory;
  }
  try {
    const mod = (await import("ioredis")) as unknown as { default?: new (u: string) => RevocationRedisClient };
    const Ctor = (mod.default ?? (mod as unknown as new (u: string) => RevocationRedisClient));
    return new RedisRevocationStore(new Ctor(url));
  } catch (err) {
    if (isProduction()) {
      console.error(JSON.stringify({ level: "error", msg: "session_revocation_store_init_failed", err: String(err) }));
      return failClosedStore;
    }
    return memory;
  }
}

async function store(): Promise<SessionRevocationStore> {
  if (override) return override;
  if (!storePromise) storePromise = resolveStore();
  return storePromise;
}

/** Tests only: swap the store (null restores env resolution). */
export function _setRevocationStoreForTests(s: SessionRevocationStore | null): void {
  override = s;
  storePromise = null;
}

/**
 * - "active": the store answered and the session is not revoked.
 * - "revoked": the store answered and the session is revoked.
 * - "unavailable": production could not ask (no REDIS_URL, Redis down). The
 *   session may or may not be revoked; callers refuse it, except the urgent
 *   safety notice (resolveSession `revocationOutage: "allow_unverified"`).
 */
export type RevocationVerdict = "active" | "revoked" | "unavailable";

export async function checkSessionRevocation(input: { sid: string | null; userId: string; issuedAt: number | null }): Promise<RevocationVerdict> {
  try {
    return (await (await store()).isRevoked(input)) ? "revoked" : "active";
  } catch (err) {
    if (isProduction()) {
      console.error(JSON.stringify({ level: "error", msg: "session_revocation_check_failed", err: String(err) }));
      return "unavailable";
    }
    return "active";
  }
}

/** Fail closed: anything but a definite "active" counts as revoked. */
export async function isSessionRevoked(input: { sid: string | null; userId: string; issuedAt: number | null }): Promise<boolean> {
  return (await checkSessionRevocation(input)) !== "active";
}

export async function revokeSessionId(sid: string): Promise<void> {
  await (await store()).revokeSession(sid, maxSessionLifetimeSeconds());
}

/** Refuse every session of `userId` issued at or before now. */
export async function revokeUserSessions(userId: string, atSeconds = Math.floor(Date.now() / 1000)): Promise<void> {
  await (await store()).revokeUserBefore(userId, atSeconds, maxSessionLifetimeSeconds());
}

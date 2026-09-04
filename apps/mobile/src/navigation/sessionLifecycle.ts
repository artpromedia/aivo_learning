/**
 * Session/navigation lifecycle authority.
 *
 * WHY THIS EXISTS (Mobile E2E run 33147208992): on iOS the whole session —
 * tokens, user, role, persisted navigation — lives in the Keychain, which
 * survives both Maestro's `clearState` and real app reinstalls. The shell used
 * to treat every session start identically, so an EXPLICIT sign-in (password,
 * PIN, MFA, role switch) re-restored the previous session's persisted trail
 * and unrelated learner flows all began on the same stale homework-session
 * screen. The same defect hits real households: a parent who signs out and
 * hands the device to a child expects the child's sign-in to start at the
 * child's home, not wherever the parent left off.
 *
 * The model here is data, not effect ordering:
 *
 *   • Every session declares its ORIGIN. Only `cold_restore` — the app
 *     relaunching with a still-valid persisted session — may restore a
 *     persisted trail. Every explicit sign-in and every role switch starts at
 *     the canonical role home, with nothing of the previous navigation one
 *     back-press away.
 *   • A monotonically increasing EPOCH marks every change of navigation
 *     authority (sign-in, sign-out, role switch, nav reset). A monotonically
 *     increasing GENERATION marks every explicit navigation inside a session.
 *     An asynchronous restore captures both when it starts and its result is
 *     DISCARDED if either moved before the read completed — a delayed
 *     SecureStore read can never overwrite navigation chosen after it began.
 *
 * This module is deliberately pure (no React, no storage imports) so the
 * lifecycle rules are unit-testable under the node test runner; the shell
 * injects the SecureStore read/remove at the call sites.
 */
import type { Role } from "@mobile/shared";
import {
  currentEntry,
  deserializeNav,
  pruneForRole,
  type NavState,
} from "./navState.ts";

/**
 * How the current session came to exist. The origin decides restoration
 * authority: `cold_restore` resumes, everything else starts fresh.
 */
export type SessionOrigin =
  | "cold_restore"
  | "explicit_password_sign_in"
  | "explicit_pin_sign_in"
  | "explicit_mfa_sign_in"
  | "role_switch";

/** The authority captured at the start of an async restore. */
export interface RestoreTicket {
  readonly epoch: number;
  readonly generation: number;
}

/**
 * The single source of truth for "who owns navigation right now".
 * Held in a ref by AppContext; every mutation is synchronous.
 */
export class SessionNavAuthority {
  #epoch = 0;
  #generation = 0;
  #origin: SessionOrigin | null = null;

  /** Null while signed out — no session has been established this process. */
  get origin(): SessionOrigin | null {
    return this.#origin;
  }

  get epoch(): number {
    return this.#epoch;
  }

  /** A session begins (any sign-in path, cold restore, role switch). */
  beginSession(origin: SessionOrigin): void {
    this.#epoch += 1;
    this.#origin = origin;
  }

  /** Sign-out / session expiry. Bumps the epoch so in-flight restores die. */
  endSession(): void {
    this.#epoch += 1;
    this.#origin = null;
  }

  /** Nav reset (session transitions) — a new navigation authority. */
  noteNavigationReset(): void {
    this.#epoch += 1;
  }

  /** Any explicit navigation: tap, deep link, push route, back. */
  noteExplicitNavigation(): void {
    this.#generation += 1;
  }

  /** Only a cold restore may resume a persisted trail. */
  mayRestorePersistedNav(): boolean {
    return this.#origin === "cold_restore";
  }

  /** Capture the authority at the moment an async restore starts. */
  beginRestore(): RestoreTicket {
    return { epoch: this.#epoch, generation: this.#generation };
  }

  /**
   * May a completed restore still apply? False the instant a newer authority
   * (epoch) or a newer explicit navigation (generation) exists — and false
   * outright if the session is no longer a cold restore.
   */
  mayApplyRestore(ticket: RestoreTicket): boolean {
    return (
      this.#origin === "cold_restore" &&
      this.#epoch === ticket.epoch &&
      this.#generation === ticket.generation
    );
  }
}

/**
 * Where the shell resumed from, per signed-in user AND role.
 *
 * Keyed by role as well as user because a multi-role account (ADR 0020) must
 * never come back into the *other* role's last screen — and because the
 * restored trail is re-validated against the current role's declared
 * destinations before it is rendered (`pruneForRole`), a stale or tampered
 * value can only ever collapse to the role's home.
 */
export const navStateKey = (userId: string, role: Role): string => `aivo.nav.${userId}.${role}`;

/**
 * Screens that must never be a persisted restore target: transient error /
 * recovery surfaces whose context (a failed deep link) cannot meaningfully
 * outlive the process. Auth and invite-gate surfaces never enter NavState at
 * all — they render while signed out — so they need no entry here.
 */
export const NON_PERSISTABLE_SCREENS: ReadonlySet<string> = new Set(["link-recovery"]);

/**
 * Whether the CURRENT top entry may be persisted. When it may not, the write
 * is skipped entirely — the previous persisted snapshot (the last stable
 * destination) stays authoritative, so a cold relaunch lands where the user
 * was before the transient surface, never on the transient surface itself.
 */
export function isPersistableNav(nav: NavState): boolean {
  return !NON_PERSISTABLE_SCREENS.has(currentEntry(nav).screen);
}

export type NavRestoreOutcome =
  /** Explicit session: canonical role home is the authority. Nothing was read. */
  | { kind: "fresh_authority" }
  /** Cold restore, but nothing valid was persisted → role home. */
  | { kind: "nothing_persisted" }
  /** The read completed but a newer epoch/generation won while it was in flight. */
  | { kind: "superseded" }
  /** Storage unavailable → role home, decision still complete. */
  | { kind: "unavailable" }
  /** Cold restore succeeded; `nav` is validated for the current role. */
  | { kind: "restored"; nav: NavState };

/**
 * Attempt the one navigation restore a session is entitled to.
 *
 * Rules (in order):
 *   1. Only a `cold_restore` session may restore — every explicit sign-in and
 *      role switch resolves `fresh_authority` WITHOUT touching storage.
 *   2. The authority (epoch + generation) is captured before the read; if
 *      either moved while the read was in flight, the result is `superseded`
 *      and must be discarded, never merged.
 *   3. A restored trail is validated against the CURRENT role's declared
 *      destinations (`pruneForRole`), and transient recovery surfaces are
 *      dropped from what may be re-entered.
 */
export async function attemptNavRestore(opts: {
  authority: SessionNavAuthority;
  key: string;
  read: (key: string) => Promise<string | null>;
  topLevel: ReadonlySet<string>;
  contextual: ReadonlySet<string>;
}): Promise<NavRestoreOutcome> {
  const { authority, key, read, topLevel, contextual } = opts;
  if (!authority.mayRestorePersistedNav()) return { kind: "fresh_authority" };
  const ticket = authority.beginRestore();
  let raw: string | null = null;
  try {
    raw = await read(key);
  } catch {
    return { kind: "unavailable" };
  }
  const restored = deserializeNav(raw);
  if (!restored) return { kind: "nothing_persisted" };
  if (!authority.mayApplyRestore(ticket)) return { kind: "superseded" };
  const restorableContextual = new Set(
    [...contextual].filter((s) => !NON_PERSISTABLE_SCREENS.has(s)),
  );
  const nav = pruneForRole(restored, topLevel, restorableContextual);
  // Belt and braces: pruneForRole keeps a transient screen only when a stale
  // persisted snapshot (written before the persist gate existed) roots a
  // destination with one. Never resume INTO a transient surface.
  if (!isPersistableNav(nav)) return { kind: "nothing_persisted" };
  return { kind: "restored", nav };
}

/**
 * Logout invalidation: remove exactly the signed-out user+role's persisted
 * trail. Never a global wipe — other household members' keys, the device
 * family memory and every unrelated Keychain item stay untouched. Removal
 * failing is tolerable: the origin gate alone already blocks the next
 * explicit sign-in from restoring.
 */
export async function invalidatePersistedNav(
  remove: (key: string) => Promise<void>,
  userId: string,
  role: Role,
): Promise<void> {
  try {
    await remove(navStateKey(userId, role));
  } catch {
    /* Keychain unavailable — the session-origin gate still blocks restoration. */
  }
}

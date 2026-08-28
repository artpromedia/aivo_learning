/**
 * Session/navigation lifecycle contract (run 33147208992 repair).
 *
 * The confirmed failure: on iOS the Keychain (expo-secure-store) survives
 * Maestro's clearState AND real sign-outs, so the persisted per-user+role
 * trail written by one session leaked into the next — multiple unrelated
 * learner flows all began on the same previously persisted homework-session
 * screen, and an explicit sign-in could be overwritten by a slow SecureStore
 * read that started before it.
 *
 * These tests pin the architecture that repairs it, at the same seam the
 * shell uses (navigation/sessionLifecycle.ts + navState.ts — no React, no
 * storage, no timers, no arbitrary delays):
 *
 *   A. cold relaunch while signed in restores an allowed prior screen
 *   B. logout → same learner PIN starts learner home, not the old session
 *   C. logout → same parent password starts parent home
 *   D. a delayed SecureStore read can never overwrite newer explicit nav
 *   E. role switch starts the new role's home, never the old role's screen
 *   F. logout invalidates exactly the current user/role navigation key
 *   G. a dismissed or invalid invite does not reappear on the next launch
 *   H. a valid pending invite survives only for its intended lifecycle
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  attemptNavRestore,
  invalidatePersistedNav,
  isPersistableNav,
  navStateKey,
  SessionNavAuthority,
  type SessionOrigin,
} from "../navigation/sessionLifecycle.ts";
import {
  currentEntry,
  initialNavState,
  navigate,
  serializeNav,
  type NavState,
} from "../navigation/navState.ts";
import { inviteHoldDisposition } from "../inviteGateModel.ts";
import { HOLD_TTL_MS, parsePendingInviteRecord } from "../pendingLinkContract.ts";

// ---------------------------------------------------------------------------
// Harness: a deterministic async store (resolved promises only — no timers).
// ---------------------------------------------------------------------------

function fakeStore(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  let reads = 0;
  return {
    map,
    get reads() {
      return reads;
    },
    read: async (k: string): Promise<string | null> => {
      reads += 1;
      return map.get(k) ?? null;
    },
    remove: async (k: string): Promise<void> => {
      map.delete(k);
    },
  };
}

/** A read whose completion the test controls — the "delayed Keychain read". */
function deferredRead() {
  let resolve!: (v: string | null) => void;
  const promise = new Promise<string | null>((r) => {
    resolve = r;
  });
  return { read: () => promise, resolve };
}

// Synthetic role sets in the shape destinations.ts produces. link-recovery is
// contextual for every role, exactly as in the real registry.
const LEARNER_TOP: ReadonlySet<string> = new Set(["home", "lessons", "quizzes", "messages"]);
const LEARNER_CTX: ReadonlySet<string> = new Set(["homework-session", "stage", "link-recovery"]);
const PARENT_TOP: ReadonlySet<string> = new Set(["home", "learners", "sessions", "reports"]);
const PARENT_CTX: ReadonlySet<string> = new Set(["learner-detail", "onboarding", "link-recovery"]);
const TEACHER_TOP: ReadonlySet<string> = new Set(["home", "students", "gradebook"]);
const TEACHER_CTX: ReadonlySet<string> = new Set(["learner-detail", "iep-create", "link-recovery"]);

/** The stale trail every contaminated E2E flow kept waking up on. */
function homeworkTrail(): NavState {
  const atLessons = navigate(initialNavState("home"), "lessons", LEARNER_TOP);
  return navigate(atLessons, "homework-session", LEARNER_TOP);
}

// ---------------------------------------------------------------------------
// The authority itself
// ---------------------------------------------------------------------------

test("only cold_restore may restore persisted navigation", () => {
  const explicit: SessionOrigin[] = [
    "explicit_password_sign_in",
    "explicit_pin_sign_in",
    "explicit_mfa_sign_in",
    "role_switch",
  ];
  for (const origin of explicit) {
    const a = new SessionNavAuthority();
    a.beginSession(origin);
    assert.equal(a.mayRestorePersistedNav(), false, `${origin} must not restore`);
  }
  const cold = new SessionNavAuthority();
  assert.equal(cold.mayRestorePersistedNav(), false, "signed out: nothing to restore");
  cold.beginSession("cold_restore");
  assert.equal(cold.mayRestorePersistedNav(), true);
});

test("epoch increases monotonically across every authority transition", () => {
  const a = new SessionNavAuthority();
  const seen: number[] = [a.epoch];
  a.beginSession("explicit_password_sign_in");
  seen.push(a.epoch);
  a.noteNavigationReset(); // resetNav
  seen.push(a.epoch);
  a.endSession(); // logout
  seen.push(a.epoch);
  a.beginSession("explicit_pin_sign_in");
  seen.push(a.epoch);
  a.beginSession("role_switch");
  seen.push(a.epoch);
  for (let i = 1; i < seen.length; i++) {
    assert.ok(seen[i] > seen[i - 1], `epoch must strictly increase (step ${i})`);
  }
});

// ---------------------------------------------------------------------------
// A — cold relaunch while still signed in restores an allowed prior screen
// ---------------------------------------------------------------------------

test("A: cold relaunch restores the persisted trail for the same user+role", async () => {
  const key = navStateKey("liam", "learner");
  const store = fakeStore({ [key]: serializeNav(homeworkTrail()) });
  const authority = new SessionNavAuthority();
  authority.beginSession("cold_restore");

  const outcome = await attemptNavRestore({
    authority,
    key,
    read: store.read,
    topLevel: LEARNER_TOP,
    contextual: LEARNER_CTX,
  });
  assert.equal(outcome.kind, "restored");
  assert.equal(currentEntry(outcome.nav).screen, "homework-session");
});

test("A: a restored trail is validated against the CURRENT role", async () => {
  // A parent trail restored into a learner session collapses to home — a
  // stack entry is not authority.
  const parentTrail = navigate(
    navigate(initialNavState("home"), "learners", PARENT_TOP),
    "learner-detail",
    PARENT_TOP,
  );
  const key = navStateKey("liam", "learner");
  const store = fakeStore({ [key]: serializeNav(parentTrail) });
  const authority = new SessionNavAuthority();
  authority.beginSession("cold_restore");

  const outcome = await attemptNavRestore({
    authority,
    key,
    read: store.read,
    topLevel: LEARNER_TOP,
    contextual: LEARNER_CTX,
  });
  assert.equal(outcome.kind, "restored");
  assert.equal(currentEntry(outcome.nav).screen, "home");
});

test("A: a transient recovery surface is never a relaunch destination", async () => {
  const withRecovery = navigate(
    navigate(initialNavState("home"), "lessons", LEARNER_TOP),
    "link-recovery",
    LEARNER_TOP,
  );
  // The persist gate refuses to write it in the first place…
  assert.equal(isPersistableNav(withRecovery), false);
  assert.equal(isPersistableNav(homeworkTrail()), true);

  // …and a stale pre-gate snapshot restores to the stable screen beneath it.
  const key = navStateKey("liam", "learner");
  const store = fakeStore({ [key]: serializeNav(withRecovery) });
  const authority = new SessionNavAuthority();
  authority.beginSession("cold_restore");
  const outcome = await attemptNavRestore({
    authority,
    key,
    read: store.read,
    topLevel: LEARNER_TOP,
    contextual: LEARNER_CTX,
  });
  assert.equal(outcome.kind, "restored");
  assert.equal(currentEntry(outcome.nav).screen, "lessons");
});

// ---------------------------------------------------------------------------
// B / C — logout followed by an explicit sign-in starts at the role home
// ---------------------------------------------------------------------------

test("B: logout → same learner PIN starts learner home, not the old homework session", async () => {
  const key = navStateKey("liam", "learner");
  const store = fakeStore();
  const authority = new SessionNavAuthority();

  // Session 1: explicit PIN sign-in, learner works into a homework session,
  // the trail persists (the app's persist effect, modelled directly).
  authority.beginSession("explicit_pin_sign_in");
  const first = await attemptNavRestore({
    authority,
    key,
    read: store.read,
    topLevel: LEARNER_TOP,
    contextual: LEARNER_CTX,
  });
  assert.equal(first.kind, "fresh_authority");
  authority.noteExplicitNavigation();
  const working = homeworkTrail();
  assert.equal(isPersistableNav(working), true);
  store.map.set(key, serializeNav(working));

  // Logout: the user+role key is invalidated and the epoch moves.
  await invalidatePersistedNav(store.remove, "liam", "learner");
  authority.endSession();
  assert.equal(store.map.has(key), false, "logout must remove the user+role nav key");

  // Session 2: the SAME learner enters the SAME PIN. Learner home — always.
  authority.beginSession("explicit_pin_sign_in");
  const second = await attemptNavRestore({
    authority,
    key,
    read: store.read,
    topLevel: LEARNER_TOP,
    contextual: LEARNER_CTX,
  });
  assert.equal(second.kind, "fresh_authority");
});

test("B: an explicit PIN sign-in never even reads persisted navigation", async () => {
  // Defense in depth: even when the stale trail SURVIVES (Keychain outlived a
  // crash before invalidation could run), an explicit session must not look.
  const key = navStateKey("liam", "learner");
  const store = fakeStore({ [key]: serializeNav(homeworkTrail()) });
  const authority = new SessionNavAuthority();
  authority.beginSession("explicit_pin_sign_in");

  const outcome = await attemptNavRestore({
    authority,
    key,
    read: store.read,
    topLevel: LEARNER_TOP,
    contextual: LEARNER_CTX,
  });
  assert.equal(outcome.kind, "fresh_authority");
  assert.equal(store.reads, 0, "explicit sign-in must not read the persisted trail");
});

test("C: logout → same parent password starts parent home", async () => {
  const key = navStateKey("dana", "parent");
  const store = fakeStore();
  const authority = new SessionNavAuthority();

  authority.beginSession("explicit_password_sign_in");
  authority.noteExplicitNavigation();
  const deep = navigate(
    navigate(initialNavState("home"), "learners", PARENT_TOP),
    "learner-detail",
    PARENT_TOP,
  );
  store.map.set(key, serializeNav(deep));

  await invalidatePersistedNav(store.remove, "dana", "parent");
  authority.endSession();

  authority.beginSession("explicit_password_sign_in");
  const outcome = await attemptNavRestore({
    authority,
    key,
    read: store.read,
    topLevel: PARENT_TOP,
    contextual: PARENT_CTX,
  });
  assert.equal(outcome.kind, "fresh_authority");
  assert.equal(store.reads, 0);
});

test("C: an explicit MFA sign-in is as fresh as a password sign-in", async () => {
  const key = navStateKey("dana", "parent");
  const store = fakeStore({ [key]: serializeNav(initialNavState("reports")) });
  const authority = new SessionNavAuthority();
  authority.beginSession("explicit_mfa_sign_in");
  const outcome = await attemptNavRestore({
    authority,
    key,
    read: store.read,
    topLevel: PARENT_TOP,
    contextual: PARENT_CTX,
  });
  assert.equal(outcome.kind, "fresh_authority");
});

// ---------------------------------------------------------------------------
// D — a delayed SecureStore read can never overwrite newer navigation
// ---------------------------------------------------------------------------

test("D: a restore superseded by explicit navigation is discarded (generation)", async () => {
  const authority = new SessionNavAuthority();
  authority.beginSession("cold_restore");
  const { read, resolve } = deferredRead();

  const pending = attemptNavRestore({
    authority,
    key: navStateKey("liam", "learner"),
    read,
    topLevel: LEARNER_TOP,
    contextual: LEARNER_CTX,
  });

  // While the Keychain read is in flight, a deep link / user tap lands.
  authority.noteExplicitNavigation();
  resolve(serializeNav(homeworkTrail()));

  const outcome = await pending;
  assert.equal(outcome.kind, "superseded");
});

test("D: a restore superseded by a NEW SESSION is discarded (epoch)", async () => {
  const authority = new SessionNavAuthority();
  authority.beginSession("cold_restore");
  const { read, resolve } = deferredRead();

  const pending = attemptNavRestore({
    authority,
    key: navStateKey("liam", "learner"),
    read,
    topLevel: LEARNER_TOP,
    contextual: LEARNER_CTX,
  });

  // The user signs out and back in while the read is still in flight. The
  // read then resolves with the OLD trail — it must die on the epoch check
  // even though no explicit navigation happened in between.
  authority.endSession();
  authority.beginSession("explicit_pin_sign_in");
  resolve(serializeNav(homeworkTrail()));

  const outcome = await pending;
  assert.equal(outcome.kind, "superseded");
});

test("D: an undisturbed cold restore still applies (no false positives)", async () => {
  const authority = new SessionNavAuthority();
  authority.beginSession("cold_restore");
  const { read, resolve } = deferredRead();
  const pending = attemptNavRestore({
    authority,
    key: navStateKey("liam", "learner"),
    read,
    topLevel: LEARNER_TOP,
    contextual: LEARNER_CTX,
  });
  resolve(serializeNav(homeworkTrail()));
  const outcome = await pending;
  assert.equal(outcome.kind, "restored");
});

// ---------------------------------------------------------------------------
// E — role switch
// ---------------------------------------------------------------------------

test("E: role switch starts the new role's home and reads nothing", async () => {
  const store = fakeStore({
    // BOTH roles have persisted trails — neither may restore across a switch.
    [navStateKey("dana", "parent")]: serializeNav(
      navigate(initialNavState("home"), "learner-detail", PARENT_TOP),
    ),
    [navStateKey("dana", "teacher")]: serializeNav(
      navigate(initialNavState("home"), "gradebook", TEACHER_TOP),
    ),
  });
  const authority = new SessionNavAuthority();
  authority.beginSession("cold_restore"); // parent session, restored normally

  authority.beginSession("role_switch"); // → teacher
  const outcome = await attemptNavRestore({
    authority,
    key: navStateKey("dana", "teacher"),
    read: store.read,
    topLevel: TEACHER_TOP,
    contextual: TEACHER_CTX,
  });
  assert.equal(outcome.kind, "fresh_authority");
  assert.equal(store.reads, 0);
});

test("E: the old role's in-flight restore dies at the switch", async () => {
  const authority = new SessionNavAuthority();
  authority.beginSession("cold_restore");
  const { read, resolve } = deferredRead();
  const pending = attemptNavRestore({
    authority,
    key: navStateKey("dana", "parent"),
    read,
    topLevel: PARENT_TOP,
    contextual: PARENT_CTX,
  });
  authority.beginSession("role_switch");
  resolve(serializeNav(navigate(initialNavState("home"), "learner-detail", PARENT_TOP)));
  const outcome = await pending;
  assert.equal(outcome.kind, "superseded");
});

// ---------------------------------------------------------------------------
// F — logout invalidation is exact, never a global wipe
// ---------------------------------------------------------------------------

test("F: logout removes exactly the current user/role key", async () => {
  const store = fakeStore({
    [navStateKey("liam", "learner")]: serializeNav(homeworkTrail()),
    [navStateKey("dana", "parent")]: serializeNav(initialNavState("home")),
    [navStateKey("mia", "learner")]: serializeNav(initialNavState("home")),
    "aivo.pendingDeepLink.v1": "{}",
  });
  await invalidatePersistedNav(store.remove, "liam", "learner");
  assert.equal(store.map.has(navStateKey("liam", "learner")), false);
  assert.equal(store.map.has(navStateKey("dana", "parent")), true, "other users' keys survive");
  assert.equal(store.map.has(navStateKey("mia", "learner")), true, "siblings' keys survive");
  assert.equal(store.map.has("aivo.pendingDeepLink.v1"), true, "unrelated records survive");
});

test("F: a failed removal is tolerated — the origin gate still blocks restore", async () => {
  const authority = new SessionNavAuthority();
  await invalidatePersistedNav(async () => {
    throw new Error("keychain unavailable");
  }, "liam", "learner"); // must not throw
  authority.beginSession("explicit_pin_sign_in");
  assert.equal(authority.mayRestorePersistedNav(), false);
});

// ---------------------------------------------------------------------------
// G — a dismissed or invalid invite does not reappear on the next launch
// ---------------------------------------------------------------------------

test("G: terminal invite outcomes clear the persisted hold", () => {
  for (const reason of ["invalid", "unknown", "expired", "consumed", "revoked"]) {
    assert.equal(inviteHoldDisposition(reason), "clear_hold", reason);
  }
});

test("G: transient and live invite outcomes retain the hold", () => {
  for (const reason of ["identity_valid", "collaboration", "offline", "server_error", "rate_limited"]) {
    assert.equal(inviteHoldDisposition(reason), "retain", reason);
  }
});

test("G: a cleared or malformed persisted record never reopens the gate", () => {
  assert.equal(parsePendingInviteRecord(null), null, "dismissed → cleared → nothing to reopen");
  assert.equal(parsePendingInviteRecord(undefined), null);
  assert.equal(parsePendingInviteRecord("not json"), null);
  assert.equal(parsePendingInviteRecord(JSON.stringify({ token: 42, receivedAt: "x" })), null);
  assert.equal(parsePendingInviteRecord(JSON.stringify({ token: "t" })), null, "no receivedAt");
});

// ---------------------------------------------------------------------------
// H — a valid pending invite survives only for its intended lifecycle
// ---------------------------------------------------------------------------

test("H: a well-formed hold is returned while inside its TTL", () => {
  const receivedAt = "2026-08-28T12:00:00.000Z";
  const at = Date.parse(receivedAt);
  const raw = JSON.stringify({ token: "inv-token-1", receivedAt });
  assert.equal(parsePendingInviteRecord(raw, at + 1000), "inv-token-1");
  assert.equal(parsePendingInviteRecord(raw, at + HOLD_TTL_MS), "inv-token-1", "TTL boundary is inclusive");
});

test("H: the hold expires after its TTL", () => {
  const receivedAt = "2026-08-28T12:00:00.000Z";
  const at = Date.parse(receivedAt);
  const raw = JSON.stringify({ token: "inv-token-1", receivedAt });
  assert.equal(parsePendingInviteRecord(raw, at + HOLD_TTL_MS + 1), null);
  assert.equal(parsePendingInviteRecord(JSON.stringify({ token: "t", receivedAt: "garbage" })), null);
});

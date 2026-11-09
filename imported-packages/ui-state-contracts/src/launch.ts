/**
 * Launch normalizer (board S5 + doc 08 §5) — ONE pure function, no UI.
 *
 * Truth for the inputs stays in apps/mobile/src/navigation/sessionLifecycle.ts
 * (`SessionOrigin`, `NavRestoreOutcome`); the shapes are structural here so
 * this package stays dependency-free and web can table-test the same rows.
 * The decision is observable only through the landing screen's existing root
 * identifier — the normalizer adds no surface of its own.
 */
import type { InviteGateState } from "./invite";

export type SessionOrigin =
  | "cold_restore"
  | "explicit_password_sign_in"
  | "explicit_pin_sign_in"
  | "explicit_mfa_sign_in"
  | "role_switch";

export type NavRestoreOutcome<Nav = unknown> =
  | { kind: "fresh_authority" }
  | { kind: "nothing_persisted" }
  | { kind: "superseded" }
  | { kind: "unavailable" }
  | { kind: "restored"; nav: Nav };

export interface LaunchInput<Role = string, Nav = unknown> {
  session: { valid: boolean; role: Role } | null | "corrupt";
  origin: SessionOrigin | null;
  heldInvite: { token: string } | null | "corrupt";
  /** Only read for cold_restore sessions. */
  restoreOutcome: NavRestoreOutcome<Nav> | null;
  online: boolean;
}

export type LaunchDecision<Role = string, Nav = unknown> =
  | { screen: "sign-in"; note?: "persistence-cleared" } // → auth-root-signed-out (+ note)
  | { screen: "role-home"; role: Role; queuedInvite?: boolean } // held invite never hijacks a valid session
  | { screen: "restored"; nav: Nav } // pruneForRole-validated; transients never re-entered
  | { screen: "invite-gate"; state: InviteGateState } // always re-probe — never last run's branch
  | { screen: "recovery"; kind: string }; // RecoveryKind → sign-out lifecycle → sign-in

/** S5 rows 1–9. First match wins; offline changes surface behavior (probe branch, banners), not the shape. */
export function normalizeLaunchState<Role, Nav>(
  i: LaunchInput<Role, Nav>,
): LaunchDecision<Role, Nav> {
  // Row 8 — corrupted persistence: treat every store as absent, say so once, delete nothing else.
  if (i.session === "corrupt" || i.heldInvite === "corrupt") {
    return { screen: "sign-in", note: "persistence-cleared" };
  }
  // Rows 1 & 5–7 — no session: a held invite always re-probes (the probe names
  // the branch, offline included); a decided token was cleared at decision time.
  if (i.session === null) {
    return i.heldInvite ? { screen: "invite-gate", state: "probing" } : { screen: "sign-in" };
  }
  // Row 9 — session present but dead: honest recovery, then the sign-out lifecycle.
  if (!i.session.valid) return { screen: "recovery", kind: "session-expired" };
  const queuedInvite = i.heldInvite != null || undefined;
  // Row 3 — explicit sign-in / role switch: canonical role home, storage NOT read.
  if (i.origin !== "cold_restore") return { screen: "role-home", role: i.session.role, queuedInvite };
  // Rows 2 & 4 — cold restore: exactly one restore attempt; only "restored" leaves home.
  const r = i.restoreOutcome;
  if (r && r.kind === "restored") return { screen: "restored", nav: r.nav };
  // nothing_persisted | unavailable | superseded | fresh_authority | null → role home.
  return { screen: "role-home", role: i.session.role, queuedInvite };
}

/** Analytics on state ENTRY (no learner-sensitive payloads). */
export function launchDecisionEvent(
  i: LaunchInput<unknown, unknown>,
  d: LaunchDecision<unknown, unknown>,
): {
  name: "launch_decision";
  origin: SessionOrigin | "none";
  decision: LaunchDecision["screen"];
  restoreOutcome: NavRestoreOutcome["kind"] | "none";
  online: boolean;
} {
  return {
    name: "launch_decision",
    origin: i.origin ?? "none",
    decision: d.screen,
    restoreOutcome: i.restoreOutcome?.kind ?? "none",
    online: i.online,
  };
}

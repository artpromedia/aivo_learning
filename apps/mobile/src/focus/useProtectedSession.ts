/**
 * useProtectedSession — the ONE protected-session adapter (Phase 14).
 *
 * Every guided learner activity (tutor lesson, tutor homework, homework
 * chat, quiz taking, baseline assessment) wires its REAL lifecycle into
 * this single hook instead of copy-pasting lock effects per screen:
 *
 *   const focus = useProtectedSession({ sessionType, learnerId, sessionRef, active });
 *   … focus.complete() on verified completion; focus.exit() on exit-and-save.
 *
 * Behavior:
 *  - Protection engages ONLY when the synced Focus policy protects the
 *    session type AND entitlement grants (shouldProtectSession) — list and
 *    browsing screens stay at literal zero cost.
 *  - ONE NATIVE OWNER (audit F08): where the legacy Lesson Lock stack
 *    governs (enrolled + lessonLock policy enabled — the managed Pad), it
 *    owns the OS lock byte-for-byte — engage-first, offline pair-cancel,
 *    unlockOn: "lesson_complete" keep semantics, teacher override — and
 *    the v2 Focus session runs as an external-owner OBSERVER (server
 *    registration, guard, honest display; never a second releaser).
 *    Everywhere else the v2 machine owns the platform protection and the
 *    legacy delegate is not invoked at all.
 *  - exit() returns the OWNER's verdict ("released" | "kept"): under the
 *    Pad policy's unlockOn "lesson_complete" the device stays locked to
 *    AIVO after an exit-and-save (the learner lands on the in-app home)
 *    while the v2 focus session settles its own guard scope with reason
 *    "session_end" — without tearing down the kept lock.
 *  - No auto-release on unmount: guard-allowed excursions (scratch pad,
 *    calm space, accessibility supports) unmount the activity screen while
 *    the session legitimately continues. Ending is always explicit
 *    (complete / exit / adult release / expiry / recovery).
 */
import * as React from "react";
import { useLessonLock } from "@mobile/lessonLock/LessonLockProvider";
import type { FocusCapability, ProtectedSessionType } from "./contract.ts";
import { shouldProtectSession } from "./agentCore.ts";
import type { FocusBeginRefusal } from "./focusSessionMachine.ts";
import {
  useFocusEntitlement,
  useFocusPolicy,
  useFocusSession,
} from "./FocusDeviceAgentProvider";

export interface UseProtectedSessionInput {
  sessionType: ProtectedSessionType;
  learnerId: string | null;
  /** The REAL activity session reference (lesson-shell/homework/quiz/baseline id). */
  sessionRef: string | null;
  /** True while the activity is genuinely in progress. */
  active: boolean;
}

export type ProtectionLevel = "none" | "engaging" | "protected" | "degraded";

export interface ProtectedSessionHandle {
  /** Honest protection level for THIS activity's focus session. */
  protection: ProtectionLevel;
  /** The OS-verified capability backing the protection (never assumed). */
  capability: FocusCapability | null;
  /** Why protection refused to engage (typed; null when none/engaged). */
  refusal: FocusBeginRefusal | null;
  /**
   * TRUE while MY session's release could not be verified: the platform may
   * still hold the device, and the surface must show the adult-recovery
   * chrome rather than any ended-state claim.
   */
  recoveryRequired: boolean;
  /**
   * Emergency assistance must be rendered right now. Always true — exposed
   * so surfaces bind their emergency affordance to the machine's invariant
   * instead of re-deriving (and inevitably narrowing) it locally.
   */
  emergencyAvailable: true;
  /** Verified completion → release everything. */
  complete(): Promise<void>;
  /** Exit-and-save → releases v2; legacy Pad lock may honestly stay "kept". */
  exit(): Promise<"released" | "kept">;
  /** Approved break (policy allowance). */
  startBreak(): Promise<boolean>;
  endBreak(): Promise<void>;
}

const LEGACY_TYPES: ReadonlySet<ProtectedSessionType> = new Set([
  "tutor_lesson",
  "tutor_homework",
]);

export function useProtectedSession(input: UseProtectedSessionInput): ProtectedSessionHandle {
  const { sessionType, learnerId, sessionRef, active } = input;
  const focus = useFocusSession();
  const policy = useFocusPolicy();
  const entitlement = useFocusEntitlement();
  const legacy = useLessonLock();

  const useLegacy = LEGACY_TYPES.has(sessionType);
  const protectV2 = shouldProtectSession(policy?.config ?? null, entitlement, sessionType);
  // ONE native owner (audit F08). The legacy v1 Lesson Lock stack GOVERNS
  // exactly when its own gate is on (enrolled + lessonLock policy enabled —
  // the managed Pad). Then it owns engage/keep/release of the OS lock
  // byte-for-byte (unlockOn "lesson_complete" keep semantics included) and
  // the v2 session runs as an EXTERNAL-owner observer: server registration,
  // guard, breaks and honest display, but never a second releaser of the
  // shared lock. Everywhere else the v2 machine is the one owner and the
  // legacy delegate is not invoked at all — two controllers independently
  // releasing (or keeping) the same native lock was the F08 defect.
  const legacyGoverns = useLegacy && legacy.enabled;

  const focusRef = React.useRef(focus);
  focusRef.current = focus;
  const legacyRef = React.useRef(legacy);
  legacyRef.current = legacy;

  // Engage on activity start. Both paths are idempotent per sessionRef, so
  // re-renders and effect re-runs are harmless.
  React.useEffect(() => {
    if (!active || !sessionRef || !learnerId) return;
    if (legacyGoverns) {
      void legacyRef.current.beginLesson(learnerId, sessionRef);
    }
    if (protectV2) {
      void focusRef.current.begin({
        learnerId,
        sessionType,
        sessionRef,
        nativeOwner: legacyGoverns ? "external" : "machine",
      });
    }
  }, [active, sessionRef, learnerId, sessionType, legacyGoverns, protectV2]);

  const complete = React.useCallback(async () => {
    if (legacyGoverns) await legacyRef.current.completeLesson();
    await focusRef.current.complete();
  }, [legacyGoverns]);

  const exit = React.useCallback(async (): Promise<"released" | "kept"> => {
    // The OWNER decides the verdict. Under the legacy keep policy an
    // exit-and-save honestly returns "kept" — and the v2 endEarly() below
    // settles only its own guard scope (external owner), so the kept OS
    // lock is no longer torn down behind the owner's back (audit F08).
    let verdict: "released" | "kept" = "released";
    if (legacyGoverns) verdict = await legacyRef.current.endSession();
    await focusRef.current.endEarly();
    return verdict;
  }, [legacyGoverns]);

  const startBreak = React.useCallback(() => focusRef.current.startBreak(), []);
  const endBreak = React.useCallback(() => focusRef.current.endBreak(), []);

  const snapshot = focus.snapshot;
  const mine = snapshot.session !== null && snapshot.session.sessionRef === sessionRef;
  let protection: ProtectionLevel = "none";
  if (mine) {
    switch (snapshot.state) {
      case "active":
      case "break":
      case "release_requested":
      case "release_delivered":
        // Honest downgrade label only when the verified mode fell BELOW the
        // requested one — a guard-only session running exactly as the
        // policy requested is full (in-app) protection, not a downgrade.
        protection =
          snapshot.session?.verifiedCapability === "in_app_focus_only" &&
          snapshot.session.requestedCapability !== "in_app_focus_only"
            ? "degraded"
            : "protected";
        break;
      case "degraded":
        protection = "degraded";
        break;
      case "engaging_internal_guard":
      case "engaging_platform_protection":
      case "awaiting_platform_confirmation":
      case "platform_verified":
      case "registering_server":
        protection = "engaging";
        break;
      default:
        protection = "none";
    }
  }

  return {
    protection,
    capability: mine ? snapshot.session?.verifiedCapability ?? null : null,
    refusal: snapshot.refusal,
    recoveryRequired: mine && snapshot.recoveryRequired,
    emergencyAvailable: true,
    complete,
    exit,
    startBreak,
    endBreak,
  };
}

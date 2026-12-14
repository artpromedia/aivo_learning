/**
 * Lesson Lock controller — the pure state machine behind the AIVO Pad's
 * flagship behavior. No React, no native imports: every effect (native lock,
 * server API, offline queue, policy lookup) is injected, so the whole
 * lifecycle is unit-tested under Node (src/__tests__/lesson-lock.test.ts).
 *
 * Lifecycle:
 *   idle ──beginLesson──▶ locked | pinned | unavailable ──completeLesson/endSession/override──▶ idle
 *
 * Truthfulness invariants:
 *  - ENGAGE FIRST: the native lock engages before the server write; a Pad with
 *    no signal still locks (the server row catches up via the offline queue).
 *  - Overrides are SERVER-VERIFIED only — the exit passcode never lives on the
 *    device, so an offline override is honestly refused as "offline".
 *  - Offline pair-cancel: a start that never reached the server is dropped
 *    from the queue when its lesson completes offline (nothing to unlock
 *    server-side); a start that DID reach the server always gets its matching
 *    complete (queued if need be).
 *  - The server is authoritative: adoptServerSession() reconciles the device
 *    with the active lock_session reported by /api/devices/sync — an admin
 *    override from the console unlocks the Pad on its next sync, and a
 *    rebooted Pad re-engages an in-flight lock.
 */

export type LessonLockMode = "lock_task" | "screen_pinning" | "unavailable";
export type LockPhase = "idle" | "locked" | "pinned" | "unavailable";

function phaseForMode(mode: LessonLockMode): Exclude<LockPhase, "idle"> {
  if (mode === "lock_task") return "locked";
  if (mode === "screen_pinning") return "pinned";
  return "unavailable";
}

export interface LessonLockPolicy {
  enabled: boolean;
  lockOnSessionStart: boolean;
  unlockOn: "lesson_complete" | "session_end";
  allowTeacherOverride: boolean;
  maxSessionMinutes: number | null;
}

export interface LockStateSnapshot {
  phase: LockPhase;
  mode: LessonLockMode | null;
  lessonRef: string | null;
  learnerId: string | null;
  /** Server lock_session id — null while the start is still queued offline. */
  sessionId: string | null;
}

export interface ServerLockSession {
  id: string;
  lessonRef: string;
  learnerId: string;
}

export type StartResult = { ok: true; sessionId: string } | { ok: false; transient: boolean };

export interface LessonLockDeps {
  /** Current lessonLock policy from the last device sync; null = none synced. */
  policy(): LessonLockPolicy | null;
  native: {
    engage(): Promise<LessonLockMode>;
    release(): Promise<void>;
  };
  api: {
    startSession(learnerId: string, lessonRef: string): Promise<StartResult>;
    completeSession(sessionId: string): Promise<{ ok: boolean; transient: boolean }>;
    overrideSession(sessionId: string, passcode: string): Promise<"released" | "denied" | "offline">;
  };
  queue: {
    enqueueStart(learnerId: string, lessonRef: string): Promise<void>;
    enqueueComplete(sessionId: string): Promise<void>;
    /** Drop a queued (never-sent) start — offline pair-cancellation. */
    cancelStart(lessonRef: string): Promise<boolean>;
  };
  onChange?(state: LockStateSnapshot): void;
}

export type OverrideResult = "released" | "denied" | "offline" | "not_locked";

export class LessonLockController {
  private state: LockStateSnapshot = { phase: "idle", mode: null, lessonRef: null, learnerId: null, sessionId: null };
  private readonly deps: LessonLockDeps;

  // Explicit assignment (not a TS parameter property) so the file runs under
  // node --experimental-strip-types in unit tests.
  constructor(deps: LessonLockDeps) {
    this.deps = deps;
  }

  snapshot(): LockStateSnapshot {
    return { ...this.state };
  }

  private setState(next: LockStateSnapshot): void {
    this.state = next;
    this.deps.onChange?.(this.snapshot());
  }

  /**
   * A lesson session started. Engages the native lock FIRST, then reports the
   * lock session to the server (queued when unreachable) ONLY when the OS
   * actually engaged `lock_task` or `screen_pinning`. When `engage()` returns
   * `unavailable`, records `phase: "unavailable"` honestly and never claims
   * the device is locked (F14 / FD-04).
   */
  async beginLesson(learnerId: string, lessonRef: string): Promise<boolean> {
    const policy = this.deps.policy();
    if (!policy?.enabled || !policy.lockOnSessionStart) return false;
    if (this.state.phase !== "idle" && this.state.lessonRef === lessonRef) {
      return this.state.phase !== "unavailable";
    }

    const mode = await this.deps.native.engage();
    const phase = phaseForMode(mode);
    this.setState({ phase, mode, lessonRef, learnerId, sessionId: null });
    if (mode === "unavailable") return false;

    const started = await this.deps.api.startSession(learnerId, lessonRef);
    if (started.ok) {
      this.setState({ ...this.state, sessionId: started.sessionId });
    } else if (started.transient) {
      await this.deps.queue.enqueueStart(learnerId, lessonRef);
    }
    return true;
  }

  /** The lesson completed — report, then release. Always unlocks. */
  async completeLesson(): Promise<void> {
    if (this.state.phase === "idle") return;
    const { sessionId, lessonRef, phase } = this.state;
    if (sessionId) {
      const res = await this.deps.api.completeSession(sessionId);
      if (!res.ok && res.transient) await this.deps.queue.enqueueComplete(sessionId);
    } else if (lessonRef && phase !== "unavailable") {
      // The start never reached the server — cancel the queued pair instead of
      // replaying a lock nobody is in.
      await this.deps.queue.cancelStart(lessonRef);
    }
    await this.releaseToIdle();
  }

  /**
   * The learner ended the session early (exit & save). Under
   * unlockOn: "session_end" this unlocks like a completion; under
   * "lesson_complete" the device STAYS locked/pinned to AIVO (the learner is
   * back on the in-app home — teacher override or expiry lifts the lock).
   * When native lock was unavailable, returns to idle immediately.
   * Returns "released" | "kept".
   */
  async endSession(): Promise<"released" | "kept"> {
    if (this.state.phase === "idle") return "released";
    if (this.state.phase === "unavailable") {
      await this.releaseToIdle();
      return "released";
    }
    const policy = this.deps.policy();
    if (policy && policy.unlockOn === "lesson_complete") return "kept";
    await this.completeLesson();
    return "released";
  }

  /** Teacher/parent override — server-verified passcode only. */
  async requestOverride(passcode: string): Promise<OverrideResult> {
    if (this.state.phase !== "locked" && this.state.phase !== "pinned") return "not_locked";
    const { sessionId } = this.state;
    // No server session yet (start still queued) → the server cannot verify
    // the passcode. Honest refusal; connectivity is required to override.
    if (!sessionId) return "offline";
    const res = await this.deps.api.overrideSession(sessionId, passcode);
    if (res === "released") await this.releaseToIdle();
    return res;
  }

  /**
   * Reconcile with the server's active lock_session (from /api/devices/sync).
   *  - Server has an active lock and we're idle → engage (reboot recovery),
   *    recording the real mode (`locked` | `pinned` | `unavailable`).
   *  - Server has NO active lock but we hold a server-known session
   *    → it was overridden/expired remotely → release.
   *  - Ids fill in when a queued start has since flushed.
   */
  async adoptServerSession(session: ServerLockSession | null): Promise<void> {
    if (session) {
      if (this.state.phase === "idle") {
        const policy = this.deps.policy();
        if (!policy?.enabled) return; // policy off → never engage from sync
        const mode = await this.deps.native.engage();
        this.setState({
          phase: phaseForMode(mode),
          mode,
          lessonRef: session.lessonRef,
          learnerId: session.learnerId,
          sessionId: session.id,
        });
      } else if (this.state.lessonRef === session.lessonRef && !this.state.sessionId) {
        this.setState({ ...this.state, sessionId: session.id });
      }
      return;
    }
    if (this.state.phase !== "idle" && this.state.sessionId) {
      await this.releaseToIdle();
    }
  }

  /**
   * AppState watchdog: the app came (back) to the foreground while a session
   * is active — re-engage in case the OS dropped the lock (crash, pinning
   * escape, relaunch) and reflect the real mode returned by the OS.
   * When `beginLesson` got `unavailable` with no server session, do not
   * silently engage a lock that the server never recorded and cannot override.
   */
  async reEngage(): Promise<void> {
    if (this.state.phase === "idle") return;
    if (this.state.phase === "unavailable" && !this.state.sessionId) return;
    const mode = await this.deps.native.engage();
    this.setState({ ...this.state, phase: phaseForMode(mode), mode });
  }

  private async releaseToIdle(): Promise<void> {
    if (this.state.mode !== "unavailable") {
      await this.deps.native.release();
    }
    this.setState({ phase: "idle", mode: null, lessonRef: null, learnerId: null, sessionId: null });
  }
}

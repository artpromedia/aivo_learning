import DeviceActivity
import Foundation
import ManagedSettings

/**
 * AIVO Focus DeviceActivityMonitor extension.
 *
 * The OS launches this (even when the app is dead) at the boundaries of the
 * DeviceActivity intervals the app registered. Every callback resolves the
 * DURABLE OPERATION RECORD that owns it (audit F04) before touching any
 * restriction:
 *  - the activity name is generation-suffixed, so a callback the OS delivers
 *    late for a superseded operation matches no record and changes NOTHING —
 *    an old interval can neither re-assert expired shields nor clear a newer
 *    session's;
 *  - the record's kind gates behavior: only SESSION operations ever
 *    re-assert shields — a shield-test interval exists purely so its end
 *    callback can clean up a test the app died in the middle of;
 *  - the record's absolute deadline gates re-assertion: past it, callbacks
 *    clean instead of shielding (a child is never re-shielded into an
 *    expired session).
 *
 * Every callback writes an App Group reconciliation mark so the app's
 * reconcile() can honestly report what happened while it was gone.
 * AivoFocusAppGroup.swift is compiled into this target by
 * plugins/withAivoFocus.js — identical constants and shield logic as the app.
 *
 * PRIVACY: the selection is read from App Group storage and handed straight
 * to ManagedSettings; it is never logged and never leaves this process.
 */
class DeviceActivityMonitorExtension: DeviceActivityMonitor {
  /// Re-assert shields for a live SESSION operation; clean up expired ones.
  /// Shared by intervalDidStart and eventDidReachThreshold — both mean "the
  /// OS says this interval is (still) running".
  @available(iOS 16.0, *)
  private func reassertIfLiveSession(_ activity: DeviceActivityName) {
    let raw = activity.rawValue
    if let operation = AivoFocusAppGroup.operationOwning(activityRawValue: raw) {
      guard operation.kind == AivoFocusAppGroup.operationKindSession else {
        // Shield-test intervals never (re-)apply restrictions from here —
        // the app asserted the test shields itself and this extension's only
        // test duty is the cleanup in intervalDidEnd.
        return
      }
      if Date().timeIntervalSince1970 * 1000.0 > operation.deadlineEpochMs {
        // Expired: clean instead of shielding, unless the shields are owned
        // by something else that is still live (they are not, for a session
        // record — but the guard keeps this callback idempotent with the
        // app's own release running concurrently).
        AivoFocusAppGroup.clearShields()
        AivoFocusAppGroup.clearSessionOperation()
        AivoFocusAppGroup.clearSchedule()
        return
      }
      if let selection = AivoFocusAppGroup.loadSelection() {
        AivoFocusAppGroup.assertShields(from: selection)
      }
      return
    }
    // Legacy record (older build): un-suffixed session activity guarded by
    // the schedule record, exactly as before the operation model existed.
    if raw == AivoFocusAppGroup.sessionActivityName,
       AivoFocusAppGroup.sessionScheduleActive(),
       let selection = AivoFocusAppGroup.loadSelection() {
      AivoFocusAppGroup.assertShields(from: selection)
    }
    // Anything else (superseded generation, unknown activity): change nothing.
  }

  override func intervalDidStart(for activity: DeviceActivityName) {
    super.intervalDidStart(for: activity)
    AivoFocusAppGroup.writeReconcileMark(AivoFocusAppGroup.markIntervalStart)
    guard #available(iOS 16.0, *) else { return }
    reassertIfLiveSession(activity)
  }

  override func intervalDidEnd(for activity: DeviceActivityName) {
    super.intervalDidEnd(for: activity)
    AivoFocusAppGroup.writeReconcileMark(AivoFocusAppGroup.markIntervalEnd)
    guard #available(iOS 16.0, *) else { return }
    let raw = activity.rawValue
    if let operation = AivoFocusAppGroup.operationOwning(activityRawValue: raw) {
      if operation.kind == AivoFocusAppGroup.operationKindShieldTest {
        // The durable test cleanup (audit F04): the app died mid-test and
        // never restored state — clear the test record, and drop the shields
        // ONLY if no live session owns them.
        AivoFocusAppGroup.clearTestOperation()
        if !AivoFocusAppGroup.liveSessionOperationExists() {
          AivoFocusAppGroup.clearShields()
        }
      } else {
        // The owning session interval ended: OS-guaranteed lazy cleanup.
        AivoFocusAppGroup.clearShields()
        AivoFocusAppGroup.clearSessionOperation()
        AivoFocusAppGroup.clearSchedule()
      }
      return
    }
    // Legacy un-suffixed session interval from an older build.
    if raw == AivoFocusAppGroup.sessionActivityName,
       AivoFocusAppGroup.readSessionOperation() == nil {
      AivoFocusAppGroup.clearShields()
      AivoFocusAppGroup.clearSchedule()
    }
    // A stale end for a superseded generation matches nothing and clears
    // nothing — the newer operation's shields stand untouched.
  }

  override func eventDidReachThreshold(
    _ event: DeviceActivityEvent.Name,
    activity: DeviceActivityName
  ) {
    super.eventDidReachThreshold(event, activity: activity)
    guard #available(iOS 16.0, *) else { return }
    reassertIfLiveSession(activity)
  }
}

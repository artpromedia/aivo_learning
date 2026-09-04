import DeviceActivity
import ManagedSettings

/**
 * AIVO Focus DeviceActivityMonitor extension.
 *
 * The OS launches this (even when the app is dead) at the boundaries of the
 * DeviceActivity interval the app registered for a Focus session:
 *  - intervalDidStart: re-assert shields from the stored selection — covers
 *    relaunch/reboot drift where ManagedSettings state was lost.
 *  - intervalDidEnd: clear shields + schedule record. This is the
 *    OS-guaranteed cleanup that prevents a stranded child when the app never
 *    comes back (design invariant 6 — lazy expiry is the final guarantee).
 *  - eventDidReachThreshold: usage on shielded targets was observed —
 *    re-assert shields as drift defense.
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
  override func intervalDidStart(for activity: DeviceActivityName) {
    super.intervalDidStart(for: activity)
    AivoFocusAppGroup.writeReconcileMark(AivoFocusAppGroup.markIntervalStart)
    guard #available(iOS 16.0, *) else { return }
    if activity.rawValue == AivoFocusAppGroup.sessionActivityName,
       AivoFocusAppGroup.sessionScheduleActive(),
       let selection = AivoFocusAppGroup.loadSelection() {
      // Re-assert ONLY while the app still records a live session schedule.
      // The app clears the schedule as step one of every release, so a
      // callback the OS delivers late can never re-shield a device whose
      // release was already verified — the exact hole where a "released"
      // session came back shielded with no durable record behind it.
      AivoFocusAppGroup.assertShields(from: selection)
    }
  }

  override func intervalDidEnd(for activity: DeviceActivityName) {
    super.intervalDidEnd(for: activity)
    AivoFocusAppGroup.writeReconcileMark(AivoFocusAppGroup.markIntervalEnd)
    guard #available(iOS 16.0, *) else { return }
    if activity.rawValue == AivoFocusAppGroup.sessionActivityName {
      AivoFocusAppGroup.clearShields()
      AivoFocusAppGroup.clearSchedule()
    }
  }

  override func eventDidReachThreshold(
    _ event: DeviceActivityEvent.Name,
    activity: DeviceActivityName
  ) {
    super.eventDidReachThreshold(event, activity: activity)
    guard #available(iOS 16.0, *) else { return }
    if activity.rawValue == AivoFocusAppGroup.sessionActivityName,
       AivoFocusAppGroup.sessionScheduleActive(),
       let selection = AivoFocusAppGroup.loadSelection() {
      // Same session-over guard as intervalDidStart.
      AivoFocusAppGroup.assertShields(from: selection)
    }
  }
}

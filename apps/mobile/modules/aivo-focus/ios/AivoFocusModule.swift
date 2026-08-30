import DeviceActivity
import ExpoModulesCore
import FamilyControls
import ManagedSettings
import SwiftUI
import UIKit

/**
 * AIVO Focus — iOS Family Controls native module (the iOS side of AIVO
 * Focus device protection; the Android side is modules/lesson-lock).
 *
 * HONESTY CONTRACT (design board 1a / focus-contract):
 *  - Every resolved state is an OS answer: authorization comes from
 *    AuthorizationCenter, shield state from ManagedSettingsStore read-back,
 *    schedule state from DeviceActivityCenter.activities, Guided Access from
 *    UIAccessibility, Single App Mode from the OS accepting
 *    requestGuidedAccessSession. Nothing is inferred from env vars, build
 *    flags, or wishful state.
 *  - Failures reject with typed codes (E_FC_*, E_SHIELD_FAILED,
 *    E_NOT_SUPERVISED, …) — never swallowed, never simulated success.
 *  - Unsupervised devices can NEVER obtain "ios_supervised_single_app":
 *    the only path is the OS itself engaging autonomous Single App Mode.
 *
 * PRIVACY CONTRACT: the FamilyActivity selection stays in App Group storage
 * (AivoFocusAppGroup); only counts, booleans and timestamps are resolved to
 * JS, and nothing selection-related is ever logged.
 */
public class AivoFocusModule: Module {
  private var guidedAccessObserver: NSObjectProtocol?
  private var pickerController: UIViewController?
  /// True only after the OS accepted an autonomous Single App Mode request
  /// in this process — the sole basis for ever reporting the capability.
  private var singleAppModeEngaged = false

  public func definition() -> ModuleDefinition {
    Name("AivoFocus")

    Events("onGuidedAccessChange")

    OnStartObserving {
      self.startObservingGuidedAccess()
    }

    OnStopObserving {
      self.stopObservingGuidedAccess()
    }

    OnDestroy {
      self.stopObservingGuidedAccess()
    }

    /** Honest capability snapshot — every field is an OS query result. */
    AsyncFunction("getCapability") { (promise: Promise) in
      DispatchQueue.main.async {
        promise.resolve(self.capabilitySnapshot())
      }
    }

    /**
     * FamilyControls authorization request. mode: "child" (parent approves
     * via Family Sharing) or "individual" (device holder approves; weaker,
     * revocable). Resolves the resulting status; rejects typed on refusal.
     */
    AsyncFunction("requestAuthorization") { (mode: String, promise: Promise) in
      guard #available(iOS 16.0, *) else {
        promise.reject("E_IOS_VERSION", "Family Controls authorization requires iOS 16 or later")
        return
      }
      guard mode == "child" || mode == "individual" else {
        promise.reject("E_INVALID_ARGUMENT", "mode must be \"child\" or \"individual\"")
        return
      }
      let member: FamilyControlsMember = (mode == "child") ? .child : .individual
      Task { @MainActor in
        do {
          try await AuthorizationCenter.shared.requestAuthorization(for: member)
          AivoFocusAppGroup.defaults?.set(mode, forKey: AivoFocusAppGroup.authorizationModeKey)
          AivoFocusAppGroup.defaults?.set(false, forKey: AivoFocusAppGroup.restrictedFlagKey)
          promise.resolve(self.authorizationStatusString())
        } catch let error as FamilyControlsError {
          self.rejectFamilyControlsError(error, promise: promise)
        } catch {
          promise.reject("E_FC_UNAVAILABLE", error.localizedDescription)
        }
      }
    }

    AsyncFunction("getAuthorizationStatus") { (promise: Promise) in
      DispatchQueue.main.async {
        promise.resolve(self.authorizationStatusString())
      }
    }

    /**
     * Present Apple's FamilyActivityPicker. The tokenized selection is
     * persisted into App Group storage on-device; ONLY counts resolve.
     */
    AsyncFunction("presentActivityPicker") { (promise: Promise) in
      guard #available(iOS 16.0, *) else {
        promise.reject("E_IOS_VERSION", "The Family Activity picker requires iOS 16 or later")
        return
      }
      DispatchQueue.main.async {
        switch AuthorizationCenter.shared.authorizationStatus {
        case .approved:
          break
        case .denied:
          promise.reject("E_FC_DENIED", "Family Controls authorization was denied")
          return
        case .notDetermined:
          promise.reject("E_FC_NOT_AUTHORIZED", "Call requestAuthorization before presenting the picker")
          return
        @unknown default:
          promise.reject("E_FC_UNAVAILABLE", "Family Controls authorization is in an unknown state")
          return
        }
        guard self.pickerController == nil else {
          promise.reject("E_FC_CONFLICT", "The activity picker is already presented")
          return
        }
        guard let presenter = self.appContext?.utilities?.currentViewController() else {
          promise.reject("E_NO_ACTIVITY", "No foreground view controller to present the picker from")
          return
        }
        let initial = AivoFocusAppGroup.loadSelection() ?? FamilyActivitySelection()
        let host = UIHostingController(
          rootView: FocusActivityPickerHost(
            selection: initial,
            onDone: { selection in
              self.dismissPicker()
              do {
                try AivoFocusAppGroup.saveSelection(selection)
                promise.resolve([
                  "apps": selection.applicationTokens.count,
                  "categories": selection.categoryTokens.count,
                  "domains": selection.webDomainTokens.count,
                ])
              } catch {
                promise.reject("E_INTERNAL", "Could not persist the selection: \(error.localizedDescription)")
              }
            },
            onCancel: {
              self.dismissPicker()
              promise.reject("E_PICKER_DISMISSED", "The picker was closed without saving")
            }
          )
        )
        host.isModalInPresentation = true
        self.pickerController = host
        presenter.present(host, animated: true)
      }
    }

    /** Stored selection counts, or nil when nothing is stored. */
    AsyncFunction("getSelectionCounts") { (promise: Promise) in
      promise.resolve(AivoFocusAppGroup.readSelectionCounts())
    }

    AsyncFunction("clearSelection") { (promise: Promise) in
      AivoFocusAppGroup.clearStoredSelection()
      promise.resolve(nil)
    }

    /**
     * Assert shields from the stored selection and register a one-shot
     * DeviceActivity interval ending at the deadline (the monitor extension
     * clears shields at intervalDidEnd even if the app is gone). Rolls the
     * shields back and rejects if the schedule cannot be registered — a
     * shield without OS-guaranteed cleanup could strand a child.
     */
    AsyncFunction("startShieldedInterval") { (options: [String: Any], promise: Promise) in
      guard #available(iOS 16.0, *) else {
        promise.reject("E_IOS_VERSION", "Shielding requires iOS 16 or later")
        return
      }
      let rawDeadline = (options["deadlineEpochMs"] as? Double)
        ?? (options["deadlineEpochMs"] as? Int).map(Double.init)
      guard let deadlineMs = rawDeadline, deadlineMs.isFinite else {
        promise.reject("E_INVALID_ARGUMENT", "startShieldedInterval requires deadlineEpochMs")
        return
      }
      DispatchQueue.main.async {
        guard AuthorizationCenter.shared.authorizationStatus == .approved else {
          promise.reject("E_FC_NOT_AUTHORIZED", "Family Controls authorization is not approved")
          return
        }
        guard let selection = AivoFocusAppGroup.loadSelection(), !self.selectionIsEmpty(selection) else {
          promise.reject("E_NO_SELECTION", "No shield selection is stored — present the picker first")
          return
        }
        let now = Date()
        guard deadlineMs > now.epochMs else {
          promise.reject("E_INVALID_ARGUMENT", "deadlineEpochMs must be in the future")
          return
        }
        AivoFocusAppGroup.assertShields(from: selection)
        guard AivoFocusAppGroup.shieldsCurrentlyActive() else {
          promise.reject("E_SHIELD_FAILED", "The OS did not report shields active after asserting them")
          return
        }
        // DeviceActivity enforces a minimum interval length (15 minutes);
        // clamp the schedule end and rely on stopShieldedInterval /
        // reconcile() lazy expiry for shorter sessions. Honest: the schedule
        // is cleanup insurance, not the session deadline of record.
        let deadlineDate = Date(timeIntervalSince1970: deadlineMs / 1000.0)
        let scheduleEnd = max(deadlineDate, now.addingTimeInterval(16 * 60))
        let center = DeviceActivityCenter()
        var events: [DeviceActivityEvent.Name: DeviceActivityEvent] = [:]
        events[DeviceActivityEvent.Name(AivoFocusAppGroup.usageEventName)] = DeviceActivityEvent(
          applications: selection.applicationTokens,
          categories: selection.categoryTokens,
          webDomains: selection.webDomainTokens,
          threshold: DateComponents(minute: 1)
        )
        do {
          try center.startMonitoring(
            DeviceActivityName(AivoFocusAppGroup.sessionActivityName),
            during: self.oneShotSchedule(from: now, to: scheduleEnd),
            events: events
          )
        } catch {
          AivoFocusAppGroup.clearShields()
          promise.reject("E_SHIELD_FAILED", "DeviceActivity schedule failed: \(error.localizedDescription)")
          return
        }
        AivoFocusAppGroup.writeSchedule(deadlineEpochMs: deadlineMs, startedAtEpochMs: now.epochMs)
        promise.resolve(self.shieldStateSnapshot())
      }
    }

    /**
     * Stop monitoring, clear every shield, then VERIFY the clear against the
     * OS. Rejects E_SHIELD_FAILED when the read-back still shows shields —
     * the caller must never tell a parent "released" on a failed clear.
     */
    AsyncFunction("stopShieldedInterval") { (promise: Promise) in
      guard #available(iOS 16.0, *) else {
        // Below iOS 16 no shield can ever have been asserted by this module.
        // Deliberately NO verifiedAt: the JS surface derives source
        // "module_absent" from its absence, so this literal reads as "nobody
        // queried the OS", never as a verified clear.
        promise.resolve(["shieldActive": false, "scheduleActive": false])
        return
      }
      DispatchQueue.main.async {
        // Schedule first: the monitor extension re-asserts shields ONLY
        // while a session schedule is recorded, so clearing it before the
        // shields closes the race where a late DeviceActivity callback
        // re-shields a device whose release was already verified.
        AivoFocusAppGroup.clearSchedule()
        let center = DeviceActivityCenter()
        center.stopMonitoring([
          DeviceActivityName(AivoFocusAppGroup.sessionActivityName),
          DeviceActivityName(AivoFocusAppGroup.shieldTestActivityName),
        ])
        AivoFocusAppGroup.clearShields()
        guard !AivoFocusAppGroup.shieldsCurrentlyActive() else {
          promise.reject("E_SHIELD_FAILED", "verify-after-clear failed: the OS still reports active shields")
          return
        }
        promise.resolve(self.shieldStateSnapshot())
      }
    }

    AsyncFunction("getShieldState") { (promise: Promise) in
      guard #available(iOS 16.0, *) else {
        promise.resolve(["shieldActive": false, "scheduleActive": false])
        return
      }
      DispatchQueue.main.async {
        promise.resolve(self.shieldStateSnapshot())
      }
    }

    /**
     * Programmatic shield self-test: assert shields from the stored
     * selection, verify via OS read-back, probe the monitor extension with a
     * short test activity, then restore prior state. `passed` means "the OS
     * accepted and reported the shields" — the parent-facing protection test
     * additionally has a human open a shielded app (design doc 03).
     */
    AsyncFunction("runShieldTest") { (promise: Promise) in
      guard #available(iOS 16.0, *) else {
        promise.reject("E_IOS_VERSION", "Shield testing requires iOS 16 or later")
        return
      }
      DispatchQueue.main.async {
        guard AuthorizationCenter.shared.authorizationStatus == .approved else {
          promise.reject("E_FC_NOT_AUTHORIZED", "Family Controls authorization is not approved")
          return
        }
        guard let selection = AivoFocusAppGroup.loadSelection(), !self.selectionIsEmpty(selection) else {
          promise.reject("E_NO_SELECTION", "No shield selection is stored — present the picker first")
          return
        }
        let center = DeviceActivityCenter()
        let sessionName = DeviceActivityName(AivoFocusAppGroup.sessionActivityName)
        let testName = DeviceActivityName(AivoFocusAppGroup.shieldTestActivityName)
        let hadActiveSession = center.activities.contains(sessionName)
        let testStart = Date()

        AivoFocusAppGroup.assertShields(from: selection)
        let shieldVerified = AivoFocusAppGroup.shieldsCurrentlyActive()

        var failureCategory: String? = shieldVerified ? nil : "shield_readback_failed"
        var monitorScheduled = true
        do {
          try center.startMonitoring(
            testName,
            during: self.oneShotSchedule(from: testStart, to: testStart.addingTimeInterval(16 * 60)),
            events: [:]
          )
        } catch {
          monitorScheduled = false
          if failureCategory == nil { failureCategory = "monitor_schedule_failed" }
        }

        Task {
          // The extension writes an App Group marker in intervalDidStart;
          // an already-started interval triggers it shortly after
          // startMonitoring. Timeout leaves the answer unknown (nil) — it is
          // never coerced into a pass or a fail.
          var extensionResponded: Bool? = monitorScheduled ? false : nil
          if monitorScheduled {
            for _ in 0..<10 {
              try? await Task.sleep(nanoseconds: 300_000_000)
              let marks = AivoFocusAppGroup.readReconcileState()
              if let mark = marks[AivoFocusAppGroup.markIntervalStart],
                 mark >= testStart.epochMs - 1000 {
                extensionResponded = true
                break
              }
            }
            if extensionResponded == false {
              extensionResponded = nil // timed out — unknown, not a failure
              if failureCategory == nil { failureCategory = "extension_marker_timeout" }
            }
            center.stopMonitoring([testName])
          }
          if !hadActiveSession {
            AivoFocusAppGroup.clearShields()
          }
          let passed = shieldVerified
          AivoFocusAppGroup.defaults?.set(
            ["at": Date().epochMs, "passed": passed],
            forKey: AivoFocusAppGroup.shieldTestKey
          )
          var result: [String: Any] = [
            "passed": passed,
            "shieldAsserted": true,
            "shieldVerified": shieldVerified,
            "checkedAt": Date().epochMs,
          ]
          if let extensionResponded = extensionResponded {
            result["extensionResponded"] = extensionResponded
          }
          if let failureCategory = failureCategory {
            result["failureCategory"] = failureCategory
          }
          promise.resolve(result)
        }
      }
    }

    /**
     * Guided Access observation. "active" is live OS truth; "ended" means it
     * was active on this device before and is not now; "configured" is NEVER
     * reported here — only the parent setup flow may record it upstream.
     */
    AsyncFunction("getGuidedAccessState") { (promise: Promise) in
      DispatchQueue.main.async {
        promise.resolve(self.guidedAccessStateString())
      }
    }

    /**
     * Autonomous Single App Mode — supervised, MDM-authorized devices only.
     * The ONLY acceptance signal is the OS completion handler; managed-app-
     * config presence, env vars or build flags are never treated as proof.
     */
    AsyncFunction("requestSupervisedSingleAppMode") { (promise: Promise) in
      DispatchQueue.main.async {
        UIAccessibility.requestGuidedAccessSession(enabled: true) { success in
          DispatchQueue.main.async {
            if success {
              self.singleAppModeEngaged = true
              promise.resolve(["engaged": true, "verifiedAt": Date().epochMs])
            } else {
              promise.reject(
                "E_NOT_SUPERVISED",
                "The OS refused autonomous Single App Mode — this device is not "
                  + "supervised or AIVO is not MDM-authorized for it"
              )
            }
          }
        }
      }
    }

    AsyncFunction("endSupervisedSingleAppMode") { (promise: Promise) in
      DispatchQueue.main.async {
        UIAccessibility.requestGuidedAccessSession(enabled: false) { success in
          DispatchQueue.main.async {
            if success {
              self.singleAppModeEngaged = false
              promise.resolve(["engaged": false, "verifiedAt": Date().epochMs])
            } else {
              promise.reject("E_INTERNAL", "The OS refused to end the Single App Mode session")
            }
          }
        }
      }
    }

    /**
     * App ↔ extension reconciliation over the App Group, including the lazy
     * max-duration expiry: shields found past their recorded deadline are
     * cleared here even if the monitor extension never fired — no stranded
     * child (design invariant 6).
     */
    AsyncFunction("reconcile") { (promise: Promise) in
      guard #available(iOS 16.0, *) else {
        promise.resolve([
          "scheduleActive": false,
          "shieldActive": false,
          "clearedExpiredShield": false,
          "checkedAt": Date().epochMs,
        ])
        return
      }
      DispatchQueue.main.async {
        let center = DeviceActivityCenter()
        let sessionName = DeviceActivityName(AivoFocusAppGroup.sessionActivityName)
        var shieldActive = AivoFocusAppGroup.shieldsCurrentlyActive()
        let deadline = AivoFocusAppGroup.readScheduleDeadlineMs()
        var cleared = false
        if let deadline = deadline, Date().epochMs > deadline {
          if shieldActive {
            center.stopMonitoring([
              sessionName,
              DeviceActivityName(AivoFocusAppGroup.shieldTestActivityName),
            ])
            AivoFocusAppGroup.clearShields()
            shieldActive = AivoFocusAppGroup.shieldsCurrentlyActive()
            cleared = !shieldActive
          }
          AivoFocusAppGroup.clearSchedule()
        }
        let marks = AivoFocusAppGroup.readReconcileState()
        var result: [String: Any] = [
          "scheduleActive": center.activities.contains(sessionName),
          "shieldActive": shieldActive,
          "clearedExpiredShield": cleared,
          "checkedAt": Date().epochMs,
        ]
        if let deadline = AivoFocusAppGroup.readScheduleDeadlineMs() {
          result["deadlineEpochMs"] = deadline
        }
        if let v = marks[AivoFocusAppGroup.markIntervalStart] { result["lastIntervalStartAt"] = v }
        if let v = marks[AivoFocusAppGroup.markIntervalEnd] { result["lastIntervalEndAt"] = v }
        if let v = marks[AivoFocusAppGroup.markShieldAssert] { result["lastShieldAssertAt"] = v }
        if let v = marks[AivoFocusAppGroup.markShieldClear] { result["lastShieldClearAt"] = v }
        promise.resolve(result)
      }
    }
  }

  // MARK: - Helpers

  private func dismissPicker() {
    pickerController?.dismiss(animated: true)
    pickerController = nil
  }

  @available(iOS 16.0, *)
  private func selectionIsEmpty(_ selection: FamilyActivitySelection) -> Bool {
    selection.applicationTokens.isEmpty
      && selection.categoryTokens.isEmpty
      && selection.webDomainTokens.isEmpty
  }

  @available(iOS 16.0, *)
  private func oneShotSchedule(from start: Date, to end: Date) -> DeviceActivitySchedule {
    let calendar = Calendar.current
    let components: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
    return DeviceActivitySchedule(
      intervalStart: calendar.dateComponents(components, from: start),
      intervalEnd: calendar.dateComponents(components, from: end),
      repeats: false
    )
  }

  /**
   * Authorization as the contract string. When approved without a recorded
   * request mode (approval granted outside this app's own request), report
   * "approved_individual" — the WEAKER, revocable claim; "approved_child" is
   * only reported when this module itself requested .child successfully.
   */
  private func authorizationStatusString() -> String {
    guard #available(iOS 16.0, *) else { return "notDetermined" }
    switch AuthorizationCenter.shared.authorizationStatus {
    case .approved:
      let mode = AivoFocusAppGroup.defaults?.string(forKey: AivoFocusAppGroup.authorizationModeKey)
      return mode == "child" ? "approved_child" : "approved_individual"
    case .denied:
      return "denied"
    case .notDetermined:
      if AivoFocusAppGroup.defaults?.bool(forKey: AivoFocusAppGroup.restrictedFlagKey) == true {
        return "restricted"
      }
      return "notDetermined"
    @unknown default:
      return "notDetermined"
    }
  }

  private func guidedAccessStateString() -> String {
    if UIAccessibility.isGuidedAccessEnabled {
      AivoFocusAppGroup.defaults?.set(true, forKey: AivoFocusAppGroup.guidedAccessWasActiveKey)
      return "active"
    }
    if AivoFocusAppGroup.defaults?.bool(forKey: AivoFocusAppGroup.guidedAccessWasActiveKey) == true {
      return "ended"
    }
    return "not_configured"
  }

  private func capabilitySnapshot() -> [String: Any] {
    let guidedAccess = guidedAccessStateString()
    guard #available(iOS 16.0, *) else {
      return [
        "capability": "unavailable",
        "status": "unsupported",
        "authorization": "notDetermined",
        "guidedAccess": guidedAccess,
        "supportsFamilyControls": false,
      ]
    }
    let authorization = authorizationStatusString()
    let counts = AivoFocusAppGroup.readSelectionCounts()
    let hasSelection = ((counts?["apps"] ?? 0) + (counts?["categories"] ?? 0) + (counts?["domains"] ?? 0)) > 0
    let shieldTest = AivoFocusAppGroup.defaults?.dictionary(forKey: AivoFocusAppGroup.shieldTestKey)
    let lastShieldTestAt = shieldTest?["at"] as? Double
    let lastShieldTestPassed = shieldTest?["passed"] as? Bool

    let capability: String
    let status: String
    if singleAppModeEngaged && UIAccessibility.isGuidedAccessEnabled {
      // Proven by the OS accepting our autonomous session request — the only
      // path to this claim. Unsupervised devices can never reach it.
      capability = "ios_supervised_single_app"
      status = "verified"
    } else {
      capability = (guidedAccess == "active")
        ? "ios_family_controls_guided_access"
        : "ios_family_controls"
      switch authorization {
      case "approved_child", "approved_individual":
        if !hasSelection {
          status = "setup_incomplete"
        } else if lastShieldTestPassed == true {
          status = "verified"
        } else if lastShieldTestPassed == false {
          status = "needs_attention"
        } else {
          status = "setup_incomplete"
        }
      case "denied", "restricted":
        status = "permission_required"
      default:
        status = "setup_incomplete"
      }
    }

    var result: [String: Any] = [
      "capability": capability,
      "status": status,
      "authorization": authorization,
      "guidedAccess": guidedAccess,
      "supportsFamilyControls": true,
    ]
    if let counts = counts { result["selection"] = counts }
    if let lastShieldTestAt = lastShieldTestAt { result["lastShieldTestAt"] = lastShieldTestAt }
    if let lastShieldTestPassed = lastShieldTestPassed {
      result["lastShieldTestPassed"] = lastShieldTestPassed
    }
    return result
  }

  @available(iOS 16.0, *)
  private func shieldStateSnapshot() -> [String: Any] {
    let center = DeviceActivityCenter()
    var result: [String: Any] = [
      "shieldActive": AivoFocusAppGroup.shieldsCurrentlyActive(),
      "scheduleActive": center.activities.contains(
        DeviceActivityName(AivoFocusAppGroup.sessionActivityName)
      ),
      "verifiedAt": Date().epochMs,
    ]
    if let counts = AivoFocusAppGroup.readSelectionCounts() { result["selection"] = counts }
    if let deadline = AivoFocusAppGroup.readScheduleDeadlineMs() { result["deadlineEpochMs"] = deadline }
    return result
  }

  private func startObservingGuidedAccess() {
    guard guidedAccessObserver == nil else { return }
    guidedAccessObserver = NotificationCenter.default.addObserver(
      forName: UIAccessibility.guidedAccessStatusDidChangeNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      guard let self = self else { return }
      self.sendEvent(
        "onGuidedAccessChange",
        [
          "state": self.guidedAccessStateString(),
          "active": UIAccessibility.isGuidedAccessEnabled,
        ]
      )
    }
  }

  private func stopObservingGuidedAccess() {
    if let observer = guidedAccessObserver {
      NotificationCenter.default.removeObserver(observer)
      guidedAccessObserver = nil
    }
  }

  @available(iOS 16.0, *)
  private func rejectFamilyControlsError(_ error: FamilyControlsError, promise: Promise) {
    switch error {
    case .authorizationCanceled:
      promise.reject("E_FC_DENIED", "The authorization request was declined")
    case .restricted:
      AivoFocusAppGroup.defaults?.set(true, forKey: AivoFocusAppGroup.restrictedFlagKey)
      promise.reject("E_FC_RESTRICTED", "Family Controls is restricted on this device")
    case .networkError:
      promise.reject("E_FC_NETWORK", "A network connection is required to authorize Family Controls")
    case .authenticationMethodUnavailable:
      promise.reject("E_FC_NO_PASSCODE", "A device passcode is required before Family Controls can be authorized")
    case .invalidAccountType:
      promise.reject("E_FC_INVALID_ACCOUNT", "The signed-in Apple account cannot authorize Family Controls for this mode")
    case .authorizationConflict:
      promise.reject("E_FC_CONFLICT", "Another authorization already covers this device")
    case .invalidArgument:
      promise.reject("E_INVALID_ARGUMENT", "The authorization request was invalid")
    default:
      promise.reject("E_FC_UNAVAILABLE", error.localizedDescription)
    }
  }
}

private extension Date {
  var epochMs: Double {
    timeIntervalSince1970 * 1000.0
  }
}

import Foundation
import FamilyControls
import ManagedSettings

/**
 * Shared App Group storage for AIVO Focus — the ONLY place the tokenized
 * FamilyActivity selection is ever persisted, and the reconciliation channel
 * between the app and the DeviceActivityMonitor extension.
 *
 * This file is compiled into BOTH the app target (via the AivoFocus pod) and
 * the AivoFocusDeviceActivityMonitor extension target (copied there by
 * plugins/withAivoFocus.js), so the group id, store name, keys and the
 * shield assert/clear logic can never drift between the two sides.
 *
 * PRIVACY CONTRACT: the encoded selection (which apps/categories/websites a
 * parent picked) NEVER leaves this suite and is NEVER logged. The module
 * surface only ever reads `selectionCountsKey` — plain integer counts written
 * alongside the blob so JS never needs (or gets) the identities.
 */
enum AivoFocusAppGroup {
  /// Single source of truth for the App Group id. plugins/withAivoFocus.js
  /// grants this group to the app and all three extension targets; the
  /// contract test asserts the strings stay identical.
  static let identifier = "group.com.aivolearning.aivo.focus"

  /// Named ManagedSettingsStore shared by the app and its extensions.
  /// Computed because stored properties cannot carry availability and
  /// ManagedSettingsStore.Name is iOS 16+ while the app targets 15.1.
  @available(iOS 16.0, *)
  static var storeName: ManagedSettingsStore.Name { ManagedSettingsStore.Name("aivoFocus") }

  /// DeviceActivity activity names (session interval + shield self-test).
  static let sessionActivityName = "aivo.focus.session"
  static let shieldTestActivityName = "aivo.focus.shieldTest"
  static let usageEventName = "aivo.focus.usage"

  // Keys — bump the .v1 suffix on any breaking format change.
  static let selectionKey = "aivo.focus.selection.v1"
  static let selectionCountsKey = "aivo.focus.selectionCounts.v1"
  static let authorizationModeKey = "aivo.focus.authorizationMode.v1"
  static let restrictedFlagKey = "aivo.focus.restricted.v1"
  static let scheduleKey = "aivo.focus.schedule.v1"
  static let reconcileKey = "aivo.focus.reconcile.v1"
  static let shieldTestKey = "aivo.focus.shieldTest.v1"
  static let guidedAccessWasActiveKey = "aivo.focus.guidedAccessWasActive.v1"

  // Reconciliation mark names (epoch-ms values inside `reconcileKey`).
  static let markIntervalStart = "lastIntervalStartAt"
  static let markIntervalEnd = "lastIntervalEndAt"
  static let markShieldAssert = "lastShieldAssertAt"
  static let markShieldClear = "lastShieldClearAt"

  static var defaults: UserDefaults? {
    UserDefaults(suiteName: identifier)
  }

  // MARK: - Tokenized selection (on-device only; counts stored separately)

  @available(iOS 16.0, *)
  static func loadSelection() -> FamilyActivitySelection? {
    guard let data = defaults?.data(forKey: selectionKey) else { return nil }
    return try? PropertyListDecoder().decode(FamilyActivitySelection.self, from: data)
  }

  @available(iOS 16.0, *)
  static func saveSelection(_ selection: FamilyActivitySelection) throws {
    guard let defaults = defaults else {
      throw AivoFocusAppGroupError.suiteUnavailable
    }
    let data = try PropertyListEncoder().encode(selection)
    defaults.set(data, forKey: selectionKey)
    defaults.set(
      [
        "apps": selection.applicationTokens.count,
        "categories": selection.categoryTokens.count,
        "domains": selection.webDomainTokens.count,
      ],
      forKey: selectionCountsKey
    )
  }

  static func clearStoredSelection() {
    defaults?.removeObject(forKey: selectionKey)
    defaults?.removeObject(forKey: selectionCountsKey)
  }

  /// Counts only — the sole selection data that may reach the JS layer.
  static func readSelectionCounts() -> [String: Int]? {
    defaults?.dictionary(forKey: selectionCountsKey) as? [String: Int]
  }

  // MARK: - Shield assert / clear / verify (shared app + extension logic)

  @available(iOS 16.0, *)
  static func assertShields(from selection: FamilyActivitySelection) {
    let store = ManagedSettingsStore(named: storeName)
    store.shield.applications =
      selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
    store.shield.applicationCategories =
      selection.categoryTokens.isEmpty ? nil : .specific(selection.categoryTokens)
    store.shield.webDomains =
      selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
    store.shield.webDomainCategories =
      selection.categoryTokens.isEmpty ? nil : .specific(selection.categoryTokens)
    writeReconcileMark(markShieldAssert)
  }

  @available(iOS 16.0, *)
  static func clearShields() {
    let store = ManagedSettingsStore(named: storeName)
    store.shield.applications = nil
    store.shield.applicationCategories = nil
    store.shield.webDomains = nil
    store.shield.webDomainCategories = nil
    writeReconcileMark(markShieldClear)
  }

  /// Read back what the OS holds right now — the only basis for any
  /// "shield active"/"shield cleared" claim (verify-after-write).
  @available(iOS 16.0, *)
  static func shieldsCurrentlyActive() -> Bool {
    let store = ManagedSettingsStore(named: storeName)
    return store.shield.applications != nil
      || store.shield.applicationCategories != nil
      || store.shield.webDomains != nil
      || store.shield.webDomainCategories != nil
  }

  // MARK: - Reconciliation record (epoch milliseconds; written by whichever
  // process touched the shields last, read by AivoFocusModule.reconcile()).

  static func readReconcileState() -> [String: Double] {
    (defaults?.dictionary(forKey: reconcileKey) as? [String: Double]) ?? [:]
  }

  static func writeReconcileMark(_ key: String, at date: Date = Date()) {
    guard let defaults = defaults else { return }
    var state = readReconcileState()
    state[key] = date.timeIntervalSince1970 * 1000.0
    defaults.set(state, forKey: reconcileKey)
  }

  // MARK: - Schedule record

  static func readScheduleDeadlineMs() -> Double? {
    guard let dict = defaults?.dictionary(forKey: scheduleKey),
          let deadline = dict["deadlineEpochMs"] as? Double else { return nil }
    return deadline
  }

  static func writeSchedule(deadlineEpochMs: Double, startedAtEpochMs: Double) {
    defaults?.set(
      ["deadlineEpochMs": deadlineEpochMs, "startedAtEpochMs": startedAtEpochMs],
      forKey: scheduleKey
    )
  }

  static func clearSchedule() {
    defaults?.removeObject(forKey: scheduleKey)
  }

  /**
   * TRUE while a session schedule is recorded. The app clears the schedule
   * as the FIRST step of every release, so this is the extension's "is a
   * session still supposed to be running?" check: a DeviceActivity callback
   * the OS delivers late must not re-assert shields for a session the app
   * already released and verified released.
   */
  static func sessionScheduleActive() -> Bool {
    defaults?.dictionary(forKey: scheduleKey) != nil
  }
}

enum AivoFocusAppGroupError: Error {
  case suiteUnavailable
}

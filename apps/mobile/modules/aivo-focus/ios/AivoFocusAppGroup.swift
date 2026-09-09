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

  /// DeviceActivity activity names. New operations use GENERATION-SUFFIXED
  /// names ("aivo.focus.session.g<N>") so a delayed extension callback can be
  /// matched to the exact operation that scheduled it (audit F04) — a stale
  /// callback for generation 3 must never clear or re-assert generation 4's
  /// shields. The un-suffixed names remain recognized for records written by
  /// an older build.
  static let sessionActivityName = "aivo.focus.session"
  static let shieldTestActivityName = "aivo.focus.shieldTest"
  static let usageEventName = "aivo.focus.usage"
  /// Everything this module ever schedules starts with this prefix — the
  /// broom for stopMonitoring sweeps.
  static let activityNamespace = "aivo.focus."

  // Keys — bump the .v1 suffix on any breaking format change.
  static let selectionKey = "aivo.focus.selection.v1"
  static let selectionCountsKey = "aivo.focus.selectionCounts.v1"
  static let selectionVersionKey = "aivo.focus.selectionVersion.v1"
  static let authorizationModeKey = "aivo.focus.authorizationMode.v1"
  static let restrictedFlagKey = "aivo.focus.restricted.v1"
  static let scheduleKey = "aivo.focus.schedule.v1"
  static let reconcileKey = "aivo.focus.reconcile.v1"
  static let shieldTestKey = "aivo.focus.shieldTest.v1"
  static let guidedAccessWasActiveKey = "aivo.focus.guidedAccessWasActive.v1"
  static let generationCounterKey = "aivo.focus.generation.v1"
  static let sessionOperationKey = "aivo.focus.operation.session.v1"
  static let testOperationKey = "aivo.focus.operation.shieldTest.v1"
  /// Epoch-ms timestamp the ShieldAction extension writes when the learner
  /// taps "ask an adult" — a durable local record the app picks up on its
  /// next run. Writing it is the ONLY thing that action can truly do; no
  /// request is transmitted anywhere until the app itself next syncs.
  static let adultHelpRequestedKey = "aivo.focus.adultHelpRequestedAt.v1"

  /// Operation kinds — a real focus session vs the parent-run shield
  /// self-test. Both use the SAME durable record shape so process death
  /// during either leaves an extension-reachable cleanup path.
  static let operationKindSession = "session"
  static let operationKindShieldTest = "shield_test"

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
    bumpSelectionVersion()
  }

  static func clearStoredSelection() {
    defaults?.removeObject(forKey: selectionKey)
    defaults?.removeObject(forKey: selectionCountsKey)
    bumpSelectionVersion()
  }

  /**
   * Monotonic stamp of WHICH selection is stored (the audit's "selection
   * fingerprint"): every save/clear bumps it, and shield-test evidence
   * records the version it ran against. A deliberately simple counter is
   * used instead of hashing the encoded tokens — Set encoding order is not
   * guaranteed stable across processes, so a content hash could flap
   * without any real change, silently invalidating (or worse, revalidating)
   * evidence.
   */
  static func selectionVersion() -> Int {
    defaults?.integer(forKey: selectionVersionKey) ?? 0
  }

  private static func bumpSelectionVersion() {
    guard let defaults = defaults else { return }
    defaults.set(defaults.integer(forKey: selectionVersionKey) + 1, forKey: selectionVersionKey)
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

  // MARK: - Durable operation records (audit F04)
  //
  // One record shape for real sessions AND shield self-tests, written BEFORE
  // any shield is asserted, so every extension callback (delivered even when
  // the app is dead) can decide from durable truth: which operation owns the
  // callback (generation-suffixed activity name), what kind it is (test
  // intervals never re-assert), and whether it is past its absolute deadline
  // (expired operations are cleaned, never re-shielded).

  struct OperationRecord {
    let kind: String
    let generation: Int
    let operationId: String
    let activityName: String
    /// The promised deadline — after this moment callbacks CLEAN, never assert.
    let deadlineEpochMs: Double
    /// When the OS-registered DeviceActivity interval ends (>= deadline; the
    /// 15-minute DeviceActivity minimum can push it later): the moment
    /// independent cleanup is guaranteed even if the app never runs again.
    let scheduleEndEpochMs: Double
    let startedAtEpochMs: Double
    /// Selection version the operation was built from (see selectionVersion).
    let selectionVersion: Int
  }

  /// Monotonic generation counter shared through the App Group.
  static func nextGeneration() -> Int {
    guard let defaults = defaults else { return Int(Date().timeIntervalSince1970) }
    let next = defaults.integer(forKey: generationCounterKey) + 1
    defaults.set(next, forKey: generationCounterKey)
    return next
  }

  static func activityName(kind: String, generation: Int) -> String {
    let prefix = kind == operationKindShieldTest ? shieldTestActivityName : sessionActivityName
    return "\(prefix).g\(generation)"
  }

  private static func operationKey(forKind kind: String) -> String {
    kind == operationKindShieldTest ? testOperationKey : sessionOperationKey
  }

  static func writeOperation(_ record: OperationRecord) {
    defaults?.set(
      [
        "kind": record.kind,
        "generation": record.generation,
        "operationId": record.operationId,
        "activityName": record.activityName,
        "deadlineEpochMs": record.deadlineEpochMs,
        "scheduleEndEpochMs": record.scheduleEndEpochMs,
        "startedAtEpochMs": record.startedAtEpochMs,
        "selectionVersion": record.selectionVersion,
      ],
      forKey: operationKey(forKind: record.kind)
    )
  }

  private static func decodeOperation(_ dict: [String: Any]?) -> OperationRecord? {
    guard let dict = dict,
          let kind = dict["kind"] as? String,
          let activityName = dict["activityName"] as? String,
          let deadline = dict["deadlineEpochMs"] as? Double else { return nil }
    return OperationRecord(
      kind: kind,
      generation: dict["generation"] as? Int ?? 0,
      operationId: dict["operationId"] as? String ?? "",
      activityName: activityName,
      deadlineEpochMs: deadline,
      scheduleEndEpochMs: dict["scheduleEndEpochMs"] as? Double ?? deadline,
      startedAtEpochMs: dict["startedAtEpochMs"] as? Double ?? 0,
      selectionVersion: dict["selectionVersion"] as? Int ?? 0
    )
  }

  static func readSessionOperation() -> OperationRecord? {
    decodeOperation(defaults?.dictionary(forKey: sessionOperationKey))
  }

  static func readTestOperation() -> OperationRecord? {
    decodeOperation(defaults?.dictionary(forKey: testOperationKey))
  }

  /// The record that owns a given DeviceActivity callback, or nil — a stale
  /// callback for a superseded generation matches nothing and must change
  /// nothing.
  static func operationOwning(activityRawValue: String) -> OperationRecord? {
    if let session = readSessionOperation(), session.activityName == activityRawValue {
      return session
    }
    if let test = readTestOperation(), test.activityName == activityRawValue {
      return test
    }
    return nil
  }

  static func clearSessionOperation() {
    defaults?.removeObject(forKey: sessionOperationKey)
  }

  static func clearTestOperation() {
    defaults?.removeObject(forKey: testOperationKey)
  }

  /**
   * TRUE while a live (un-expired) session operation stands. The one
   * decision every shield CLEAR outside the session's own release must make:
   * a test ending, an expired test being swept, or a stale callback must
   * never strip the shields a real session still owns.
   */
  static func liveSessionOperationExists(now: Date = Date()) -> Bool {
    guard let session = readSessionOperation() else {
      // Legacy fallback: a schedule record written by an older build with no
      // operation record still marks a session as live.
      return sessionScheduleActive()
    }
    return now.timeIntervalSince1970 * 1000.0 <= session.deadlineEpochMs
  }

  // MARK: - Adult-help marker (written by the ShieldAction extension)

  static func recordAdultHelpRequested(at date: Date = Date()) {
    defaults?.set(date.timeIntervalSince1970 * 1000.0, forKey: adultHelpRequestedKey)
  }

  static func readAdultHelpRequestedAtMs() -> Double? {
    guard let value = defaults?.object(forKey: adultHelpRequestedKey) as? Double else { return nil }
    return value
  }

  static func clearAdultHelpRequested() {
    defaults?.removeObject(forKey: adultHelpRequestedKey)
  }
}

enum AivoFocusAppGroupError: Error {
  case suiteUnavailable
}

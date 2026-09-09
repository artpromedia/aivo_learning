package com.aivo.lessonlock

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import android.provider.Settings

/**
 * Durable native session state for Lesson Lock (audit F08/F09). Everything
 * here exists because JS cannot be trusted to be alive:
 *
 *  - SESSION RECORD: operationId + deadline persisted at engage, in BOTH
 *    wall-clock and elapsedRealtime form plus the boot count. Within one boot
 *    the monotonic pair is authoritative; across a reboot the elapsed mapping
 *    is invalid, so expiry falls back to wall clock — and a wall clock that
 *    moved BACKWARDS past the engage moment is treated as expired, because a
 *    clock change must never EXTEND a child's lock.
 *  - POLICY SNAPSHOT: what setLockTaskPackages looked like before WE touched
 *    it. MainActivity is android:lockTaskMode="if_whitelisted", so a package
 *    left on the allowlist after a session re-enters lock task on the next
 *    task launch with no owning session. Restore removes ONLY what this
 *    module added: if the organization's fleet policy had already
 *    allow-listed the app (an intentional permanent kiosk), the snapshot
 *    records that and release leaves the policy exactly as found.
 *  - TEST EVIDENCE: the last REAL protection self-test result, keyed to the
 *    app build + security patch + device-owner status it ran under. The
 *    snapshot reports it only while all three still match — evidence from a
 *    different build/patch/management state is stale and reads as absent.
 *    Nothing here can fabricate a pass; only recordFocusTestResult writes it
 *    and callers hand it the verified outcome they actually observed.
 *
 * All state is device-local (ids, timestamps, package names of THIS app's
 * policy, booleans). No app identities beyond our own, no usage history.
 */
object FocusSessionStore {
  private const val PREFS = "aivo.lessonlock.focusSession"

  // Session record
  private const val KEY_SESSION_ACTIVE = "sessionActive"
  private const val KEY_OPERATION_ID = "operationId"
  private const val KEY_ENGAGED_AT_WALL = "engagedAtWallMs"
  private const val KEY_DEADLINE_WALL = "deadlineWallMs"
  private const val KEY_DEADLINE_ELAPSED = "deadlineElapsedMs"
  private const val KEY_BOOT_COUNT = "bootCount"

  // Policy snapshot (device-owner engages only)
  private const val KEY_POLICY_SNAPSHOT = "policySnapshotTaken"
  private const val KEY_WE_ALLOWLISTED = "weAllowlisted"
  private const val KEY_PRIOR_PACKAGES = "priorLockTaskPackages"
  private const val KEY_PRIOR_FEATURES = "priorLockTaskFeatures"
  private const val KEY_OUR_FEATURES = "ourLockTaskFeatures"

  // Focus self-test evidence
  private const val KEY_TEST_AT = "focusTestAtMs"
  private const val KEY_TEST_PASSED = "focusTestPassed"
  private const val KEY_TEST_CAPABILITY = "focusTestCapability"
  private const val KEY_TEST_APP_BUILD = "focusTestAppBuild"
  private const val KEY_TEST_PATCH = "focusTestSecurityPatch"
  private const val KEY_TEST_OWNER = "focusTestDeviceOwner"

  private const val NO_VALUE = -1L

  const val EXPIRY_ACTION = "com.aivo.lessonlock.FOCUS_DEADLINE_EXPIRED"
  private const val EXPIRY_REQUEST_CODE = 4207

  data class SessionRecord(
    val operationId: String?,
    val engagedAtWallMs: Long,
    val deadlineWallMs: Long?,
    val deadlineElapsedMs: Long?,
    val bootCount: Int,
  )

  data class ReconcileOutcome(
    val hadRecord: Boolean,
    val expired: Boolean,
    val policyRestored: Boolean,
    val operationId: String?,
    /** Non-null when an un-expired deadline remains: ms of elapsedRealtime
     *  left, recomputed for THIS boot so a watchdog can be re-armed. */
    val remainingElapsedMs: Long?,
  )

  private fun prefs(context: Context) =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun bootCount(context: Context): Int = try {
    Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT)
  } catch (t: Throwable) {
    // BOOT_COUNT exists since API 24 (our minSdk); an unreadable value must
    // not crash enforcement — 0 simply means "cannot distinguish boots", and
    // wall-clock expiry still applies.
    0
  }

  /* ---------------------------- session ---------------------------- */

  /**
   * Bind the persisted record to a session operation. Wall + monotonic
   * deadline forms are stored together with the boot count so expiry can be
   * decided honestly whichever of them survives (see class doc).
   */
  fun bindSession(context: Context, operationId: String?, deadlineEpochMs: Long?) {
    val nowWall = System.currentTimeMillis()
    val deadlineElapsed = deadlineEpochMs?.let {
      SystemClock.elapsedRealtime() + (it - nowWall).coerceAtLeast(0L)
    }
    prefs(context).edit()
      .putBoolean(KEY_SESSION_ACTIVE, true)
      .putString(KEY_OPERATION_ID, operationId ?: "")
      .putLong(KEY_ENGAGED_AT_WALL, nowWall)
      .putLong(KEY_DEADLINE_WALL, deadlineEpochMs ?: NO_VALUE)
      .putLong(KEY_DEADLINE_ELAPSED, deadlineElapsed ?: NO_VALUE)
      .putInt(KEY_BOOT_COUNT, bootCount(context))
      .apply()
  }

  /** Record an engage with no session binding (legacy path): policy restore
   *  still applies at release, but there is no deadline to enforce. */
  fun markEngagedWithoutSession(context: Context) {
    if (prefs(context).getBoolean(KEY_SESSION_ACTIVE, false)) return
    prefs(context).edit()
      .putBoolean(KEY_SESSION_ACTIVE, true)
      .putString(KEY_OPERATION_ID, "")
      .putLong(KEY_ENGAGED_AT_WALL, System.currentTimeMillis())
      .putLong(KEY_DEADLINE_WALL, NO_VALUE)
      .putLong(KEY_DEADLINE_ELAPSED, NO_VALUE)
      .putInt(KEY_BOOT_COUNT, bootCount(context))
      .apply()
  }

  fun readSession(context: Context): SessionRecord? {
    val p = prefs(context)
    if (!p.getBoolean(KEY_SESSION_ACTIVE, false)) return null
    val deadlineWall = p.getLong(KEY_DEADLINE_WALL, NO_VALUE)
    val deadlineElapsed = p.getLong(KEY_DEADLINE_ELAPSED, NO_VALUE)
    return SessionRecord(
      operationId = p.getString(KEY_OPERATION_ID, "")?.takeIf { it.isNotEmpty() },
      engagedAtWallMs = p.getLong(KEY_ENGAGED_AT_WALL, 0L),
      deadlineWallMs = deadlineWall.takeIf { it != NO_VALUE },
      deadlineElapsedMs = deadlineElapsed.takeIf { it != NO_VALUE },
      bootCount = p.getInt(KEY_BOOT_COUNT, 0),
    )
  }

  fun clearSession(context: Context) {
    prefs(context).edit()
      .remove(KEY_SESSION_ACTIVE)
      .remove(KEY_OPERATION_ID)
      .remove(KEY_ENGAGED_AT_WALL)
      .remove(KEY_DEADLINE_WALL)
      .remove(KEY_DEADLINE_ELAPSED)
      .remove(KEY_BOOT_COUNT)
      .apply()
  }

  /**
   * Has the record's deadline passed? Same boot → monotonic clock decides.
   * Different boot → wall clock decides, and a wall clock now EARLIER than
   * the engage moment counts as expired (fail-safe: tampering or a reset
   * clock releases, never extends). No deadline → never expires natively.
   */
  fun isExpired(context: Context, record: SessionRecord): Boolean {
    if (record.deadlineWallMs == null) return false
    val sameBoot = record.bootCount == bootCount(context)
    if (sameBoot && record.deadlineElapsedMs != null) {
      return SystemClock.elapsedRealtime() >= record.deadlineElapsedMs
    }
    val nowWall = System.currentTimeMillis()
    if (nowWall < record.engagedAtWallMs) return true
    return nowWall >= record.deadlineWallMs
  }

  /* ------------------------- policy snapshot ------------------------ */

  /**
   * Capture the lock-task policy as it stands BEFORE this module changes it.
   * Idempotent per engagement cycle: once a snapshot exists it is never
   * overwritten (a re-engage inside the same session must not replace the
   * organization's original policy with our own already-modified one).
   */
  fun capturePolicySnapshot(
    context: Context,
    dpm: DevicePolicyManager,
    admin: ComponentName,
    ourFeatures: Int,
  ) {
    val p = prefs(context)
    if (p.getBoolean(KEY_POLICY_SNAPSHOT, false)) return
    val prior = try {
      dpm.getLockTaskPackages(admin).toList()
    } catch (t: Throwable) {
      return // cannot read policy → cannot promise a faithful restore; leave untouched
    }
    val priorFeatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      try {
        dpm.getLockTaskFeatures(admin).toLong()
      } catch (t: Throwable) {
        NO_VALUE
      }
    } else {
      NO_VALUE
    }
    p.edit()
      .putBoolean(KEY_POLICY_SNAPSHOT, true)
      .putBoolean(KEY_WE_ALLOWLISTED, !prior.contains(context.packageName))
      .putString(KEY_PRIOR_PACKAGES, prior.joinToString(" "))
      .putLong(KEY_PRIOR_FEATURES, priorFeatures)
      .putLong(KEY_OUR_FEATURES, ourFeatures.toLong())
      .apply()
  }

  /**
   * Undo ONLY what this module added to the lock-task policy, then drop the
   * snapshot. Rules (audit F08):
   *  - Package was allow-listed before we engaged (organization kiosk
   *    policy) → policy left exactly as found.
   *  - We added it → remove OUR package from the CURRENT list (not a blind
   *    write of the snapshot), so concurrent fleet edits to other packages
   *    survive a session release.
   *  - Features are restored only while they still equal what we set —
   *    a third party's change wins over our restore.
   *  - Device-owner authority already revoked → nothing restorable (the OS
   *    dropped the policies with the admin); snapshot is cleared.
   */
  fun restorePolicyIfOurs(context: Context): Boolean {
    val p = prefs(context)
    if (!p.getBoolean(KEY_POLICY_SNAPSHOT, false)) return false
    val weAllowlisted = p.getBoolean(KEY_WE_ALLOWLISTED, false)
    val priorFeatures = p.getLong(KEY_PRIOR_FEATURES, NO_VALUE)
    val ourFeatures = p.getLong(KEY_OUR_FEATURES, NO_VALUE)
    if (!weAllowlisted) {
      // Organization kiosk policy: nothing of ours to undo, ever.
      clearPolicySnapshot(context)
      return false
    }
    val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    if (!dpm.isDeviceOwnerApp(context.packageName)) {
      // Authority revoked: the OS dropped our policies with the admin.
      clearPolicySnapshot(context)
      return false
    }
    val admin = ComponentName(context, LessonLockAdminReceiver::class.java)
    var restored = false
    try {
      val current = dpm.getLockTaskPackages(admin).toMutableList()
      if (current.remove(context.packageName)) {
        dpm.setLockTaskPackages(admin, current.toTypedArray())
        restored = true
      }
    } catch (t: Throwable) {
      // Policy write refused. The snapshot is deliberately KEPT so the next
      // reconcile pass retries — clearing it here would leak the session's
      // allowlist entry permanently (an if_whitelisted re-lock trap).
      return false
    }
    if (
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
      priorFeatures != NO_VALUE &&
      ourFeatures != NO_VALUE
    ) {
      try {
        if (dpm.getLockTaskFeatures(admin).toLong() == ourFeatures) {
          dpm.setLockTaskFeatures(admin, priorFeatures.toInt())
        }
      } catch (t: Throwable) {
        /* feature restore is best-effort; the allowlist restore above is the
           re-entry guarantee */
      }
    }
    // The allowlist no longer carries our addition (removed now, or already
    // gone) — the snapshot is settled.
    clearPolicySnapshot(context)
    return restored
  }

  private fun clearPolicySnapshot(context: Context) {
    prefs(context).edit()
      .remove(KEY_POLICY_SNAPSHOT)
      .remove(KEY_WE_ALLOWLISTED)
      .remove(KEY_PRIOR_PACKAGES)
      .remove(KEY_PRIOR_FEATURES)
      .remove(KEY_OUR_FEATURES)
      .apply()
  }

  /* --------------------------- reconcile ---------------------------- */

  /**
   * Settle the persisted record against reality. Runs from module create,
   * activity resume, the watchdog, the expiry alarm receiver, and the JS
   * reconcile call — every place the process can wake up owning stale state.
   * Expired → restore policy + clear the record (the caller additionally
   * stops an active lock task where it has an Activity to do it with).
   * Un-expired with a deadline → hand back the remaining time so the caller
   * can re-arm a watchdog for THIS boot.
   */
  fun reconcile(context: Context): ReconcileOutcome {
    val record = readSession(context)
      ?: return ReconcileOutcome(
        hadRecord = false,
        expired = false,
        // A policy snapshot without a session record is a crash between
        // configure and bind — undo our half-applied policy.
        policyRestored = restorePolicyIfOurs(context),
        operationId = null,
        remainingElapsedMs = null,
      )
    if (isExpired(context, record)) {
      val restored = restorePolicyIfOurs(context)
      clearSession(context)
      cancelExpiryAlarm(context)
      return ReconcileOutcome(true, true, restored, record.operationId, null)
    }
    val remaining = when {
      record.deadlineWallMs == null -> null
      record.bootCount == bootCount(context) && record.deadlineElapsedMs != null ->
        (record.deadlineElapsedMs - SystemClock.elapsedRealtime()).coerceAtLeast(0L)
      else ->
        (record.deadlineWallMs - System.currentTimeMillis()).coerceAtLeast(0L)
    }
    return ReconcileOutcome(true, false, false, record.operationId, remaining)
  }

  /* ------------------------- expiry alarm --------------------------- */

  private fun expiryPendingIntent(context: Context): PendingIntent {
    val intent = Intent(context, FocusExpiryReceiver::class.java).setAction(EXPIRY_ACTION)
    return PendingIntent.getBroadcast(
      context,
      EXPIRY_REQUEST_CODE,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  /**
   * Backstop for the in-process watchdog: an INEXACT while-idle alarm at the
   * deadline. Exact alarms are deliberately NOT used — SCHEDULE_EXACT_ALARM
   * is a user-revocable special access on API 31+ and this app cannot assume
   * it. setAndAllowWhileIdle needs no permission and fires within the OS's
   * batching window even in Doze; combined with the watchdog (awake device)
   * and the resume/create reconcile (next interaction) the honest claim is:
   * cleanup is on time while the device is awake, within the OS alarm window
   * while it dozes, and always before the next user interaction. Scheduling
   * failure degrades to the other two layers, never to a crash.
   */
  fun armExpiryAlarm(context: Context, deadlineElapsedMs: Long) {
    try {
      val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      am.setAndAllowWhileIdle(
        AlarmManager.ELAPSED_REALTIME_WAKEUP,
        deadlineElapsedMs,
        expiryPendingIntent(context),
      )
    } catch (t: Throwable) {
      /* watchdog + reconcile remain; see doc above */
    }
  }

  fun cancelExpiryAlarm(context: Context) {
    try {
      val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      am.cancel(expiryPendingIntent(context))
    } catch (t: Throwable) {
      /* an orphaned alarm firing later is harmless: reconcile is idempotent */
    }
  }

  /* ------------------------- test evidence -------------------------- */

  /**
   * Persist the outcome of a REAL protection self-test, keyed to the state
   * it ran under. `passed` is whatever the test truly observed — this store
   * never upgrades it.
   */
  fun recordTestResult(
    context: Context,
    passed: Boolean,
    capability: String,
    appBuild: String,
    securityPatch: String?,
    isDeviceOwner: Boolean,
  ) {
    prefs(context).edit()
      .putLong(KEY_TEST_AT, System.currentTimeMillis())
      .putBoolean(KEY_TEST_PASSED, passed)
      .putString(KEY_TEST_CAPABILITY, capability)
      .putString(KEY_TEST_APP_BUILD, appBuild)
      .putString(KEY_TEST_PATCH, securityPatch ?: "")
      .putBoolean(KEY_TEST_OWNER, isDeviceOwner)
      .apply()
  }

  /**
   * Evidence of the last self-test, or null when none was recorded or the
   * world changed underneath it (app build, security patch, or device-owner
   * status differ from the test run) — stale evidence reads as ABSENT, so a
   * new build/patch/management state always demands a fresh test before any
   * verified claim (audit F09: no hardcoded passes).
   */
  fun readTestEvidence(
    context: Context,
    appBuild: String,
    securityPatch: String?,
    isDeviceOwner: Boolean,
  ): Map<String, Any?>? {
    val p = prefs(context)
    val at = p.getLong(KEY_TEST_AT, NO_VALUE)
    if (at == NO_VALUE) return null
    val invalidated =
      p.getString(KEY_TEST_APP_BUILD, "") != appBuild ||
        p.getString(KEY_TEST_PATCH, "") != (securityPatch ?: "") ||
        p.getBoolean(KEY_TEST_OWNER, false) != isDeviceOwner
    if (invalidated) return null
    return mapOf(
      "testedAtMs" to at,
      "passed" to p.getBoolean(KEY_TEST_PASSED, false),
      "capability" to (p.getString(KEY_TEST_CAPABILITY, "") ?: ""),
    )
  }
}

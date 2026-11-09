package com.aivo.lessonlock

import android.app.Activity
import android.app.ActivityManager
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.view.WindowManager
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private class NoActivityException :
  CodedException("E_NO_ACTIVITY", "Lesson Lock needs a foreground activity", null)

/**
 * Lesson Lock — native enforcement for the AIVO Pad (AivoOS is Android-based)
 * and Android BYO devices.
 *
 * Built on Android Lock Task Mode (DevicePolicyManager):
 *  - Device owner / dedicated device (AivoOS factory provisioning or MDM):
 *    setLockTaskPackages + startLockTask → FULL lock-task mode
 *    (LOCK_TASK_MODE_LOCKED). Home, recents, status bar and other apps are
 *    blocked.
 *  - Otherwise: startLockTask falls back to SCREEN PINNING
 *    (LOCK_TASK_MODE_PINNED) — Android asks the user to confirm and an
 *    intentional unpin gesture exists. Weaker, honest fallback for BYO
 *    devices; the UI copy must not promise more, and PINNED is NEVER
 *    reported as LOCKED.
 *
 * HONESTY CONTRACT (structured API): every `verified` flag is computed by
 * querying ActivityManager.getLockTaskModeState() AFTER the corresponding
 * start/stop call — never assumed from the call having returned. Because
 * startLockTask() on an unmanaged device first shows the system pinning
 * confirmation, the structured engage result may honestly report
 * verified=false while the dialog is still up; the 'lockStateChanged' event
 * reports the transition once the user confirms.
 *
 * EMERGENCY CALLS — what Android guarantees in lock task mode:
 *  - The platform itself keeps emergency calling reachable while a task is
 *    locked: the system Emergency Dialer (ACTION_EMERGENCY_DIAL) is exempt
 *    from lock-task restrictions and is launched by the system above the
 *    locked task, and DevicePolicyManager exposes NO API that would let a
 *    device owner disable outgoing emergency calls. On devices with a
 *    keyguard, the lock screen's Emergency button remains available whenever
 *    the keyguard is shown.
 *  - We reinforce (never narrow) that guarantee on API 28+ by explicitly
 *    keeping LOCK_TASK_FEATURE_GLOBAL_ACTIONS enabled (the power-button
 *    long-press menu, Android's own default — the learner can always power
 *    the device off) and enabling LOCK_TASK_FEATURE_KEYGUARD (so if the
 *    screen does lock, the keyguard — with its Emergency button — is shown
 *    rather than being suppressed). Nothing in this module ever disables an
 *    emergency path.
 *
 * The screen is kept awake while a lesson lock is active (a Pad that sleeps
 * mid-lesson invites fiddling with the power button).
 *
 * SESSION vs FLEET POLICY (audit F08): MainActivity is
 * android:lockTaskMode="if_whitelisted", so the allowlist itself is an
 * engagement trigger — a package left on it after a session re-enters lock
 * task on the next task launch with no owning session. Every engage
 * snapshots the pre-existing lock-task policy (FocusSessionStore); every
 * verified release restores it by removing ONLY what this module added. An
 * organization's intentional permanent kiosk policy (the app was already
 * allow-listed before we engaged) is never cleared.
 *
 * DURATION SAFETY (audit F09): the structured engage accepts a session
 * binding (operationId + absolute deadline) persisted natively, so cleanup
 * does not depend on JavaScript being alive. Three independent layers:
 *  1. a main-looper watchdog (fires on time while the device is awake —
 *     which a locked, screen-held-on session is);
 *  2. an INEXACT while-idle alarm (no SCHEDULE_EXACT_ALARM assumption —
 *     that special access is user-revocable on API 31+ and this app does
 *     not rely on it; the OS may batch the alarm within its while-idle
 *     window);
 *  3. a reconcile pass on module create and every activity resume.
 * Honest claim: release at the deadline while awake; within the OS alarm
 * window while dozing; always before the next user interaction. Deadlines
 * use elapsedRealtime within a boot; across a reboot the wall clock
 * decides, and a wall clock that moved BACKWARDS past the engage moment
 * expires the session — a clock change never extends a lock. If every
 * layer is somehow defeated the OS-supported escapes remain: the unpin
 * gesture (PINNED), the power menu (GLOBAL_ACTIONS kept), and the
 * keyguard's emergency affordances.
 *
 * FORBIDDEN TECHNIQUES: no AccessibilityService, no overlays, no
 * usage-access polling, no VPN, no device-admin loopholes. Enforcement is
 * Lock Task Mode or nothing; anything weaker is reported honestly as
 * in_app_focus_only.
 *
 * PRIVACY: everything returned here is device-local hardware/OS state
 * (booleans, enum strings, versions, timestamps). No app identities, no
 * usage history.
 */
class LessonLockModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  private fun dpm(): DevicePolicyManager =
    context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager

  private fun adminComponent(): ComponentName =
    ComponentName(context, LessonLockAdminReceiver::class.java)

  private fun isDeviceOwner(): Boolean = dpm().isDeviceOwnerApp(context.packageName)

  /** Raw OS lock-task state (ActivityManager.getLockTaskModeState()). */
  private fun lockTaskModeState(): Int {
    val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    return am.lockTaskModeState
  }

  private fun lockTaskActive(): Boolean = lockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE

  /**
   * Exact mapping of ActivityManager.getLockTaskModeState() to the shared
   * contract strings (packages/focus-contract/src/capability.ts —
   * AndroidLockTaskModeState). PINNED and LOCKED are distinct on purpose:
   * PINNED must never be presented as LOCKED.
   */
  private fun lockTaskModeStateString(state: Int): String = when (state) {
    ActivityManager.LOCK_TASK_MODE_LOCKED -> "LOCK_TASK_MODE_LOCKED"
    ActivityManager.LOCK_TASK_MODE_PINNED -> "LOCK_TASK_MODE_PINNED"
    else -> "LOCK_TASK_MODE_NONE"
  }

  /**
   * Capability actually ENGAGED for a given queried state (FocusCapability
   * strings from the shared contract). NONE → in_app_focus_only: the app
   * keeps running with only its in-app guard.
   */
  private fun engagedCapability(stateString: String): String = when (stateString) {
    "LOCK_TASK_MODE_LOCKED" -> "managed_android_lock_task"
    "LOCK_TASK_MODE_PINNED" -> "android_screen_pinning"
    else -> "in_app_focus_only"
  }

  /**
   * Capability this device can OFFER right now (used by getLockState when no
   * lock is engaged). This is a description of the available mechanism, not
   * a verified-engagement claim — the engagement truth is always the
   * lockTaskModeState field returned alongside it.
   */
  private fun offeredCapability(stateString: String, deviceOwner: Boolean): String = when {
    stateString == "LOCK_TASK_MODE_LOCKED" -> "managed_android_lock_task"
    stateString == "LOCK_TASK_MODE_PINNED" -> "android_screen_pinning"
    deviceOwner -> "managed_android_lock_task"
    else -> "android_screen_pinning"
  }

  /**
   * Allow-list this package for lock task against our admin receiver and, on
   * API 28+, configure lock-task features per the emergency-call notes in the
   * class doc (GLOBAL_ACTIONS kept, KEYGUARD enabled). Device owner only.
   *
   * The pre-existing policy is snapshotted FIRST (audit F08) so a verified
   * release can undo exactly what this call added — and only that. Adding
   * ourselves to the existing list (instead of replacing it) keeps an
   * organization's own kiosk allowlist intact for the session's duration.
   */
  private fun configureLockTaskPolicy() {
    FocusSessionStore.capturePolicySnapshot(context, dpm(), adminComponent(), OUR_LOCK_TASK_FEATURES)
    val current = try {
      dpm().getLockTaskPackages(adminComponent()).toMutableList()
    } catch (t: Throwable) {
      mutableListOf()
    }
    if (!current.contains(context.packageName)) current.add(context.packageName)
    dpm().setLockTaskPackages(adminComponent(), current.toTypedArray())
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      dpm().setLockTaskFeatures(adminComponent(), OUR_LOCK_TASK_FEATURES)
    }
  }

  /**
   * Poll getLockTaskModeState() until `satisfied` or `timeoutMs` elapses,
   * then hand the FINAL queried state to `onSettled`. startLockTask /
   * stopLockTask apply asynchronously (and pinning additionally waits on the
   * user's confirmation dialog), so a bounded wait keeps the result honest
   * without hanging: on timeout we resolve with whatever the OS truly
   * reports, never with an assumed success.
   */
  private fun awaitLockTaskState(
    timeoutMs: Long,
    satisfied: (Int) -> Boolean,
    onSettled: (Int) -> Unit,
  ) {
    val handler = Handler(Looper.getMainLooper())
    val deadline = SystemClock.elapsedRealtime() + timeoutMs
    lateinit var check: Runnable
    check = Runnable {
      val state = lockTaskModeState()
      if (satisfied(state) || SystemClock.elapsedRealtime() >= deadline) {
        onSettled(state)
      } else {
        handler.postDelayed(check, POLL_INTERVAL_MS)
      }
    }
    check.run()
  }

  private fun deviceIdentityMap(): Map<String, String> {
    val serial = try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && isDeviceOwner()) Build.getSerial() else null
    } catch (t: Throwable) {
      null
    } ?: Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID)
      ?: "unknown"
    return mapOf("serial" to serial, "model" to (Build.MODEL ?: ""))
  }

  private fun androidVersionString(): String =
    "${Build.VERSION.RELEASE ?: "unknown"} (SDK ${Build.VERSION.SDK_INT})"

  private fun appBuildString(): String = try {
    val info = context.packageManager.getPackageInfo(context.packageName, 0)
    val code = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      info.longVersionCode
    } else {
      @Suppress("DEPRECATION")
      info.versionCode.toLong()
    }
    "${info.versionName ?: "unknown"} ($code)"
  } catch (t: Throwable) {
    "unknown"
  }

  /**
   * AivoOS build stamp: ro.aivoos.version, set only by the AivoOS factory
   * image. android.os.SystemProperties is @hide, so read it via reflection;
   * null (never a fabricated value) when absent, blank, or unreadable.
   */
  private fun aivoosVersion(): String? = try {
    val clazz = Class.forName("android.os.SystemProperties")
    val get = clazz.getMethod("get", String::class.java)
    val value = get.invoke(null, "ro.aivoos.version") as? String
    if (value.isNullOrBlank()) null else value
  } catch (t: Throwable) {
    null
  }

  /** Last state observed by the change detector; null until the baseline read. */
  private var lastKnownState: Int? = null

  /**
   * Re-query the OS and emit 'lockStateChanged' if the lock-task state moved
   * since the last observation. Called on activity resume (poll-on-resume:
   * Android has no public broadcast for pinning exits, so the foreground
   * hook is the honest detection point for the unpin gesture), from the
   * device-owner admin-receiver callbacks via LockStateBridge, and after
   * every engage/release settles. The first observation only sets the
   * baseline — it is not a transition.
   */
  private fun notifyLockStateMaybeChanged() {
    val state = try {
      lockTaskModeState()
    } catch (t: Throwable) {
      return
    }
    val previous = lastKnownState
    lastKnownState = state
    if (previous == null || previous == state) return
    val stateString = lockTaskModeStateString(state)
    sendEvent(
      "lockStateChanged",
      mapOf(
        "lockTaskModeState" to stateString,
        "isDeviceOwner" to try { isDeviceOwner() } catch (t: Throwable) { false },
        "capability" to engagedCapability(stateString),
        "timestampMs" to System.currentTimeMillis(),
      ),
    )
  }

  /** Security patch level (API 23+); null when the build leaves it blank. */
  private fun securityPatchString(): String? =
    Build.VERSION.SECURITY_PATCH?.takeIf { it.isNotBlank() }

  /* ---------------- native duration safety (audit F09) ---------------- */

  private val mainHandler = Handler(Looper.getMainLooper())
  private var expiryWatchdog: Runnable? = null

  private fun disarmWatchdog() {
    expiryWatchdog?.let { mainHandler.removeCallbacks(it) }
    expiryWatchdog = null
  }

  /**
   * Arm the in-process deadline check. postDelayed counts uptime, which can
   * lag elapsedRealtime across deep sleep — harmless here because the
   * callback re-evaluates the persisted deadline (performReconcile) instead
   * of releasing blindly, and re-arms itself when time genuinely remains.
   */
  private fun armWatchdog(delayMs: Long) {
    disarmWatchdog()
    val check = Runnable { performReconcile() }
    expiryWatchdog = check
    mainHandler.postDelayed(check, delayMs.coerceAtLeast(0L))
  }

  /** A release the OS confirmed (NONE): undo session policy + timers. */
  private fun settleReleasedSession() {
    disarmWatchdog()
    FocusSessionStore.cancelExpiryAlarm(context)
    FocusSessionStore.restorePolicyIfOurs(context)
    FocusSessionStore.clearSession(context)
  }

  /**
   * Settle the persisted native session against reality (main thread).
   * Expired → stop any lock task this process still holds, restore the
   * policy, clear the record, and tell JS ('focusSessionExpired' + the
   * ordinary state-change event). Un-expired with a deadline → (re-)arm the
   * watchdog for this boot. Idempotent — safe from create, resume, the
   * watchdog, the alarm receiver, and the JS reconcile call.
   */
  private fun performReconcile(): Map<String, Any?> {
    val outcome = FocusSessionStore.reconcile(context)
    var lockReleased = false
    if (outcome.expired) {
      disarmWatchdog()
      val activity: Activity? = appContext.currentActivity
      if (activity != null && lockTaskActive()) {
        try {
          activity.stopLockTask()
          lockReleased = true
        } catch (t: Throwable) {
          /* the state read below reports whatever is really left */
        }
        try {
          activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } catch (_: Throwable) {
          /* cosmetic */
        }
      }
      // Reporting must never break enforcement: this can run at module
      // create, before the JS side is ready to hear anything.
      try {
        sendEvent(
          "focusSessionExpired",
          mapOf(
            "operationId" to (outcome.operationId ?: ""),
            "expiredAtMs" to System.currentTimeMillis(),
          ),
        )
        notifyLockStateMaybeChanged()
      } catch (t: Throwable) {
        /* the released state is re-read by the next poll/resume */
      }
    } else if (outcome.hadRecord) {
      outcome.remainingElapsedMs?.let { armWatchdog(it) }
    } else {
      disarmWatchdog()
    }
    return mapOf(
      "hadRecord" to outcome.hadRecord,
      "expired" to outcome.expired,
      "policyRestored" to outcome.policyRestored,
      "lockReleased" to lockReleased,
      "operationId" to outcome.operationId,
      "lockTaskModeState" to try {
        lockTaskModeStateString(lockTaskModeState())
      } catch (t: Throwable) {
        null
      },
    )
  }

  private fun buildEngageResult(
    requestedMode: String,
    deviceOwner: Boolean,
    state: Int,
    engagementError: Throwable?,
  ): Map<String, Any?> {
    val stateString = lockTaskModeStateString(state)
    // Verified = the OS state satisfies the REQUESTED mode. A managed/AivoOS
    // request is only verified by LOCKED — PINNED never satisfies it.
    val verified = when (requestedMode) {
      "aivoos_verified", "managed_android_lock_task" -> stateString == "LOCK_TASK_MODE_LOCKED"
      else -> stateString != "LOCK_TASK_MODE_NONE"
    }
    val errorCode = when {
      engagementError != null -> "E_LESSON_LOCK_START"
      !verified -> "E_LOCK_VERIFY_FAILED"
      else -> null
    }
    return mapOf(
      "requestedMode" to requestedMode,
      "isDeviceOwner" to deviceOwner,
      "lockTaskModeState" to stateString,
      "verified" to verified,
      "capability" to engagedCapability(stateString),
      "errorCode" to errorCode,
      "errorMessage" to engagementError?.message,
      // Engage failures are recoverable: the caller may retry, wait for the
      // pinning confirmation (lockStateChanged), or continue in-app.
      "recoverable" to (errorCode != null),
      "timestampMs" to System.currentTimeMillis(),
      "deviceIdentity" to deviceIdentityMap(),
      "androidVersion" to androidVersionString(),
      "appBuild" to appBuildString(),
      "aivoosVersion" to aivoosVersion(),
      "securityPatch" to securityPatchString(),
    )
  }

  /**
   * Shared engage body. When a session binding is present it is persisted
   * FIRST (fail-safe ordering: a crash between persist and assert leaves a
   * record the create-time reconcile settles, never an untracked lock), the
   * policy snapshot is taken inside configureLockTaskPolicy before any
   * mutation, and — when the binding carries a deadline — the watchdog and
   * the while-idle alarm are armed after the OS answers.
   */
  private fun engageInternal(
    requestedMode: String,
    sessionOptions: Map<String, Any?>?,
    promise: Promise,
  ) {
    val activity: Activity? = appContext.currentActivity
    if (activity == null) {
      promise.reject(NoActivityException())
      return
    }
    activity.runOnUiThread {
      if (sessionOptions != null) {
        FocusSessionStore.bindSession(
          context,
          sessionOptions["operationId"] as? String,
          (sessionOptions["deadlineEpochMs"] as? Number)?.toLong(),
        )
      } else {
        FocusSessionStore.markEngagedWithoutSession(context)
      }
      val deviceOwner = isDeviceOwner()
      var engagementError: Throwable? = null
      try {
        if (deviceOwner) configureLockTaskPolicy()
        if (!lockTaskActive()) activity.startLockTask()
        activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      } catch (t: Throwable) {
        engagementError = t
      }
      FocusSessionStore.readSession(context)?.deadlineElapsedMs?.let { deadlineElapsed ->
        armWatchdog(deadlineElapsed - SystemClock.elapsedRealtime())
        FocusSessionStore.armExpiryAlarm(context, deadlineElapsed)
      }
      val wantLocked =
        requestedMode == "aivoos_verified" || requestedMode == "managed_android_lock_task"
      awaitLockTaskState(
        timeoutMs = if (engagementError != null) 0L else ENGAGE_VERIFY_TIMEOUT_MS,
        satisfied = { state ->
          if (wantLocked) {
            state == ActivityManager.LOCK_TASK_MODE_LOCKED
          } else {
            state != ActivityManager.LOCK_TASK_MODE_NONE
          }
        },
      ) { state ->
        promise.resolve(buildEngageResult(requestedMode, deviceOwner, state, engagementError))
        notifyLockStateMaybeChanged()
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("LessonLock")

    Events("lockStateChanged", "focusSessionExpired")

    OnCreate {
      lastKnownState = try {
        lockTaskModeState()
      } catch (t: Throwable) {
        null
      }
      LockStateBridge.listener = { notifyLockStateMaybeChanged() }
      LockStateBridge.expiryListener = { mainHandler.post { performReconcile() } }
      // Create-time reconcile (audit F08/F09): the process may be waking up
      // owning a stale record — an expired session whose deadline passed
      // while we were dead, or a policy snapshot from a crash mid-engage.
      // if_whitelisted can have auto-relocked this launch before JS exists;
      // this pass settles it from persisted native truth alone.
      mainHandler.post { performReconcile() }
    }

    OnDestroy {
      LockStateBridge.listener = null
      LockStateBridge.expiryListener = null
      disarmWatchdog()
      // The while-idle alarm is deliberately NOT cancelled here: it is the
      // layer that survives this instance, and reconcile is idempotent.
    }

    // Poll-on-resume: the unpin gesture and system-initiated exits have no
    // public broadcast, so re-query whenever the activity returns to the
    // foreground (device-owner transitions additionally arrive immediately
    // through LockStateBridge). The reconcile ALSO runs here: a deadline
    // that passed while the device dozed (watchdog delayed, alarm batched)
    // is settled before the learner can interact with a stale lock.
    OnActivityEntersForeground {
      performReconcile()
      notifyLockStateMaybeChanged()
    }

    /** True when the AIVO app is the provisioned device owner (AivoOS / MDM). */
    Function("isDeviceOwner") { isDeviceOwner() }

    /** True while lock task / screen pinning is currently engaged. */
    Function("isLockTaskActive") { lockTaskActive() }

    /** Admin extras captured during device-owner provisioning (QR flow), or null. */
    Function("getProvisioningExtras") { ProvisioningStore.read(context) }

    /** Drop the captured extras once the enrollment code has been settled. */
    Function("clearProvisioningExtras") { ProvisioningStore.clear(context) }

    /**
     * Identity for enrollment redemption. The hardware serial is readable
     * when we are device owner (the AIVO Pad path); otherwise fall back to
     * ANDROID_ID so BYO devices still enroll with a stable identifier.
     */
    Function("getDeviceIdentity") { deviceIdentityMap() }

    /**
     * Current lock state, straight from the OS — safe to call at any time
     * and the caller's re-query path after any failure.
     */
    Function("getLockState") {
      val deviceOwner = isDeviceOwner()
      val stateString = lockTaskModeStateString(lockTaskModeState())
      mapOf(
        "isDeviceOwner" to deviceOwner,
        "lockTaskModeState" to stateString,
        "capability" to offeredCapability(stateString, deviceOwner),
      )
    }

    /**
     * Durable capability snapshot (audit F09) — a plain read, callable
     * BEFORE any engage and after every cold start, so the capability
     * report never has to wait for an engagement to learn what this device
     * is. OS identity strings here describe the build; they are never a
     * substitute for trusted management provenance (the server derives that
     * from enrollment, F07). focusTestEvidence is the persisted result of
     * the last REAL protection self-test, and reads as null whenever the
     * app build, security patch, or device-owner status changed since that
     * test ran — stale evidence is absent evidence.
     */
    Function("getCapabilitySnapshot") {
      val deviceOwner = try {
        isDeviceOwner()
      } catch (t: Throwable) {
        false
      }
      val stateString: String? = try {
        lockTaskModeStateString(lockTaskModeState())
      } catch (t: Throwable) {
        null
      }
      val patch = securityPatchString()
      val build = appBuildString()
      mapOf(
        "isDeviceOwner" to deviceOwner,
        "lockTaskPermitted" to try {
          dpm().isLockTaskPermitted(context.packageName)
        } catch (t: Throwable) {
          false
        },
        "lockTaskModeState" to stateString,
        "offeredCapability" to offeredCapability(stateString ?: "LOCK_TASK_MODE_NONE", deviceOwner),
        "androidVersion" to androidVersionString(),
        "securityPatch" to patch,
        "appBuild" to build,
        "aivoosVersion" to aivoosVersion(),
        "deviceIdentity" to deviceIdentityMap(),
        "focusTestEvidence" to FocusSessionStore.readTestEvidence(context, build, patch, deviceOwner),
        "timestampMs" to System.currentTimeMillis(),
      )
    }

    /**
     * Persist the outcome of a REAL protection self-test (the value the
     * test flow actually observed — this function upgrades nothing, audit
     * F09). Evidence is keyed to the current app build + security patch +
     * device-owner status and invalidates automatically when any of them
     * change. Returns the evidence as the snapshot will now report it.
     */
    Function("recordFocusTestResult") { passed: Boolean, capability: String ->
      val deviceOwner = try {
        isDeviceOwner()
      } catch (t: Throwable) {
        false
      }
      val patch = securityPatchString()
      val build = appBuildString()
      FocusSessionStore.recordTestResult(context, passed, capability, build, patch, deviceOwner)
      FocusSessionStore.readTestEvidence(context, build, patch, deviceOwner)
    }

    /**
     * Settle persisted native session state against reality on demand (the
     * JS recovery path calls this when its own storage is empty — audit
     * F08: native state is probed even with no JS session). Runs on the
     * main thread; resolves { hadRecord, expired, policyRestored,
     * lockReleased, operationId, lockTaskModeState }.
     */
    AsyncFunction("reconcileNativeSession") { promise: Promise ->
      mainHandler.post { promise.resolve(performReconcile()) }
    }

    /**
     * Provisioning verification for the managed (Android Enterprise QR)
     * setup flow: device-owner status, the exact admin component the OS
     * holds policies against, and whether this package is currently
     * lock-task allow-listed.
     */
    Function("verifyManagedProvisioning") {
      mapOf(
        "isDeviceOwner" to isDeviceOwner(),
        "adminComponent" to adminComponent().flattenToString(),
        "lockTaskPermitted" to try {
          dpm().isLockTaskPermitted(context.packageName)
        } catch (t: Throwable) {
          false
        },
      )
    }

    /**
     * Structured engage. Attempts lock task / pinning, then VERIFIES by
     * re-querying getLockTaskModeState() (bounded poll — see
     * awaitLockTaskState). Resolves a full result map even on engagement
     * failure (errorCode set, capability degraded to in_app_focus_only);
     * rejects only when there is no foreground activity to lock.
     * Kept for stale JS bundles; new callers use engageFocusSession so the
     * native layer holds the session binding (audit F09).
     */
    AsyncFunction("engageFocus") { requestedMode: String, promise: Promise ->
      engageInternal(requestedMode, null, promise)
    }

    /**
     * Structured engage WITH the owning session's binding:
     * { operationId: string, deadlineEpochMs: number|null }. The binding is
     * persisted natively BEFORE the lock is asserted, so expiry/cleanup does
     * not depend on JavaScript staying alive (class doc, DURATION SAFETY).
     */
    AsyncFunction("engageFocusSession") { requestedMode: String, options: Map<String, Any?>, promise: Promise ->
      engageInternal(requestedMode, options, promise)
    }

    /**
     * Structured release. Stops lock task if active, clears the keep-awake
     * flag, then VERIFIES by re-querying the OS: verified=true only when the
     * state is LOCK_TASK_MODE_NONE. A throwing stopLockTask REJECTS with
     * E_LESSON_LOCK_STOP (typed, never swallowed) — the caller can then
     * re-query via getLockState(). A non-throwing stop that leaves the lock
     * active resolves honestly with verified=false + E_RELEASE_VERIFY_FAILED.
     */
    AsyncFunction("releaseFocus") { promise: Promise ->
      val activity: Activity? = appContext.currentActivity
      if (activity == null) {
        // No foreground activity: stopLockTask() cannot be issued, but the
        // OS can still be ASKED. A backgrounded release used to reject here
        // and read as "call failed" upstream; the state-only answer lets the
        // settlement primitive see the real lock state (usually NONE once
        // the task left the foreground) instead of manufacturing recovery
        // states for every release that happens while backgrounded.
        val state = lockTaskModeState()
        val verified = state == ActivityManager.LOCK_TASK_MODE_NONE
        if (verified) settleReleasedSession()
        promise.resolve(
          mapOf(
            "released" to false,
            "lockTaskModeState" to lockTaskModeStateString(state),
            "verified" to verified,
            "errorCode" to if (verified) null else "E_NO_ACTIVITY",
            "recoverable" to !verified,
            "timestampMs" to System.currentTimeMillis(),
          ),
        )
        return@AsyncFunction
      }
      activity.runOnUiThread {
        try {
          if (lockTaskActive()) activity.stopLockTask()
        } catch (t: Throwable) {
          promise.reject(CodedException("E_LESSON_LOCK_STOP", t.message, t))
          return@runOnUiThread
        }
        // Outside the release try-block: a cosmetic clearFlags throw must
        // never masquerade as a failed release.
        try {
          activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } catch (_: Throwable) {
          /* keep-screen-on flag is cosmetic; the release verdict is the OS state */
        }
        awaitLockTaskState(
          timeoutMs = RELEASE_VERIFY_TIMEOUT_MS,
          satisfied = { it == ActivityManager.LOCK_TASK_MODE_NONE },
        ) { state ->
          val verified = state == ActivityManager.LOCK_TASK_MODE_NONE
          // Verified releases settle the native session: session-added
          // policy restored (audit F08 — no unowned re-lock on the next
          // task launch), record + timers cleared. An unverified stop keeps
          // the record: the protection is still standing.
          if (verified) settleReleasedSession()
          promise.resolve(
            mapOf(
              // released = stopLockTask completed without throwing;
              // verified = the OS confirms NONE. Both are reported so the
              // caller always sees the truth.
              "released" to true,
              "lockTaskModeState" to lockTaskModeStateString(state),
              "verified" to verified,
              "errorCode" to if (verified) null else "E_RELEASE_VERIFY_FAILED",
              "recoverable" to !verified,
              "timestampMs" to System.currentTimeMillis(),
            ),
          )
          notifyLockStateMaybeChanged()
        }
      }
    }

    /**
     * LEGACY engage — kept byte-compatible for existing callers
     * (TutorStage → LessonLockProvider): resolves the MECHANISM used
     * ("lock_task" | "screen_pinning") without post-engagement verification.
     * New callers must use engageFocus for the verified truth.
     */
    AsyncFunction("startLessonLock") { promise: Promise ->
      val activity: Activity? = appContext.currentActivity
      if (activity == null) {
        promise.reject(NoActivityException())
        return@AsyncFunction
      }
      activity.runOnUiThread {
        try {
          // Legacy engages carry no session binding, but the policy
          // snapshot/restore contract still applies (audit F08): record
          // that WE engaged so release can undo what we added.
          FocusSessionStore.markEngagedWithoutSession(context)
          val mode = if (isDeviceOwner()) {
            configureLockTaskPolicy()
            if (!lockTaskActive()) activity.startLockTask()
            "lock_task"
          } else {
            if (!lockTaskActive()) activity.startLockTask()
            "screen_pinning"
          }
          activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
          promise.resolve(mode)
          notifyLockStateMaybeChanged()
        } catch (t: Throwable) {
          promise.reject(CodedException("E_LESSON_LOCK_START", t.message, t))
        }
      }
    }

    /** LEGACY release — stopLockTask + let the screen sleep. Safe when not locked. */
    AsyncFunction("stopLessonLock") { promise: Promise ->
      val activity: Activity? = appContext.currentActivity
      if (activity == null) {
        promise.reject(NoActivityException())
        return@AsyncFunction
      }
      activity.runOnUiThread {
        try {
          if (lockTaskActive()) activity.stopLockTask()
          activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
          if (!lockTaskActive()) settleReleasedSession()
          promise.resolve(null)
          notifyLockStateMaybeChanged()
        } catch (t: Throwable) {
          promise.reject(CodedException("E_LESSON_LOCK_STOP", t.message, t))
        }
      }
    }
  }

  companion object {
    private const val POLL_INTERVAL_MS = 50L

    /**
     * The lock-task features THIS module sets while a session runs (see the
     * emergency-call notes above). Also the fingerprint the policy restore
     * compares against: features still equal to ours → restore the prior
     * value; changed by a third party → their change wins.
     */
    private const val OUR_LOCK_TASK_FEATURES =
      DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS or
        DevicePolicyManager.LOCK_TASK_FEATURE_KEYGUARD

    /**
     * Bounded verification windows. Whitelisted lock task settles fast;
     * pinning may legitimately outlast the window while the user reads the
     * system confirmation dialog — the result is then an honest
     * verified=false and the eventual confirmation arrives via
     * 'lockStateChanged'.
     */
    private const val ENGAGE_VERIFY_TIMEOUT_MS = 1200L
    private const val RELEASE_VERIFY_TIMEOUT_MS = 600L
  }
}

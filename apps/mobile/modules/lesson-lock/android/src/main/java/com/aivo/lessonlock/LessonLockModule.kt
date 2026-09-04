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
   */
  private fun configureLockTaskPolicy() {
    dpm().setLockTaskPackages(adminComponent(), arrayOf(context.packageName))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      dpm().setLockTaskFeatures(
        adminComponent(),
        DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS or
          DevicePolicyManager.LOCK_TASK_FEATURE_KEYGUARD,
      )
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
    )
  }

  override fun definition() = ModuleDefinition {
    Name("LessonLock")

    Events("lockStateChanged")

    OnCreate {
      lastKnownState = try {
        lockTaskModeState()
      } catch (t: Throwable) {
        null
      }
      LockStateBridge.listener = { notifyLockStateMaybeChanged() }
    }

    OnDestroy {
      LockStateBridge.listener = null
    }

    // Poll-on-resume: the unpin gesture and system-initiated exits have no
    // public broadcast, so re-query whenever the activity returns to the
    // foreground (device-owner transitions additionally arrive immediately
    // through LockStateBridge).
    OnActivityEntersForeground {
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
     */
    AsyncFunction("engageFocus") { requestedMode: String, promise: Promise ->
      val activity: Activity? = appContext.currentActivity
      if (activity == null) {
        promise.reject(NoActivityException())
        return@AsyncFunction
      }
      activity.runOnUiThread {
        val deviceOwner = isDeviceOwner()
        var engagementError: Throwable? = null
        try {
          if (deviceOwner) configureLockTaskPolicy()
          if (!lockTaskActive()) activity.startLockTask()
          activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } catch (t: Throwable) {
          engagementError = t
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

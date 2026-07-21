package com.aivo.lessonlock

import android.app.Activity
import android.app.ActivityManager
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.provider.Settings
import android.view.WindowManager
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private class NoActivityException :
  CodedException("E_NO_ACTIVITY", "Lesson Lock needs a foreground activity", null)

/**
 * Lesson Lock — native enforcement for the AIVO Pad (AivoOS is Android-based).
 *
 * Built on Android Lock Task Mode (DevicePolicyManager):
 *  - Device owner / dedicated device (AivoOS factory provisioning or MDM):
 *    setLockTaskPackages + startLockTask → FULL lock-task mode. Home, recents,
 *    status bar and other apps are blocked. Emergency calls stay available by
 *    platform design (lock-task default) — never disabled here.
 *  - Otherwise: startLockTask falls back to SCREEN PINNING — Android asks the
 *    user to confirm and an intentional unpin gesture exists. Weaker, honest
 *    fallback for BYO devices; the UI copy must not promise more.
 *
 * The screen is kept awake while a lesson lock is active (a Pad that sleeps
 * mid-lesson invites fiddling with the power button).
 */
class LessonLockModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  private fun dpm(): DevicePolicyManager =
    context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager

  private fun adminComponent(): ComponentName =
    ComponentName(context, LessonLockAdminReceiver::class.java)

  private fun isDeviceOwner(): Boolean = dpm().isDeviceOwnerApp(context.packageName)

  private fun lockTaskActive(): Boolean {
    val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    return am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
  }

  override fun definition() = ModuleDefinition {
    Name("LessonLock")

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
    Function("getDeviceIdentity") {
      val serial = try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && isDeviceOwner()) Build.getSerial() else null
      } catch (t: Throwable) {
        null
      } ?: Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID)
        ?: "unknown"
      mapOf("serial" to serial, "model" to (Build.MODEL ?: ""))
    }

    /** Engage the lock; resolves the engaged mode: "lock_task" | "screen_pinning". */
    AsyncFunction("startLessonLock") { promise: Promise ->
      val activity: Activity? = appContext.currentActivity
      if (activity == null) {
        promise.reject(NoActivityException())
        return@AsyncFunction
      }
      activity.runOnUiThread {
        try {
          val mode = if (isDeviceOwner()) {
            dpm().setLockTaskPackages(adminComponent(), arrayOf(context.packageName))
            if (!lockTaskActive()) activity.startLockTask()
            "lock_task"
          } else {
            if (!lockTaskActive()) activity.startLockTask()
            "screen_pinning"
          }
          activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
          promise.resolve(mode)
        } catch (t: Throwable) {
          promise.reject(CodedException("E_LESSON_LOCK_START", t.message, t))
        }
      }
    }

    /** Release the lock and let the screen sleep again. Safe when not locked. */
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
        } catch (t: Throwable) {
          promise.reject(CodedException("E_LESSON_LOCK_STOP", t.message, t))
        }
      }
    }
  }
}

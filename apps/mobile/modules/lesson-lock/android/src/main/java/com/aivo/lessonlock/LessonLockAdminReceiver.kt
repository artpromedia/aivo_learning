package com.aivo.lessonlock

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PersistableBundle

/**
 * Device-owner admin component for Lesson Lock. AivoOS (factory image), an
 * MDM dedicated-device enrollment, the provisioning QR, or the lab's
 * `adb shell dpm set-device-owner` all provision the AIVO app as device owner
 * with THIS receiver as the admin; setLockTaskPackages is issued against it
 * so startLockTask() enters full Lock Task Mode without the pinning prompt.
 *
 * During QR provisioning it also captures the admin-extras bundle (one-time
 * enrollment code + API base) so the app can auto-enroll on first launch.
 */
class LessonLockAdminReceiver : DeviceAdminReceiver() {
  /**
   * Lock-task transition callbacks — delivered by the system to the device
   * owner's admin receiver only. Forwarded to the live module (if any) so the
   * JS 'lockStateChanged' event fires immediately on managed devices; on
   * unmanaged installs these never run and the module's on-resume poll is the
   * detection path instead.
   */
  override fun onLockTaskModeEntering(context: Context, intent: Intent, pkg: String) {
    super.onLockTaskModeEntering(context, intent, pkg)
    LockStateBridge.notifyChanged()
  }

  override fun onLockTaskModeExiting(context: Context, intent: Intent) {
    super.onLockTaskModeExiting(context, intent)
    LockStateBridge.notifyChanged()
  }

  /**
   * Device-owner/admin REVOCATION. Without this, admin drift while no lesson
   * is running was never observed: the next capability report kept claiming
   * the managed tier until something else happened to poll. The bridge event
   * makes the running module re-read the honest OS state immediately.
   */
  override fun onDisabled(context: Context, intent: Intent) {
    super.onDisabled(context, intent)
    LockStateBridge.notifyChanged()
  }

  override fun onProfileProvisioningComplete(context: Context, intent: Intent) {
    super.onProfileProvisioningComplete(context, intent)
    val extras: PersistableBundle? = if (Build.VERSION.SDK_INT >= 33) {
      intent.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE, PersistableBundle::class.java)
    } else {
      @Suppress("DEPRECATION")
      intent.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE)
    }
    ProvisioningStore.save(context, extras)
  }
}

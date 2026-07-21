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

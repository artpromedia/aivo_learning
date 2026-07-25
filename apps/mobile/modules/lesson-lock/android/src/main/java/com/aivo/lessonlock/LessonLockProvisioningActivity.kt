package com.aivo.lessonlock

import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.PersistableBundle

/**
 * Minimal DPC provisioning surface for modern Android (12+) fully-managed
 * provisioning:
 *  - ACTION_GET_PROVISIONING_MODE: declare PROVISIONING_MODE_FULLY_MANAGED_
 *    DEVICE and pass the admin-extras bundle through so it survives to the
 *    compliance step.
 *  - ACTION_ADMIN_POLICY_COMPLIANCE: persist the extras (enrollment code +
 *    API base) and report compliant. No UI — the AIVO app itself handles
 *    enrollment on first launch.
 */
class LessonLockProvisioningActivity : Activity() {
  private fun adminExtras(): PersistableBundle? = if (Build.VERSION.SDK_INT >= 33) {
    intent.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE, PersistableBundle::class.java)
  } else {
    @Suppress("DEPRECATION")
    intent.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    when (intent?.action) {
      "android.app.action.GET_PROVISIONING_MODE" -> {
        val extras = adminExtras()
        ProvisioningStore.save(this, extras)
        val result = Intent().putExtra(
          "android.app.extra.PROVISIONING_MODE",
          1, // PROVISIONING_MODE_FULLY_MANAGED_DEVICE
        )
        if (extras != null) {
          result.putExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE, extras)
        }
        setResult(RESULT_OK, result)
      }
      "android.app.action.ADMIN_POLICY_COMPLIANCE" -> {
        ProvisioningStore.save(this, adminExtras())
        setResult(RESULT_OK)
      }
      else -> setResult(RESULT_OK)
    }
    finish()
  }
}

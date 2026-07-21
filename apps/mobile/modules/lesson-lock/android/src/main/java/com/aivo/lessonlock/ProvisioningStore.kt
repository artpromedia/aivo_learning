package com.aivo.lessonlock

import android.content.Context
import android.os.PersistableBundle

/**
 * Persists the admin-extras bundle delivered during Android Enterprise
 * device-owner provisioning (the QR the admin console mints) until the JS
 * side has redeemed the enrollment code. Keys match the provisioning
 * contract in docs/devices/aivo-pad-provisioning.md — change them there
 * first.
 *
 * The one-time code is short-TTL and single-use, so plain SharedPreferences
 * (private to the device-owner app on a freshly-provisioned device) is an
 * acceptable holding pen; JS clears it the moment redemption settles.
 */
object ProvisioningStore {
  private const val PREFS = "aivo.lessonlock.provisioning"
  const val KEY_CODE = "aivoEnrollmentCode"
  const val KEY_API_BASE = "aivoApiBase"

  fun save(context: Context, extras: PersistableBundle?) {
    val code = extras?.getString(KEY_CODE) ?: return
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_CODE, code)
      .putString(KEY_API_BASE, extras.getString(KEY_API_BASE) ?: "")
      .apply()
  }

  fun read(context: Context): Map<String, String>? {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val code = prefs.getString(KEY_CODE, null) ?: return null
    return mapOf(
      "enrollmentCode" to code,
      "apiBase" to (prefs.getString(KEY_API_BASE, "") ?: ""),
    )
  }

  fun clear(context: Context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
  }
}

package com.aivo.lessonlock

import android.content.Context
import android.os.PersistableBundle
import org.json.JSONObject
import java.io.File

/**
 * Enrollment hand-off storage, in priority order:
 *  1. Admin-extras bundle captured during Android Enterprise device-owner
 *     provisioning (the QR the admin console mints), persisted to private
 *     SharedPreferences by the receiver/provisioning activity.
 *  2. Factory-staged file at /oem/aivoos/enrollment.json — the AivoOS image
 *     path (os/aivoos): the factory line personalizes the read-only oem
 *     partition per device with { "enrollmentCode", "apiBase" }.
 *
 * Keys match the provisioning contract in docs/devices/aivo-pad-provisioning
 * .md — change them there first.
 *
 * Single-use semantics: clear() marks the hand-off CONSUMED (it cannot delete
 * the read-only oem file), so once a code is redeemed or refused the app
 * never re-reads either source. The one-time code is short-TTL and single-use
 * server-side, so SharedPreferences on a freshly-provisioned device-owner
 * build is an acceptable holding pen.
 */
object ProvisioningStore {
  private const val PREFS = "aivo.lessonlock.provisioning"
  const val KEY_CODE = "aivoEnrollmentCode"
  const val KEY_API_BASE = "aivoApiBase"
  /** Which redemption door the code is for; absent means the AIVO Pad enrollment. */
  const val KEY_KIND = "aivoEnrollmentKind"
  private const val KEY_CONSUMED = "aivoConsumed"
  private const val OEM_STAGED_PATH = "/oem/aivoos/enrollment.json"

  fun save(context: Context, extras: PersistableBundle?) {
    val code = extras?.getString(KEY_CODE) ?: return
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_CODE, code)
      .putString(KEY_API_BASE, extras.getString(KEY_API_BASE) ?: "")
      .putString(KEY_KIND, extras.getString(KEY_KIND) ?: "")
      .apply()
  }

  fun read(context: Context): Map<String, String>? {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (prefs.getBoolean(KEY_CONSUMED, false)) return null
    val code = prefs.getString(KEY_CODE, null)
    if (code != null) {
      return mapOf(
        "enrollmentCode" to code,
        "apiBase" to (prefs.getString(KEY_API_BASE, "") ?: ""),
        "enrollmentKind" to (prefs.getString(KEY_KIND, "") ?: ""),
      )
    }
    return readOemStaged()
  }

  fun clear(context: Context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .clear()
      .putBoolean(KEY_CONSUMED, true)
      .apply()
  }

  /** Factory-staged enrollment (AivoOS image path); null when absent/unreadable. */
  private fun readOemStaged(): Map<String, String>? = try {
    val file = File(OEM_STAGED_PATH)
    if (!file.canRead()) null
    else {
      val json = JSONObject(file.readText())
      val code = json.optString("enrollmentCode")
      if (code.isEmpty()) null
      else mapOf(
        "enrollmentCode" to code,
        "apiBase" to json.optString("apiBase"),
        "enrollmentKind" to json.optString("enrollmentKind"),
      )
    }
  } catch (t: Throwable) {
    null
  }
}

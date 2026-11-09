package com.aivo.lessonlock

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Deadline-expiry backstop (audit F09). Fired by the inexact while-idle
 * alarm FocusSessionStore arms at engage. Two situations reach here:
 *
 *  - The module is alive (its expiry hook is registered): hand the event to
 *    it — the module owns the Activity and can stopLockTask, emit the JS
 *    event, and run the full reconcile.
 *  - The process was restarted for this broadcast (app died mid-session):
 *    no lock task can be alive (a locked task dies with its process), but
 *    the persisted allowlist entry would re-lock the next launch via
 *    if_whitelisted. Reconcile standalone: restore the policy and clear the
 *    expired record so the orphan lock never re-forms.
 *
 * Not exported; only our own alarm PendingIntent targets it.
 */
class FocusExpiryReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != FocusSessionStore.EXPIRY_ACTION) return
    val liveModuleHook = LockStateBridge.expiryListener
    if (liveModuleHook != null) {
      liveModuleHook.invoke()
      return
    }
    FocusSessionStore.reconcile(context.applicationContext)
  }
}

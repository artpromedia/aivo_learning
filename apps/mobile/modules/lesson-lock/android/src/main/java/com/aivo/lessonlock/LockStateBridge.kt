package com.aivo.lessonlock

/**
 * Tiny in-process hand-off from LessonLockAdminReceiver's lock-task callbacks
 * (onLockTaskModeEntering / onLockTaskModeExiting — invoked by the system only
 * while this app is device owner) to the live LessonLockModule instance, so
 * the JS 'lockStateChanged' event fires promptly on managed devices instead of
 * waiting for the next foreground poll.
 *
 * Holds no data beyond a listener reference: no app identities, no usage
 * history, nothing that could leave the device. On unmanaged installs the
 * receiver callbacks never fire and this object stays inert (the module's
 * on-resume re-query covers screen pinning there).
 */
object LockStateBridge {
  @Volatile
  var listener: (() -> Unit)? = null

  /**
   * Deadline-expiry hand-off from FocusExpiryReceiver to the live module
   * (which owns the Activity needed to stopLockTask and the JS event
   * channel). Null while no module instance is alive — the receiver then
   * reconciles the persisted state standalone instead.
   */
  @Volatile
  var expiryListener: (() -> Unit)? = null

  fun notifyChanged() {
    listener?.invoke()
  }
}

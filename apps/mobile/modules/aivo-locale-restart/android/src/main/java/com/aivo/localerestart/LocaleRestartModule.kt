package com.aivo.localerestart

import com.facebook.react.modules.i18nmanager.I18nUtil
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LocaleRestartModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AivoLocaleRestart")

    AsyncFunction("restartAsync") { wantRTL: Boolean ->
      val activity = appContext.currentActivity
        ?: throw IllegalStateException("Locale restart needs a foreground activity")
      check(!activity.isFinishing && !activity.isDestroyed) {
        "Locale restart needs an active activity"
      }
      val i18n = I18nUtil.instance
      i18n.allowRTL(activity, wantRTL)
      i18n.forceRTL(activity, wantRTL)
      // A JS reload can retain the legacy renderer's old root direction.
      activity.recreate()
    }.runOnQueue(Queues.MAIN)
  }
}

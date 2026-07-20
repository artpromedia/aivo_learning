package com.aivo.lessonlock

import android.app.admin.DeviceAdminReceiver

/**
 * Device-owner admin component for Lesson Lock. AivoOS (or an MDM
 * dedicated-device enrollment) provisions the AIVO app as device owner with
 * this receiver as the admin; setLockTaskPackages is issued against it so
 * startLockTask() enters full Lock Task Mode without the pinning prompt.
 */
class LessonLockAdminReceiver : DeviceAdminReceiver()

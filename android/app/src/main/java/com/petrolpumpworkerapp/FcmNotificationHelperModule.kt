package com.petrolpumpworkerapp

import android.app.NotificationManager
import android.content.Context
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Cancels default Firebase SDK system-tray notifications (tagged "FCM-Notification:*")
 * when replacing a background push with an actionable Notifee notification.
 */
class FcmNotificationHelperModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "FcmNotificationHelper"

  @ReactMethod
  fun clearSystemFcmNotifications(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        val nm =
          reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        for (sbn in nm.activeNotifications) {
          val tag = sbn.tag
          if (tag != null && tag.startsWith("FCM-Notification:")) {
            nm.cancel(tag, sbn.id)
          }
        }
      }
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }
}

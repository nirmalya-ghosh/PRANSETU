package com.pransetu.app.feature.alert

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.pransetu.app.MainActivity
import com.pransetu.app.R
import com.pransetu.app.core.network.SystemAlert

object EmergencyAlertNotificationHelper {

    const val CHANNEL_ID = "pransetu_silent_broadcast_v2"
    const val NOTIFICATION_ID = 911911
    const val ACTION_DISMISS_EMERGENCY = "com.pransetu.app.ACTION_DISMISS_EMERGENCY"

    fun createNotificationChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val name = "Emergency Disaster Broadcasts"
            val descriptionText = "Critical public safety disaster warnings and high-frequency emergency alerts"
            val importance = NotificationManager.IMPORTANCE_HIGH
            val channel = NotificationChannel(CHANNEL_ID, name, importance).apply {
                description = descriptionText
                enableVibration(false)
                setSound(null, null)
                setBypassDnd(false)
                lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
            }
            val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            notificationManager.createNotificationChannel(channel)
        }
    }

    fun showEmergencyNotification(context: Context, alert: SystemAlert) {
        createNotificationChannel(context)

        // Intent to open app directly to the alert
        val fullScreenIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val fullScreenPendingIntent = PendingIntent.getActivity(
            context,
            0,
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // Intent to dismiss & silence directly from notification bar
        val dismissIntent = Intent(context, EmergencyAlertDismissReceiver::class.java).apply {
            action = ACTION_DISMISS_EMERGENCY
            data = android.net.Uri.Builder().scheme("pransetu").authority("ack").appendPath(alert.sosId).build()
        }
        val dismissPendingIntent = PendingIntent.getBroadcast(
            context,
            1,
            dismissIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val severityLabel = if (alert.weatherWarning) "PRANSETU · Weather warning" else "PRANSETU"

        val weatherChannel = "pransetu_weather_v1"
        val tone = android.net.Uri.parse("android.resource://" + context.packageName + "/raw/weather_warning")
        if (alert.weatherWarning && Build.VERSION.SDK_INT >= 26) {
            val channel = NotificationChannel(weatherChannel, "Weather warnings", NotificationManager.IMPORTANCE_HIGH).apply {
                setSound(tone, android.media.AudioAttributes.Builder()
                    .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION).build())
                enableVibration(false)
                setBypassDnd(false)
            }
            context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
        val builder = NotificationCompat.Builder(context, if (alert.weatherWarning) weatherChannel else CHANNEL_ID)
            .apply {
                if (!alert.weatherWarning) setSilent(true)
                else if (Build.VERSION.SDK_INT < 26) setSound(tone)
            }
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(severityLabel)
            .setContentText(alert.message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(alert.message))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_EVENT)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setContentIntent(fullScreenPendingIntent)
            .setOnlyAlertOnce(true)
            .setTimeoutAfter((alert.expires-System.currentTimeMillis()).coerceIn(1L,120000L))
            .setOngoing(false)
            .setAutoCancel(false)
            .addAction(
                android.R.drawable.ic_lock_idle_alarm,
                context.getString(com.pransetu.app.R.string.btn_ok),
                dismissPendingIntent
            )

        val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        notificationManager.notify(NOTIFICATION_ID, builder.build())
    }

    fun cancelNotification(context: Context) {
        val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        notificationManager.cancel(NOTIFICATION_ID)
    }
}

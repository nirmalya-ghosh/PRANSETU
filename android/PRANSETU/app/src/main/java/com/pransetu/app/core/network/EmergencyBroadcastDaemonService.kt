package com.pransetu.app.core.network

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import com.pransetu.app.MainActivity
import com.pransetu.app.R

// Started from the visible app after opt-in and precise location permission.
class EmergencyBroadcastDaemonService : Service() {

    companion object {
        private const val TAG = "BroadcastDaemonService"
        private const val DAEMON_CHANNEL_ID = "pransetu_daemon_service_channel"
        private const val DAEMON_NOTIFICATION_ID = 1001

        fun startDaemon(context: Context) {
            val intent = Intent(context, EmergencyBroadcastDaemonService::class.java)
            if(!com.pransetu.app.India.background(context)) {
                context.stopService(intent)
                return
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Could not start foreground daemon directly, starting standard service", e)
                try { context.startService(intent) } catch (_: Exception) {}
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        Log.d(TAG, "EmergencyBroadcastDaemonService created.")
        createDaemonChannel()
        try {
            if (!com.pransetu.app.India.background(this)) { stopSelf(); return }
            startForeground(DAEMON_NOTIFICATION_ID, buildDaemonNotification())
        } catch (e:SecurityException) {
            stopSelf()
            return
        }
        // Start singleton emergency alert engine
        EmergencyAlertEngine.getInstance(this).startContinuousMonitoring()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        Log.d(TAG, "EmergencyBroadcastDaemonService running in background.")
        EmergencyAlertEngine.getInstance(this).startContinuousMonitoring()
        return START_NOT_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createDaemonChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                DAEMON_CHANNEL_ID,
                "PRANSETU Disaster Lifeline Daemon",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Monitors live emergency broadcasts in the background"
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_SECRET
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildDaemonNotification(): Notification {
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, DAEMON_CHANNEL_ID).setSilent(true)
            .setContentTitle("PRANSETU Emergency Lifeline Active")
            .setContentText(applicationContext.getString(com.pransetu.app.R.string.region_notice))
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setOngoing(true)
            .build()
    }
}

package com.pransetu.app.feature.alert

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

class EmergencyAlertDismissReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == EmergencyAlertNotificationHelper.ACTION_DISMISS_EMERGENCY) {
            val id = intent.data?.lastPathSegment ?: return
            val engine = com.pransetu.app.core.network.EmergencyAlertEngine.getInstance(context.applicationContext)
            if (engine.activeAlert.value?.sosId == id) engine.dismissActiveAlert()
        }
    }
}

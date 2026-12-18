package com.pransetu.app.core.network

import android.content.Context
import android.util.Log
import com.pransetu.app.core.network.supabase.SupabaseClient
import com.pransetu.app.feature.alert.EmergencyAlertNotificationHelper
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/**
 * Singleton EmergencyAlertEngine responsible for background and foreground
 * emergency alert monitoring, user-controlled notifications,
 * and real-time acknowledgment dispatch.
 */
class EmergencyAlertEngine private constructor(private val context: Context) {

    private val TAG = "EmergencyAlertEngine"
    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())
    private val alertService = SystemAlertService(context)
    private val alertStore = EmergencyAlertStore(context)

    private val _activeAlert = MutableStateFlow<SystemAlert?>(null)
    val activeAlert: StateFlow<SystemAlert?> = _activeAlert.asStateFlow()

    companion object {
        @Volatile
        private var INSTANCE: EmergencyAlertEngine? = null

        fun getInstance(context: Context): EmergencyAlertEngine {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: EmergencyAlertEngine(context.applicationContext).also { INSTANCE = it }
            }
        }

        fun globalDismiss(id: String? = null) {
            val engine = INSTANCE ?: return
            if (id == null || id == engine._activeAlert.value?.sosId) engine.dismissActiveAlert(false)
        }
    }

    private var monitor: kotlinx.coroutines.Job? = null

    init {
        startContinuousMonitoring()
    }

    @Synchronized
    fun startContinuousMonitoring() {
        if (monitor?.isActive == true) return
        monitor = scope.launch {
            Log.d(TAG, "Emergency Broadcast Daemon: Regional warning monitor Started.")
            alertService.pollForAlerts().collect { alert ->
                if (alertStore.isAlertAcknowledged(alert.sosId)) {
                    Log.d(TAG, "Skipping alert ${alert.sosId} (already acknowledged on disk).")
                    return@collect
                }

                // Remote messages are never local distress activations.
                if (_activeAlert.value?.sosId == alert.sosId) return@collect
                _activeAlert.value = alert
                try {
                    EmergencyAlertNotificationHelper.showEmergencyNotification(context, alert)
                } catch (_: SecurityException) {
                    Log.w(TAG, "Notifications unavailable. Alert retained in app.")
                }
            }
        }
    }

    fun dismissActiveAlert(acknowledge: Boolean = true) {
        EmergencyAlertNotificationHelper.cancelNotification(context)
        val alert = _activeAlert.value ?: return
        if (!_activeAlert.compareAndSet(alert, null)) return
        alertStore.markAlertAcknowledged(alert.sosId)
        if (!acknowledge) return

        // Keep acknowledgements private until a scoped, authenticated receipt API is available.
    }
}

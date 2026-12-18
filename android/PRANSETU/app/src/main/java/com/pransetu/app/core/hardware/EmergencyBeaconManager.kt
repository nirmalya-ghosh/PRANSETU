package com.pransetu.app.core.hardware

import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.os.Build
import android.os.CombinedVibration
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.sin

/**
 * Manages high-intensity multi-modal Emergency Rescue Beacons:
 * 1. Optical SOS: Strobes Camera LED in International Morse Code (••• — — — •••).
 * 3. Tactile SOS: Vibrates device in Morse SOS rhythm.
 */
class EmergencyBeaconManager(private val context: Context) {

    private val coroutineScope = CoroutineScope(Dispatchers.Default + Job())
    private var beaconJob: Job? = null

    private val _isBeaconActive = MutableStateFlow(false)
    val isBeaconActive: StateFlow<Boolean> = _isBeaconActive.asStateFlow()

    private val cameraManager: CameraManager? = try {
        context.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
    } catch (_: Exception) { null }

    private val torchCameraId: String? by lazy {
        try {
            cameraManager?.cameraIdList?.firstOrNull { id ->
                val characteristics = cameraManager.getCameraCharacteristics(id)
                val hasFlash = characteristics.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) ?: false
                val facing = characteristics.get(CameraCharacteristics.LENS_FACING)
                hasFlash && facing == CameraCharacteristics.LENS_FACING_BACK
            }
        } catch (_: Exception) { null }
    }


    fun toggleBeacon() {
        if (_isBeaconActive.value) {
            stopBeacon()
        } else {
            startBeacon()
        }
    }

    fun startBeacon() {
        if (_isBeaconActive.value) return
        _isBeaconActive.value = true


        beaconJob = coroutineScope.launch {
            try {
                // Morse Code Timings (ms):
                // Dot: 150ms ON, 150ms OFF
                // Dash: 450ms ON, 150ms OFF
                // Letter gap: 300ms
                // Word gap: 1000ms
                while (isActive) {
                    // S: • • •
                    repeat(3) {
                        setFlashAndHaptic(true, 150)
                        delay(150)
                        setFlashAndHaptic(false, 0)
                        delay(150)
                    }
                    delay(300)

                    // O: — — —
                    repeat(3) {
                        setFlashAndHaptic(true, 450)
                        delay(450)
                        setFlashAndHaptic(false, 0)
                        delay(150)
                    }
                    delay(300)

                    // S: • • •
                    repeat(3) {
                        setFlashAndHaptic(true, 150)
                        delay(150)
                        setFlashAndHaptic(false, 0)
                        delay(150)
                    }
                    delay(1200) // Word pause before repeating SOS
                }
            } finally {
                setTorch(false)
            }
        }
    }

    fun stopBeacon() {
        _isBeaconActive.value = false
        beaconJob?.cancel()
        beaconJob = null
        setTorch(false)
    }

    private fun setFlashAndHaptic(on: Boolean, durationMs: Long) {
        setTorch(on)
        if (on && durationMs > 0) {
            vibrate(durationMs)
        }
    }

    private fun setTorch(enabled: Boolean) {
        try {
            torchCameraId?.let { id ->
                cameraManager?.setTorchMode(id, enabled)
            }
        } catch (e: Exception) {
            Log.e("EmergencyBeacon", "Failed to set torch mode: $enabled", e)
        }
    }

    private fun vibrate(durationMs: Long) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vibratorManager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                val vibrator = vibratorManager?.defaultVibrator
                vibrator?.vibrate(VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator?.vibrate(VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE))
                } else {
                    @Suppress("DEPRECATION")
                    vibrator?.vibrate(durationMs)
                }
            }
        } catch (_: Exception) {}
    }
}

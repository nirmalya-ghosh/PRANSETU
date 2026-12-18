package com.pransetu.app.feature.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.pransetu.app.core.battery.BatteryMonitor
import com.pransetu.app.core.data.local.UserProfileStore
import com.pransetu.app.core.data.repository.SosCanonicalModel
import com.pransetu.app.core.data.repository.SosRepository
import com.pransetu.app.core.location.LocationAvailabilityObserver
import com.pransetu.app.core.location.LocationProvider
import com.pransetu.app.core.localization.LanguagePreferencesRepository
import com.pransetu.app.core.network.NetworkConnectivityObserver
import com.pransetu.app.core.network.nearby.NearbyConnectionsManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

class HomeViewModel(
    private val networkConnectivityObserver: NetworkConnectivityObserver,
    locationAvailabilityObserver: LocationAvailabilityObserver,
    private val locationProvider: LocationProvider,
    private val languagePreferencesRepository: LanguagePreferencesRepository,
    private val userProfileStore: UserProfileStore,
    private val sosRepository: SosRepository,
    private val nearbyConnectionsManager: NearbyConnectionsManager,
    private val batteryMonitor: BatteryMonitor,
    private val authRepository: com.pransetu.app.core.auth.AuthRepository? = null
) : ViewModel() {

    private val _uiState = MutableStateFlow(HomeUiState())

    val uiState: StateFlow<HomeUiState> = combine(
        _uiState,
        networkConnectivityObserver.networkStatus,
        locationAvailabilityObserver.locationStatus,
        languagePreferencesRepository.selectedLanguageFlow,
        combine(
            nearbyConnectionsManager.peerCount,
            batteryMonitor.batteryStatus,
            userProfileStore.userName,
            nearbyConnectionsManager.meshLogs,
            nearbyConnectionsManager.isMeshActive
        ) { peers, battery, name, logs, meshActive ->
            Tuple5(peers, battery, name, logs, meshActive)
        }
    ) { state, network, location, language, (peerCount, battery, profileName, logs, meshActive) ->
        // Automatically adapt mesh duty cycle when in power save mode (<15% battery)
        nearbyConnectionsManager.setPowerSaveMode(battery.isPowerSaveMode)

        val authUser = authRepository?.currentUser?.value
        val effectiveName = when {
            profileName.isNotBlank() -> profileName
            !authUser?.displayName.isNullOrBlank() -> authUser!!.displayName!!
            !authUser?.email.isNullOrBlank() -> authUser!!.email!!.substringBefore("@")
            else -> ""
        }

        state.copy(
            networkStatus = network,
            locationStatus = location,
            selectedLanguage = language,
            peerCount = peerCount,
            batteryStatus = battery,
            userName = effectiveName,
            meshLogs = logs,
            isMeshActive = meshActive
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5000),
        initialValue = HomeUiState()
    )

    private val submitting = java.util.concurrent.atomic.AtomicBoolean(false)

    fun handleIntent(intent: HomeIntent) {
        when (intent) {
            is HomeIntent.OnSosClicked -> {
                if (!submitting.compareAndSet(false, true)) return
                viewModelScope.launch {
                    try {
                        val location = try { locationProvider.getBestLiveLocation() ?: kotlinx.coroutines.withTimeoutOrNull(2500) { locationProvider.getCurrentLocation() } } catch (e: Exception) { null }
                        // Retrieve citizen identity for the SOS record (Original user details)
                        val profileName = try { userProfileStore.userName.first() } catch (_: Exception) { "" }
                        val profilePhone = try { userProfileStore.userPhone.first() } catch (_: Exception) { "" }
                        val authUser = authRepository?.currentUser?.value
                        val effectiveEmail = authUser?.email

                        val sosModel = SosCanonicalModel(
                            latitude = location?.latitude,
                            longitude = location?.longitude,
                            locationAccuracy = location?.accuracy,
                            locationTimestamp = location?.time,
                            message = intent.message,
                            userLanguage = uiState.value.selectedLanguage,
                            peopleCount = intent.peopleCount,
                            medicalRequired = intent.medical,
                            rawText = intent.rawText,
                            audioLocalPath = intent.audioLocalPath,
                            userName = profileName.ifBlank { authUser?.displayName },
                            userPhone = profilePhone.ifBlank { null },
                            userEmail = effectiveEmail,
                            deviceIdentifier = nearbyConnectionsManager.myDeviceName
                        )

                        val context = nearbyConnectionsManager.context
                        val stored = { _uiState.update { it.copy(sosTransmitted = true) } }
                        if (sosRepository is com.pransetu.app.core.data.repository.RoomSosRepository) {
                            sosRepository.submitWithReceipt(sosModel, stored).getOrThrow()
                        } else {
                            sosRepository.submitSos(sosModel).getOrThrow()
                            stored()
                        }
                        val state = sosRepository.getSosStatus(sosModel.sosId).getOrNull()
                        if (state == "QUEUED" || state == "STORED") {
                            com.pransetu.app.core.network.sync.SyncManager.enqueueOneTimeSync(context)
                            if (nearbyConnectionsManager.isMeshActive.value) {
                                nearbyConnectionsManager.broadcastOriginSos(sosModel)
                            }
                        }
                    } catch (e: Exception) {
                        _uiState.update { it.copy(sosFeedbackMessage = e.message.orEmpty()) }
                    } finally {
                        submitting.set(false)
                    }
                }
            }
            is HomeIntent.DismissSosFeedback -> {
                _uiState.update { it.copy(sosFeedbackMessage = null, sosTransmitted = false) }
            }
            is HomeIntent.ToggleMesh -> {
                nearbyConnectionsManager.context.getSharedPreferences("relay", 0).edit()
                    .putBoolean("enabled", intent.enable).apply()
                try {
                    if (intent.enable) {
                        nearbyConnectionsManager.startMesh()
                    } else {
                        nearbyConnectionsManager.stopMesh()
                    }
                    _uiState.update { it.copy(isMeshEnabled = intent.enable) }
                } catch (e: Exception) {
                    _uiState.update { it.copy(sosFeedbackMessage = "Mesh Network Error: Unable to initialize relay engine (${e.message})", isMeshEnabled = false) }
                }
            }
            is HomeIntent.SetLanguage -> {
                viewModelScope.launch {
                    languagePreferencesRepository.saveLanguagePreference(intent.languageCode)
                }
            }
        }
    }
}

data class Tuple5<A, B, C, D, E>(
    val a: A,
    val b: B,
    val c: C,
    val d: D,
    val e: E
)

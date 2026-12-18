package com.pransetu.app.feature.family

import android.content.Context
import android.os.Build
import android.telephony.SmsManager
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.pransetu.app.core.auth.AuthRepository
import com.pransetu.app.core.battery.BatteryMonitor
import com.pransetu.app.core.battery.BatteryStatus
import com.pransetu.app.core.data.local.FamilyDao
import com.pransetu.app.core.data.local.FamilyMemberEntity
import com.pransetu.app.core.data.local.FamilySafetyStatus
import com.pransetu.app.core.data.local.UserProfileStore
import com.pransetu.app.core.data.repository.SosCanonicalModel
import com.pransetu.app.core.location.LocationProvider
import com.pransetu.app.core.location.PrecisionLocationData
import com.pransetu.app.core.network.nearby.NearbyConnectionsManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch

data class FamilyCircleUiState(
    val members: List<FamilyMemberEntity> = emptyList(),
    val selfBattery: BatteryStatus = BatteryStatus(),
    val liveLocation: PrecisionLocationData? = null,
    val isBroadcasting: Boolean = false,
    val feedbackMessage: String? = null
)

class FamilyCircleViewModel(
    private val context: Context,
    private val familyDao: FamilyDao,
    private val locationProvider: LocationProvider,
    private val userProfileStore: UserProfileStore,
    private val nearbyConnectionsManager: NearbyConnectionsManager,
    private val batteryMonitor: BatteryMonitor,
    private val authRepository: AuthRepository? = null
) : ViewModel() {

    private val _uiState = MutableStateFlow(FamilyCircleUiState())
    val uiState: StateFlow<FamilyCircleUiState> = _uiState.asStateFlow()

    val members: StateFlow<List<FamilyMemberEntity>> = familyDao.observeAllMembers()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    init {
        viewModelScope.launch(Dispatchers.IO) {
            userProfileStore.identity.collect { (name, phone) ->
                val old = familyDao.getSelfMember()
                if (old == null || old.lastLocationName == "Current Device Location" || old.phoneNumber != phone) {
                    familyDao.insertMember(FamilyMemberEntity(
                        id = old?.id ?: "self_user", name = name, relationship = "Self",
                        phoneNumber = phone, isSelf = true, lastCheckedInAt = 0,
                        status = FamilySafetyStatus.UNKNOWN.name,
                        batteryPercent = batteryMonitor.batteryStatus.value.percentage))
                } else familyDao.setIdentity(name, phone)
            }
        }

        // 3. Keep real physical battery state synchronized in real time
        viewModelScope.launch(Dispatchers.IO) {
            batteryMonitor.batteryStatus.collect { battery ->
                _uiState.update { it.copy(selfBattery = battery) }
                try {
                    familyDao.updateSelfBattery(battery.percentage)
                } catch (_: Exception) {}
            }
        }

        // 4. Stream 1-second continuous GPS updates to the UI
        viewModelScope.launch {
            locationProvider.liveLocationFlow.collect { loc ->
                _uiState.update { it.copy(liveLocation = loc) }
            }
        }
    }

    fun markSelfSafe() {
        viewModelScope.launch(Dispatchers.IO) {
            val loc = locationProvider.getBestLiveLocation()
            val recorded = familyDao.updateSelfStatus(
                status = FamilySafetyStatus.SAFE.name,
                locationName = loc?.let { "GPS: %.4f°, %.4f°".format(it.latitude, it.longitude) }.orEmpty(),
                lat = loc?.latitude, lon = loc?.longitude, timestamp = System.currentTimeMillis(),
                batteryPercent = batteryMonitor.batteryStatus.value.percentage
            )
            if (recorded > 0) {
                _uiState.update { it.copy(feedbackMessage = context.getString(com.pransetu.app.R.string.check_saved)) }
            }
        }
    }

    fun addFamilyMember(name: String, relationship: String, phone: String) {
        viewModelScope.launch(Dispatchers.IO) {
            val newMember = FamilyMemberEntity(
                name = name.trim(),
                relationship = relationship.trim().ifBlank { "Family" },
                phoneNumber = phone.trim(),
                status = FamilySafetyStatus.UNKNOWN.name,
                lastLocationName = "Awaiting Check-in",
                lastCheckedInAt = 0,
                batteryPercent = null,
                isSelf = false
            )
            familyDao.insertMember(newMember)
            _uiState.update {
                it.copy(feedbackMessage = "Contact Registered: Added ${newMember.name} to Family Safety Circle.")
            }
        }
    }

    fun updateStatus(memberId: String, status: FamilySafetyStatus) {
        viewModelScope.launch(Dispatchers.IO) {
            familyDao.updateMemberStatus(memberId, status.name, System.currentTimeMillis())
        }
    }

    fun deleteMember(memberId: String) {
        viewModelScope.launch(Dispatchers.IO) {
            familyDao.deleteMember(memberId)
            _uiState.update {
                it.copy(feedbackMessage = "Contact Removed: Family member deleted from Safety Circle.")
            }
        }
    }

    fun dismissFeedback() {
        _uiState.update { it.copy(feedbackMessage = null) }
    }

}

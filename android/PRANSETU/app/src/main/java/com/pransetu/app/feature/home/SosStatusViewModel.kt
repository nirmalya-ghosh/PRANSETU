package com.pransetu.app.feature.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import com.pransetu.app.core.data.local.SosEntity
import com.pransetu.app.core.data.repository.RoomSosRepository
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

data class SosStatusUiState(
    val activeSos: SosEntity? = null
)

class SosStatusViewModel(
    private val sosRepository: RoomSosRepository
) : ViewModel() {

    val records = sosRepository.observeAllSos().map { rows -> rows.filter { it.hopCount == 0 } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    fun refresh(id: String) {
        viewModelScope.launch { sosRepository.syncSosStatus(id) }
    }

    val uiState: StateFlow<SosStatusUiState> = records
        .map { sosList ->
            // Just get the most recent one for now
            SosStatusUiState(activeSos = sosList.firstOrNull { !it.deliveryState.terminal } ?: sosList.firstOrNull())
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = SosStatusUiState()
        )

    init {
        viewModelScope.launch {
            while (true) {
                val activeSosId = uiState.value.activeSos?.takeUnless { it.deliveryState.terminal }?.sosId
                if (activeSosId != null) {
                    sosRepository.syncSosStatus(activeSosId)
                }
                delay(3000) // Poll every 3 seconds for authoritative operator acknowledgment
            }
        }
    }
}

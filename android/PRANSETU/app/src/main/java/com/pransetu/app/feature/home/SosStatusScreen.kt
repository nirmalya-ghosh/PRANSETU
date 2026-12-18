package com.pransetu.app.feature.home

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.pransetu.app.R
import com.pransetu.app.core.ui.components.PransetuTopAppBar

import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.pransetu.app.core.sos.DeliveryState
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.launch
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.animation.Crossfade
import androidx.compose.animation.animateContentSize
import androidx.compose.ui.semantics.*

enum class SosTimelineState { COMPLETED, CURRENT, PENDING }

@Composable
fun SosStatusScreen(viewModel: SosStatusViewModel, incidentId: String? = null, onNavigateBack: () -> Unit) {
    val app = com.pransetu.app.platform()
    val records by viewModel.records.collectAsStateWithLifecycle()
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val retry = androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    val ui by viewModel.uiState.collectAsStateWithLifecycle()
    Scaffold(topBar = {
        PransetuTopAppBar(title = stringResource(R.string.sos_status_title),
            canNavigateBack = true, navigateUp = onNavigateBack)
    }) { padding ->
        Column(Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).padding(20.dp)) {
            val record = if (incidentId == null) ui.activeSos else records.find { it.sosId == incidentId }
            if (record == null) {
                Text(stringResource(R.string.status_empty))
                return@Column
            }
            val state = record.deliveryState
            val label = when (state) {
                DeliveryState.CLOSED -> R.string.status_closed
                DeliveryState.DISPATCHED -> R.string.status_dispatch
                DeliveryState.ACKNOWLEDGED -> R.string.delivery_operator_acknowledged
                DeliveryState.SERVER_RECEIVED -> R.string.delivery_backend_received
                DeliveryState.EXPIRED -> R.string.delivery_expired
                DeliveryState.FAILED_RETRYING -> if (record.retryCount >= 5) R.string.status_limit else R.string.delivery_failed_retrying
                DeliveryState.GATEWAY_RECEIVED -> R.string.delivery_gateway_reached
                DeliveryState.RELAYING -> R.string.delivery_relaying
                else -> R.string.status_wait
            }
            val colors = MaterialTheme.colorScheme
            Card(Modifier.fillMaxWidth().animateContentSize(), shape = androidx.compose.foundation.shape.RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = if (state.serverReceived) colors.primaryContainer else colors.errorContainer)) {
                Column(Modifier.padding(20.dp)) {
                    Text(java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.MEDIUM,
                        java.text.DateFormat.SHORT).format(Date(record.createdAt)), style = MaterialTheme.typography.labelLarge)
                    Spacer(Modifier.height(10.dp))
                    Crossfade(label, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, label = "status") {
                        Text(stringResource(it), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.height(16.dp))
                    Text(stringResource(R.string.group_count) + " · " + java.text.NumberFormat.getInstance().format(record.peopleCount))
                    Text(record.sosId, style = MaterialTheme.typography.bodySmall)
                }
            }
            Spacer(Modifier.height(12.dp))
            val recorded = if (record.locationTimestamp > 0L) {
                val accuracy = if (record.locationAccuracy > 0) " ±%.1f m".format(record.locationAccuracy) else ""
                "%.5f°, %.5f°%s · %s".format(record.latitude, record.longitude, accuracy,
                    java.text.DateFormat.getDateTimeInstance().format(Date(record.locationTimestamp)))
            } else stringResource(R.string.ps_missing)
            Text(stringResource(R.string.ps_recorded), fontWeight = FontWeight.Bold)
            Text(recorded)
            if (record.medicalRequired) Text(stringResource(R.string.ps_medical), color = colors.error)
            (record.rawText ?: record.userMessage).takeIf { it.isNotBlank() }?.let { Text(it) }
            if (!state.terminal) androidx.compose.material3.TextButton(onClick = { viewModel.refresh(record.sosId) }) {
                Text(stringResource(R.string.ps_check))
            }
            if (state == DeliveryState.FAILED_RETRYING && record.retryCount >= 5) {
                androidx.compose.material3.Button(onClick = { retry.value = true }) { Text(stringResource(R.string.btn_retry)) }
                if (retry.value) androidx.compose.material3.AlertDialog(
                    onDismissRequest = { retry.value = false },
                    title = { Text(stringResource(R.string.ps_retry)) },
                    text = { Text(stringResource(R.string.ps_retry_info)) },
                    confirmButton = { androidx.compose.material3.Button(onClick = {
                        retry.value = false
                        scope.launch(kotlinx.coroutines.Dispatchers.IO) {
                            if (app.database.sosDao().reopenFailed(record.sosId) == 1)
                                com.pransetu.app.core.network.sync.SyncManager.enqueueOneTimeSync(app)
                        }
                    }) { Text(stringResource(R.string.btn_retry)) } },
                    dismissButton = { androidx.compose.material3.TextButton(onClick = { retry.value = false }) {
                        Text(stringResource(R.string.btn_cancel))
                    } })
            }
            Spacer(Modifier.height(16.dp))
            Text(stringResource(R.string.sos_delivery_status), style = MaterialTheme.typography.titleLarge)
            Spacer(Modifier.height(16.dp))
            val done = SosTimelineState.COMPLETED
            val waiting = SosTimelineState.PENDING
            val current = SosTimelineState.CURRENT
            TimelineItem(stringResource(R.string.delivery_saved_locally), done, false)
            TimelineItem(stringResource(R.string.delivery_backend_received),
                if (state.serverReceived) done else if (state.terminal || record.retryCount >= 5) waiting else current, false)
            TimelineItem(stringResource(R.string.delivery_operator_acknowledged),
                if (state == DeliveryState.ACKNOWLEDGED || record.acknowledgedAt > 0L) done
                else if (state == DeliveryState.SERVER_RECEIVED) current else waiting, false)
            TimelineItem(stringResource(R.string.status_dispatch),
                if (state == DeliveryState.DISPATCHED) done else waiting, false)
            TimelineItem(stringResource(R.string.status_closed), if (state == DeliveryState.CLOSED) done else waiting, true)
        }
    }
}

@Composable
private fun TimelineItem(
    title: String,
    state: SosTimelineState,
    isLast: Boolean
) {
    val icon: ImageVector
    val iconTint: Color
    val textColor: Color
    val fontWeight: FontWeight

    when (state) {
        SosTimelineState.COMPLETED -> {
            icon = Icons.Default.Check
            iconTint = MaterialTheme.colorScheme.primary
            textColor = MaterialTheme.colorScheme.onBackground
            fontWeight = FontWeight.Normal
        }
        SosTimelineState.CURRENT -> {
            icon = Icons.Default.MoreHoriz
            iconTint = MaterialTheme.colorScheme.secondary
            textColor = MaterialTheme.colorScheme.onBackground
            fontWeight = FontWeight.Bold
        }
        SosTimelineState.PENDING -> {
            icon = Icons.Default.RadioButtonUnchecked
            iconTint = MaterialTheme.colorScheme.onSurfaceVariant
            textColor = MaterialTheme.colorScheme.onSurfaceVariant
            fontWeight = FontWeight.Normal
        }
    }

    Row(modifier = Modifier.fillMaxWidth()) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Box(
                modifier = Modifier
                    .size(24.dp)
                    .clip(CircleShape)
                    .background(
                        if (state == SosTimelineState.COMPLETED) MaterialTheme.colorScheme.primary.copy(alpha = 0.1f)
                        else Color.Transparent
                    ),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = iconTint,
                    modifier = Modifier.size(16.dp)
                )
            }
            if (!isLast) {
                Box(
                    modifier = Modifier
                        .width(2.dp)
                        .height(32.dp)
                        .background(
                            if (state == SosTimelineState.COMPLETED) MaterialTheme.colorScheme.primary
                            else MaterialTheme.colorScheme.surfaceVariant
                        )
                )
            }
        }
        
        Spacer(modifier = Modifier.width(16.dp))
        
        Text(
            text = title,
            style = MaterialTheme.typography.bodyLarge,
            fontWeight = fontWeight,
            color = textColor,
            modifier = Modifier.padding(top = 2.dp)
        )
    }
}

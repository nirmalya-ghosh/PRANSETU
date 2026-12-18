package com.pransetu.app

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource as label
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.pransetu.app.feature.home.*
import kotlinx.coroutines.*

import com.pransetu.app.core.sos.DeliveryState
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.*
import com.pransetu.app.core.network.NetworkStatus

@Composable internal fun platform() = LocalContext.current.applicationContext as PransetuApplication

@Composable
internal fun HoldControl(confirm: () -> Unit, send: () -> Unit) {
    val action by rememberUpdatedState(send)
    val review by rememberUpdatedState(confirm)
    var progress by remember { mutableFloatStateOf(0f) }
    val hint = label(R.string.ps_tap)
    val red = Color(0xFFC8283C)
    Box(Modifier.size(196.dp).background(red.copy(alpha = .06f), CircleShape),
        contentAlignment = Alignment.Center) {
        Box(Modifier.size(178.dp).background(red.copy(alpha = .12f), CircleShape))
        CircularProgressIndicator(progress = { progress }, modifier = Modifier.size(178.dp), color = red,
            strokeWidth = 5.dp, trackColor = red.copy(alpha = .08f))
        Box(Modifier.size(158.dp).clip(CircleShape).background(red)
            .semantics(mergeDescendants = true) { role = Role.Button; onClick(hint) { review(); true } }
            .pointerInput(Unit) {
                detectTapGestures(onPress = {
                    coroutineScope {
                        var fired = false
                        val start = android.os.SystemClock.elapsedRealtime()
                        val timer = launch {
                            while (progress < 1f) {
                                delay(16)
                                progress = ((android.os.SystemClock.elapsedRealtime() - start) / 3000f).coerceAtMost(1f)
                            }
                            fired = true
                            action()
                        }
                        try {
                            if (tryAwaitRelease() && !fired && progress < .14f) review()
                        } finally {
                            timer.cancel()
                            progress = 0f
                        }
                    }
                })
            }, contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(label(R.string.btn_sos), color = Color.White, fontSize = 40.sp, fontWeight = FontWeight.Black)
                Text(label(if (DisplayPreferences.confirmHold) R.string.ps_tap else R.string.ps_hold), color = Color.White, fontSize = 12.sp)
            }
        }
    }
}

@Composable
fun SafetyDashboard(state: HomeUiState, route: (String) -> Unit, languages: () -> Unit,
    confirm: () -> Unit, send: () -> Unit, text: () -> Unit, voice: () -> Unit, group: () -> Unit) {
    val app = platform()
    val alerts by remember { app.database.alertDao().observeAllAlerts() }.collectAsStateWithLifecycle(emptyList())
    val family by remember { app.database.familyDao().observeAllMembers() }.collectAsStateWithLifecycle(emptyList())
    val incidents by remember { app.sosRepository.observeAllSos() }.collectAsStateWithLifecycle(emptyList())
    val fix by app.locationProvider.liveLocationFlow.collectAsStateWithLifecycle()
    val online = state.networkStatus == NetworkStatus.Available
    val colors = MaterialTheme.colorScheme
    val accent = colors.primary
    val lang = state.selectedLanguage.uppercase(java.util.Locale.ROOT)
    val active = incidents.firstOrNull { it.hopCount == 0 && !it.deliveryState.terminal }
    Column(Modifier.fillMaxSize().background(colors.background).statusBarsPadding()
        .verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Image(androidx.compose.ui.res.painterResource(R.drawable.pransetu_logo), null, Modifier.size(32.dp))
            Spacer(Modifier.width(6.dp))
            Column(Modifier.weight(1f)) {
                Text("PRANSETU", color = accent, fontWeight = FontWeight.Black, fontSize = 17.sp)
                Text(label(if (online) R.string.status_online else R.string.status_offline) + " · " + state.batteryStatus.percentage + "%",
                    style = MaterialTheme.typography.labelSmall)
            }
            TextButton(onClick = languages) { Text(lang) }
            IconButton(onClick = { route("inbox") }) {
                BadgedBox(badge = { if (alerts.any { !it.isRead }) Badge() }) {
                    Icon(Icons.Default.Notifications, label(R.string.ps_inbox))
                }
            }
            FilledTonalIconButton(onClick = { route("profile") }) {
                if (state.userName.isBlank()) Icon(Icons.Default.Person, label(R.string.profile_title))
                else Text(state.userName.take(1).uppercase())
            }
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(label(R.string.ps_overview), Modifier.weight(1f), style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold)
            IconButton(onClick = { route("map") }) { Icon(Icons.Default.Map, label(R.string.ps_map), tint = accent) }
        }
        Card(onClick = { route(if (active != null) "sos_status" else "alerts") },
            colors = CardDefaults.cardColors(containerColor = if (active != null) colors.errorContainer else colors.surface),
            border = BorderStroke(1.dp, colors.outlineVariant), shape = RoundedCornerShape(19.dp)) {
            Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(if (active != null) Icons.Default.Sos else Icons.Default.Radar, null,
                    tint = if (active != null) colors.error else accent)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(if (active != null) label(R.string.sos_status_title) + " · " + active.sosId.take(8)
                        else alerts.firstOrNull()?.title ?: label(R.string.ps_empty), maxLines = 2,
                        overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Bold)
                    if (active != null) {
                        val status = when (active.deliveryState) {
                DeliveryState.CLOSED -> R.string.status_closed
                DeliveryState.DISPATCHED -> R.string.status_dispatch
                DeliveryState.ACKNOWLEDGED -> R.string.delivery_operator_acknowledged
                DeliveryState.SERVER_RECEIVED -> R.string.delivery_backend_received
                DeliveryState.EXPIRED -> R.string.delivery_expired
                DeliveryState.FAILED_RETRYING -> if (active.retryCount >= 5) R.string.status_limit else R.string.delivery_failed_retrying
                DeliveryState.GATEWAY_RECEIVED -> R.string.delivery_gateway_reached
                DeliveryState.RELAYING -> R.string.delivery_relaying
                else -> R.string.status_wait
            }
                        Text(label(status) + " · " + java.text.DateFormat.getDateTimeInstance(
                            java.text.DateFormat.SHORT, java.text.DateFormat.SHORT
                        ).format(java.util.Date(active.createdAt)), style = MaterialTheme.typography.bodySmall)
                    } else Text(fix?.let { "%.4f°, %.4f° · %s".format(it.latitude, it.longitude,
                        java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(java.util.Date(it.timestamp))) }
                        ?: label(R.string.ps_missing), style = MaterialTheme.typography.bodySmall)
                }
                Icon(Icons.Default.ChevronRight, null)
            }
        }
        HoldControl(confirm, if (DisplayPreferences.confirmHold) confirm else send)
        TextButton(onClick = confirm) {
            Icon(Icons.Default.AccessibilityNew, null, Modifier.size(18.dp))
            Spacer(Modifier.width(5.dp))
            Text(label(R.string.ps_tap))
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(Triple(R.string.text_sos, Icons.Default.Sms, text),
                Triple(R.string.home_voice_sos, Icons.Default.Mic, voice),
                Triple(R.string.group_sos, Icons.Default.Groups, group)).forEach { (title, image, click) ->
                Surface(onClick = click, modifier = Modifier.weight(1f), shape = RoundedCornerShape(16.dp),
                    color = colors.primaryContainer) {
                    Column(Modifier.padding(vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(image, null, tint = accent)
                        Text(label(title), style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
        }
        Text(label(R.string.ps_network), Modifier.fillMaxWidth().padding(top = 8.dp),
            style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        FilledTonalButton(onClick = { route("check_in") }, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Default.VerifiedUser, null)
            Spacer(Modifier.width(10.dp))
            Text(label(R.string.check_safe))
        }
        val contacts = family.filterNot { it.isSelf }
        listOf(
            Tile(R.string.nav_family, Icons.Default.FamilyRestroom, "family_circle",
                contacts.count { it.status == "SAFE" }.toString() + "/" + contacts.size + " " + label(R.string.family_ok)),
            Tile(R.string.settings_nearby_shelters, Icons.Default.House, "shelter_finder"),
            Tile(R.string.ps_mesh, Icons.Default.Hub, "mesh", label(R.string.ps_peers) + " · " + state.peerCount),
            Tile(R.string.nav_alerts, Icons.Default.Campaign, "alerts", label(R.string.ps_unread) + " · " + alerts.count { !it.isRead }),
            Tile(R.string.home_quick_action_contacts, Icons.Default.Call, "emergency_contacts"),
            Tile(R.string.ps_prep, Icons.Default.Checklist, "prep"),
            Tile(R.string.settings_sos_history, Icons.Default.History, "sos_history"),
            Tile(R.string.profile_title, Icons.Default.Badge, "profile", state.userName),
            Tile(R.string.sp_access, Icons.Default.Security, "permissions"),
            Tile(R.string.sp_intro, Icons.Default.Info, "welcome")
        ).chunked(2).forEach { pair ->
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                pair.forEach { tile ->
                    val presses = remember(tile.path) { androidx.compose.foundation.interaction.MutableInteractionSource() }
                    Surface(onClick = { route(tile.path) }, interactionSource = presses,
                        modifier = Modifier.weight(1f).fillMaxHeight().pressFeedback(presses),
                        shape = RoundedCornerShape(18.dp), border = BorderStroke(1.dp, colors.outlineVariant)) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Icon(tile.icon, null, tint = accent)
                            Text(label(tile.title), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            if (tile.detail.isNotBlank()) Text(tile.detail, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(10.dp))
    }
}

private data class Tile(val title: Int, val icon: ImageVector, val path: String, val detail: String = "")


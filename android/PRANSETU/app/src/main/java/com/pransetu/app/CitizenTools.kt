package com.pransetu.app

import androidx.compose.foundation.*
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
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

import com.pransetu.app.core.ui.components.PransetuTopAppBar
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import android.Manifest.permission.*
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import java.util.Date
import java.text.DateFormat

@Composable internal fun ToolsPage(title: Int, back: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Scaffold(topBar = { PransetuTopAppBar(title = label(title), canNavigateBack = true, navigateUp = back) }) { padding ->
        Column(Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp), content = content)
    }
}

@Composable fun Preparedness(guides: () -> Unit, back: () -> Unit) {
    val app = platform()
    val store = remember { app.getSharedPreferences("preparedness", 0) }
    val kit = listOf(R.string.ps_water, R.string.ps_food, R.string.ps_light, R.string.ps_docs, R.string.ps_power, R.string.ps_aid)
    var mask by remember { mutableIntStateOf(store.getInt("kit_v1", 0)) }
    var training by rememberSaveable { mutableStateOf(false) }
    var complete by rememberSaveable { mutableStateOf(false) }
    var review by remember { mutableStateOf(false) }
    ToolsPage(R.string.ps_prep, back) {
        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
            Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(label(R.string.ps_kit), style = MaterialTheme.typography.titleLarge)
                Text("${mask.countOneBits()} / ${kit.size}", style = MaterialTheme.typography.headlineMedium)
                val progress = animateFloatAsState(mask.countOneBits().toFloat() / kit.size,
                    tween(260), label = "Preparedness progress")
                LinearProgressIndicator(progress = { progress.value }, modifier = Modifier.fillMaxWidth())
            }
        }
        Surface(shape = RoundedCornerShape(18.dp)) {
            Column {
                kit.forEachIndexed { index, key ->
                    val bit = 1 shl index
                    val toggle = { mask = mask xor bit; store.edit().putInt("kit_v1",mask).apply() }
                    val tint by animateColorAsState(
                        if (mask and bit != 0) MaterialTheme.colorScheme.primary.copy(alpha = 0.09f)
                        else Color.Transparent, tween(160), label = "Packed item")
                    Row(Modifier.fillMaxWidth().background(tint).clickable { toggle() }.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(mask and bit != 0, null)
                        Spacer(Modifier.width(14.dp))
                        Text(label(key))
                    }
                }
            }
        }
        Button(onClick = guides, modifier = Modifier.fillMaxWidth()) { Text(label(R.string.home_quick_action_safety)) }
        OutlinedButton(onClick = { training = true; complete = false }, modifier = Modifier.fillMaxWidth()) { Text(label(R.string.ps_drill)) }
    }
    // This practice session owns only presentation state. It cannot dispatch an incident.
    if (training) AlertDialog(onDismissRequest = { training = false; review = false },
        title = { Text(label(if (complete) R.string.ps_done else R.string.ps_drill)) },
        text = { Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text(label(R.string.ps_sim))
            if (!complete && !review) HoldControl({ review = true }, { complete = true })
        } },
        confirmButton = { TextButton(onClick = {
            if (review) { complete = true; review = false } else training = false
        }) { Text(label(if (review) R.string.btn_ok else R.string.btn_done)) } },
        dismissButton = { if (review) TextButton(onClick = { review = false }) { Text(label(R.string.btn_cancel)) } })
}

@Composable fun MeshCentre(vm: HomeViewModel, back: () -> Unit) {
    val state by vm.uiState.collectAsStateWithLifecycle()
    val app = platform()
    val pending by remember { app.sosRepository.observePendingSos() }.collectAsStateWithLifecycle(emptyList())
    var denied by remember { mutableStateOf(false) }
    val permissions = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        denied = result.isEmpty() || !result.values.all { it }
        if (!denied) vm.handleIntent(HomeIntent.ToggleMesh(true))
    }
    ToolsPage(R.string.ps_mesh, back) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(label(if (state.isMeshActive) R.string.status_mesh_active else R.string.status_mesh_inactive),
                Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
            Switch(checked = state.isMeshActive, onCheckedChange = { enabled ->
                if (!enabled) vm.handleIntent(HomeIntent.ToggleMesh(false))
                else permissions.launch(buildList {
                    add(ACCESS_COARSE_LOCATION)
                    add(ACCESS_FINE_LOCATION)
                    if (Build.VERSION.SDK_INT >= 31) addAll(listOf(BLUETOOTH_SCAN, BLUETOOTH_ADVERTISE, BLUETOOTH_CONNECT))
                    if (Build.VERSION.SDK_INT >= 33) add(NEARBY_WIFI_DEVICES)
                }.toTypedArray())
            })
        }
        Text(label(R.string.ps_consent))
        Text(label(R.string.sp_relay),fontWeight=FontWeight.SemiBold)
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
            Text(label(if (state.networkStatus==com.pransetu.app.core.network.NetworkStatus.Available)
                R.string.status_online else R.string.status_offline))
            Text(state.batteryStatus.percentage.toString()+"%")
        }
        if (denied) Text(label(R.string.status_unavailable), color = MaterialTheme.colorScheme.error)
        Text(label(R.string.ps_peers) + " · " + state.peerCount, style = MaterialTheme.typography.titleMedium)
        Text(label(R.string.ps_queued) + " · " + pending.size)
        if (pending.any { it.retryCount < 5 }) OutlinedButton(onClick = {
            com.pransetu.app.core.network.sync.SyncManager.enqueueOneTimeSync(app)
        }) { Text(label(R.string.btn_retry)) }
        state.meshLogs.takeLast(20).reversed().forEach { event ->
            Card(Modifier.fillMaxWidth()) {
                Text(event.formattedTime + " · " + event.eventType.replace('_',' '), Modifier.padding(12.dp))
            }
        }
    }
}

@Composable fun AlertInbox(back: () -> Unit) {
    val dao = platform().database.alertDao()
    val alerts by remember { dao.observeAllAlerts() }.collectAsStateWithLifecycle(emptyList())
    val scope = rememberCoroutineScope()
    var unread by rememberSaveable { mutableStateOf(false) }
    var search by rememberSaveable { mutableStateOf("") }
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    var channel by rememberSaveable { mutableStateOf(0) }
    val filtered = alerts.filter { (channel==0 || if(channel==1) it.category=="BROADCAST" else it.category!="BROADCAST") &&
        (!unread || !it.isRead) &&
        listOf(it.title,it.locationName,it.source,it.bodyKey.orEmpty()).any { field -> field.contains(search.trim(), true) } }
        .sortedByDescending { it.timestamp }
    Scaffold(topBar = { PransetuTopAppBar(title = label(R.string.ps_inbox), canNavigateBack = true, navigateUp = back) }) { padding ->
        LazyColumn(Modifier.fillMaxSize().padding(padding), contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    listOf(label(R.string.ps_inbox)+" · "+alerts.count { !it.isRead },"EOC",label(R.string.nav_alerts))
                        .forEachIndexed { i,title -> FilterChip(channel==i,{channel=i},{Text(title)}) }
                }
                OutlinedTextField(search, { search = it }, Modifier.fillMaxWidth(), singleLine = true,
                    label = { Text(label(R.string.ps_search)) }, leadingIcon = { Icon(Icons.Default.Search,null) })
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    FilterChip(unread, { unread = !unread }, { Text(label(R.string.ps_unread) + " · " + alerts.count { !it.isRead }) })
                    TextButton(onClick = { scope.launch(Dispatchers.IO) { dao.markAllRead() } }) { Text(label(R.string.ps_read)) }
                }
            }
            if (filtered.isEmpty()) item { Text(label(R.string.ps_empty)) }
            items(filtered, key = { it.alertId }) { alert ->
                Card(onClick = {
                    open = if (open == alert.alertId) null else alert.alertId
                    if (!unread) scope.launch(Dispatchers.IO) { dao.markAsRead(alert.alertId) }
                }, modifier = Modifier.animateItem().fillMaxWidth()) {
                    Column(Modifier.animateContentSize(tween(180)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                        Text(alert.source + " · " + DateFormat.getDateTimeInstance().format(Date(alert.timestamp)),
                            style = MaterialTheme.typography.labelSmall)
                        Text(alert.title, fontWeight = if (alert.isRead) FontWeight.Normal else FontWeight.Bold)
                        if (open == alert.alertId) {
                            Text(alert.locationName)
                            alert.bodyKey?.let { Text(it) }
                            alert.actionInstruction?.let { Text(it) }
                            if (unread) TextButton(onClick = { scope.launch(Dispatchers.IO) { dao.markAsRead(alert.alertId) } }) {
                                Text(label(R.string.btn_done))
                            }
                        }
                    }
                }
            }
        }
    }
}


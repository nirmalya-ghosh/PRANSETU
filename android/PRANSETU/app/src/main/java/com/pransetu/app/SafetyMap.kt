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

import androidx.compose.ui.viewinterop.AndroidView
import org.osmdroid.config.Configuration
import org.osmdroid.views.MapView
import org.osmdroid.util.GeoPoint
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.views.overlay.Marker
import java.text.DateFormat
import java.util.Date

@Composable
fun SafetyMap(startShelters:Boolean = false, inbox: () -> Unit) {
    val app = platform()
    val ctx = LocalContext.current
    val fix by app.locationProvider.liveLocationFlow.collectAsStateWithLifecycle()
    val alerts by remember { app.database.alertDao().observeAllAlerts() }.collectAsStateWithLifecycle(emptyList())
    var cacheOnly by rememberSaveable { mutableStateOf(false) }
    val family by remember { app.database.familyDao().observeAllMembers() }.collectAsStateWithLifecycle(emptyList())
    var shelters by rememberSaveable { mutableStateOf(startShelters) }
    var medical by rememberSaveable { mutableStateOf(false) }
    var people by rememberSaveable { mutableStateOf(false) }
    var site by remember { mutableStateOf<com.pransetu.app.feature.shelter.Shelter?>(null) }
    var relative by remember { mutableStateOf<String?>(null) }
    var hazards by rememberSaveable { mutableStateOf(true) }
    var selected by remember { mutableStateOf<String?>(null) }
    val map = remember(ctx) {
        Configuration.getInstance().apply {
            userAgentValue = app.packageName + "/PRANSETU"
            osmdroidBasePath = app.cacheDir.resolve("osm").apply { mkdirs() }
            osmdroidTileCache = osmdroidBasePath.resolve("tiles").apply { mkdirs() }
        }
        MapView(ctx).apply {
            setTileSource(TileSourceFactory.MAPNIK)
            setMultiTouchControls(true)
            setUseDataConnection(!cacheOnly)
            controller.setZoom(4.5)
            controller.setCenter(GeoPoint(22.5,79.0))
        }
    }
    DisposableEffect(map) {
        map.onResume()
        onDispose { map.onPause(); map.onDetach() }
    }
    LaunchedEffect(map, cacheOnly) { map.setUseDataConnection(!cacheOnly); map.invalidate() }
    val facilities by India.resources.collectAsStateWithLifecycle()
    LaunchedEffect(map, facilities, alerts, hazards, shelters, medical, people, family) {
        site=null
        relative=null
        map.overlays.clear()
        selected = null
        if (hazards) alerts.filter { System.currentTimeMillis() - it.timestamp in 0L..86_400_000L }.take(150).forEach { alert ->
            val lat = alert.latitude ?: return@forEach
            val lon = alert.longitude ?: return@forEach
            if (lat !in -90.0..90.0 || lon !in -180.0..180.0 || lat == 0.0 && lon == 0.0) return@forEach
            map.overlays.add(Marker(map).apply {
                position = GeoPoint(lat, lon)
                title = alert.title
                setOnMarkerClickListener { _, _ -> site=null; relative=null; selected = alert.alertId; true }
            })
        }
        facilities.filter {
            (shelters && it.type!="Hospital") || (medical && it.hasMedical)
        }.forEach { place ->
            map.overlays.add(Marker(map).apply {
                position=GeoPoint(place.lat,place.lon)
                icon=androidx.core.content.ContextCompat.getDrawable(ctx,android.R.drawable.ic_menu_mylocation)
                title=place.name
                setOnMarkerClickListener { _,_ -> selected=null; relative=null; site=place; true }
            })
        }
        if(people) family.filterNot { it.isSelf }.forEach { member ->
            val lat=member.lastLocationLat ?: return@forEach
            val lon=member.lastLocationLon ?: return@forEach
            if (lat !in -90.0..90.0 || lon !in -180.0..180.0 || lat==0.0 && lon==0.0) return@forEach
            map.overlays.add(Marker(map).apply {
                position=GeoPoint(lat,lon)
                title=member.name
                setOnMarkerClickListener { _,_ ->
                    selected=null; site=null
                    relative=member.name+" · "+DateFormat.getDateTimeInstance().format(Date(member.lastCheckedInAt)); true
                }
            })
        }
        map.invalidate()
    }
    Box(Modifier.fillMaxSize().statusBarsPadding()) {
        AndroidView(factory = { map }, modifier = Modifier.fillMaxSize())
        Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Surface(shape = RoundedCornerShape(20.dp), shadowElevation = 3.dp) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(label(R.string.ps_map), Modifier.weight(1f), fontWeight = FontWeight.Bold)
                    IconButton(onClick = inbox) { Icon(Icons.Default.Notifications, label(R.string.ps_inbox)) }
                    IconButton(enabled = fix != null, onClick = {
                        fix?.let { map.controller.setZoom(14.0); map.controller.animateTo(GeoPoint(it.latitude,it.longitude)) }
                    }) { Icon(Icons.Default.MyLocation, label(R.string.ps_location)) }
                }
            }
            Surface(shape = RoundedCornerShape(16.dp)) {
                Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(hazards, { hazards = !hazards }, { Text(label(R.string.nav_alerts) + " · 24h") })
                    FilterChip(shelters,{shelters=!shelters},{Text(label(R.string.settings_nearby_shelters))})
                    FilterChip(medical,{medical=!medical},{Text(label(R.string.shelters_medical_aid))})
                    FilterChip(people,{people=!people},{Text(label(R.string.nav_family))})
                    FilterChip(cacheOnly, { cacheOnly = !cacheOnly }, { Text(label(R.string.ps_cached)) })
                }
            }
        }
        Surface(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(12.dp), shape = RoundedCornerShape(18.dp)) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                val alert = alerts.find { it.alertId == selected }
                val place=site
                if(place!=null) {
                    Text(place.name,fontWeight=FontWeight.Bold)
                    Text(label(R.string.shelter_unverified),style=MaterialTheme.typography.bodySmall)
                    TextButton({com.pransetu.app.feature.shelter.openShelterInGoogleMaps(ctx,place)}) {
                        Text(label(R.string.shelters_open_maps))
                    }
                } else if (relative!=null) {
                    Text(label(R.string.ps_location)+" · "+relative)
                } else if (alert != null) {
                    Text(alert.title, fontWeight = FontWeight.Bold)
                    Text(alert.source + " · " + DateFormat.getDateTimeInstance().format(Date(alert.timestamp)))
                    Text(alert.locationName)
                } else {
                    if(shelters || medical) Text(label(R.string.shelter_unverified),style=MaterialTheme.typography.bodySmall)
                    Text(fix?.let { label(R.string.ps_location) + " · " + "%.4f, %.4f".format(it.latitude, it.longitude) }
                        ?: label(R.string.ps_missing))
                }
                val handler = androidx.compose.ui.platform.LocalUriHandler.current
                Text("© OpenStreetMap contributors", Modifier.clickable { handler.openUri("https://www.openstreetmap.org/copyright") },
                    style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
            }
        }
    }
}


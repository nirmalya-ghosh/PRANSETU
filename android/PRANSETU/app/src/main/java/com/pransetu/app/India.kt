package com.pransetu.app

import android.content.Context
import androidx.compose.runtime.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.*
import androidx.compose.material3.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONArray
import java.io.DataInputStream
import java.util.zip.GZIPInputStream
import kotlin.math.*

data class District(val code:String,val name:String,val state:String,val stateName:String,val lat:Double,val lon:Double) {
    override fun toString() = "$name · $stateName"
}

object India {
    private data class Shape(val code:String,val bounds:DoubleArray,val rings:List<IntArray>)
    private var shapes:List<Shape>?=null
    private var catalog:List<District>?=null
    val revision=MutableStateFlow(0L)
    val current=MutableStateFlow<District?>(null)
    val last=MutableStateFlow<Pair<District,Long>?>(null)
    val resources=MutableStateFlow<List<com.pransetu.app.feature.shelter.Shelter>>(emptyList())
    val selectedSite=MutableStateFlow<com.pransetu.app.feature.shelter.Shelter?>(null)
    @Synchronized fun list(context:Context):List<District> {
        catalog?.let { return it }
        val rows=JSONArray(context.assets.open("india.json").bufferedReader().use { it.readText() })
        return List(rows.length()) { i ->
            val r=rows.getJSONObject(i)
            District(r.getString("code"),r.getString("name"),r.getString("state"),r.getString("stateName"),
                r.getDouble("lat"),r.getDouble("lon"))
        }.sortedBy { it.name }.also { catalog=it }
    }
    @Synchronized private fun shapes(context:Context):List<Shape> {
        shapes?.let {return it}
        val count=list(context).size
        return DataInputStream(GZIPInputStream(context.assets.open("india.dat")).buffered()).use { input ->
            List(count) {
                val code="D"+input.readInt()
                val bounds=DoubleArray(4){input.readDouble()}
                val rings=mutableListOf<IntArray>()
                repeat(input.readInt()) {
                    repeat(input.readInt()) { rings.add(IntArray(2*input.readInt()){input.readInt()}) }
                }
                Shape(code,bounds,rings)
            }
        }.also { shapes=it }
    }
    // Reject an uncertainty circle touching any edge. Include a margin for cartographic simplification.
    fun locate(context:Context,lat:Double,lon:Double,accuracy:Float):District? {
        if(lat !in 6.0..38.0 || lon !in 67.0..98.0 || !accuracy.isFinite() || accuracy<=0 || accuracy>1000) return null
        val scale=111000*cos(Math.toRadians(lat))
        val radius=accuracy+150.0
        var result:String?=null
        for(s in shapes(context)) {
            val b=s.bounds
            if(lon !in b[0]..b[2] || lat !in b[1]..b[3]) continue
            var inside=false
            for(r in s.rings) {
                var x=(r[0]/1e6-lon)*scale
                var y=(r[1]/1e6-lat)*111000
                for(i in 2 until r.size step 2) {
                    val u=(r[i]/1e6-lon)*scale
                    val v=(r[i+1]/1e6-lat)*111000
                    if((y>0)!=(v>0) && x-y*(u-x)/(v-y)>0) inside=!inside
                    val dx=u-x; val dy=v-y
                    val t=(-(x*dx+y*dy)/max(1e-12,dx*dx+dy*dy)).coerceIn(0.0,1.0)
                    if(hypot(x+dx*t,y+dy*t)<radius) return null
                    x=u; y=v
                }
            }
            if(inside) {
                if(result!=null) return null
                result=s.code
            }
        }
        return list(context).find { it.code==result }
    }
    fun prefs(context:Context)=context.getSharedPreferences("india-regions",Context.MODE_PRIVATE)
    fun home(context:Context)=prefs(context).getString("home",null)
    fun monitor(context:Context)=prefs(context).getString("monitor",null)
    fun background(context:Context)=prefs(context).getBoolean("background",false) &&
        context.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)==0
    fun clear(context:Context) {
        prefs(context).edit().clear().apply()
        context.stopService(android.content.Intent(context,com.pransetu.app.core.network.EmergencyBroadcastDaemonService::class.java))
        revision.value++
        last.value=null
        selectedSite.value=null
    }
}

@Composable
fun RegionEditor() {
    val ctx=LocalContext.current
    val app=platform()
    val prefs=remember { India.prefs(ctx) }
    val all=remember { India.list(ctx) }
    var home by remember { mutableStateOf(all.find { it.code==India.home(ctx) }) }
    var watch by remember { mutableStateOf(all.find { it.code==India.monitor(ctx) }) }
    var editing by remember { mutableStateOf("") }
    val current by India.current.collectAsState()
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp)) {
            Text(ctx.getString(com.pransetu.app.R.string.region_country)+(current?.toString()?:ctx.getString(com.pransetu.app.R.string.region_unknown)),style=MaterialTheme.typography.labelLarge)
            TextButton({editing="home"}) { Text(ctx.getString(com.pransetu.app.R.string.region_residence)+(home?.toString()?:ctx.getString(com.pransetu.app.R.string.region_select))) }
            TextButton({editing="monitor"}) { Text(ctx.getString(com.pransetu.app.R.string.region_watch)+(watch?.toString()?:ctx.getString(com.pransetu.app.R.string.region_optional))) }
            var background by remember { mutableStateOf(India.background(ctx)) }
            Row(verticalAlignment=androidx.compose.ui.Alignment.CenterVertically) {
                Checkbox(checked=background,onCheckedChange={ enabled ->
                    prefs.edit().putBoolean("background",enabled).apply()
                    background=India.background(ctx)
                    com.pransetu.app.core.network.EmergencyBroadcastDaemonService.startDaemon(ctx)
                },enabled=ctx.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)==0)
                Text(ctx.getString(com.pransetu.app.R.string.region_background))
            }
            Text(ctx.getString(com.pransetu.app.R.string.region_policy),style=MaterialTheme.typography.bodySmall)
        }
    }
    if(editing.isNotEmpty()) key(editing) {
        var selected by remember { mutableStateOf(if(editing=="home") home else watch) }
        var state by remember { mutableStateOf(selected?.state) }
        var search by remember { mutableStateOf("") }
        var place by remember { mutableStateOf(prefs.getString(editing+"_place","").orEmpty()) }
        var authority by remember { mutableStateOf(prefs.getString(editing+"_authority","").orEmpty()) }
        var pin by remember { mutableStateOf(prefs.getString(editing+"_pin","").orEmpty()) }
        var subdistrict by remember { mutableStateOf(prefs.getString(editing+"_subdistrict","").orEmpty()) }
        var busy by remember { mutableStateOf(false) }
        var unavailable by remember { mutableStateOf(false) }
        val scope=rememberCoroutineScope()
        fun choose(row:District?) {
            selected=row; state=row?.state; search=""; place=""; authority=""; pin=""; subdistrict=""
        }
        val permission=androidx.activity.compose.rememberLauncherForActivityResult(
            androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions()) {
            if(it[android.Manifest.permission.ACCESS_FINE_LOCATION]==true) app.locationProvider.startContinuousTracking()
            else unavailable=true
        }
        AlertDialog(onDismissRequest={editing=""},title={Text(if(editing=="home") ctx.getString(com.pransetu.app.R.string.region_home) else ctx.getString(com.pransetu.app.R.string.region_monitor))},
            text={
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    TextButton(enabled=!busy,onClick={scope.launch {
                        if(ctx.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)!=0) {
                            permission.launch(arrayOf(android.Manifest.permission.ACCESS_COARSE_LOCATION,android.Manifest.permission.ACCESS_FINE_LOCATION))
                            return@launch
                        }
                        busy=true
                        val match=withContext(Dispatchers.IO) {
                            runCatching {
                                val fix=app.locationProvider.getCurrentLocation() ?: return@runCatching null
                                if(fix.isFromMockProvider || System.currentTimeMillis()-fix.time !in 0L..60000L) return@runCatching null
                                val district=India.locate(ctx,fix.latitude,fix.longitude,fix.accuracy) ?: return@runCatching null
                                val address=runCatching {
                                    android.location.Geocoder(ctx).getFromLocation(fix.latitude,fix.longitude,1)?.firstOrNull()
                                }.getOrNull()?.takeIf { it.countryCode=="IN" }
                                district to address
                            }.getOrNull()
                        }
                        busy=false; unavailable=match==null
                        if(match!=null) {
                            choose(match.first)
                            place=match.second?.locality.orEmpty()
                            pin=match.second?.postalCode.orEmpty().filter { it.isDigit() }.take(6)
                            subdistrict=match.second?.subLocality.orEmpty()
                        }
                    }}) {Text(if(busy) ctx.getString(com.pransetu.app.R.string.region_busy) else ctx.getString(com.pransetu.app.R.string.region_gps))}
                    if(unavailable) Text(ctx.getString(com.pransetu.app.R.string.region_manual))
                    if(state!=null) TextButton({choose(null)}) {Text(ctx.getString(com.pransetu.app.R.string.region_change_state)+all.first { it.state==state }.stateName)}
                    if(selected==null) {
                        OutlinedTextField(search,{search=it},singleLine=true,label={Text(if(state==null) ctx.getString(com.pransetu.app.R.string.region_state) else ctx.getString(com.pransetu.app.R.string.region_district))})
                        val options=if(state==null) all.distinctBy {it.state}.sortedBy {it.stateName} else all.filter {it.state==state}
                        options.forEach { row ->
                            val title=if(state==null) row.stateName else row.name
                            if(title.contains(search.trim(),true)) TextButton({
                                if(state==null){state=row.state;search=""} else choose(row)
                            }) {Text(title)}
                        }
                    } else {
                        TextButton({selected=null;place="";authority=""}) { Text(ctx.getString(com.pransetu.app.R.string.region_change)+selected?.name) }
                        OutlinedTextField(place,{place=it.take(100)},label={Text(ctx.getString(com.pransetu.app.R.string.region_city))})
                        OutlinedTextField(subdistrict,{subdistrict=it.take(100)},label={Text(ctx.getString(com.pransetu.app.R.string.region_tehsil))})
                        OutlinedTextField(pin,{pin=it.filter { c->c in '0'..'9' }.take(6)},label={Text(ctx.getString(com.pransetu.app.R.string.region_pin))})
                        OutlinedTextField(authority,{authority=it.take(120)},label={Text(ctx.getString(com.pransetu.app.R.string.region_ward))})
                        Text(ctx.getString(com.pransetu.app.R.string.region_privacy))
                    }
                }
            },confirmButton={
                TextButton(enabled=selected!=null && !busy && (pin.isEmpty() || pin.length==6),onClick={
                    prefs.edit().putString(editing+"_pin",pin).putString(editing+"_subdistrict",subdistrict).putString(editing,selected?.code).putString(editing+"_place",place.trim())
                        .putString(editing+"_authority",authority.trim()).apply()
                    India.revision.value++
                    if(editing=="home") home=selected else watch=selected
                    editing=""
                }) {Text(ctx.getString(com.pransetu.app.R.string.region_confirm))}
            },dismissButton={Row {
                TextButton({prefs.edit().remove(editing+"_pin").remove(editing+"_subdistrict").remove(editing).remove(editing+"_place").remove(editing+"_authority").apply()
                    India.revision.value++
                    if(editing=="home") home=null else watch=null
                    editing=""}) { Text(ctx.getString(com.pransetu.app.R.string.region_clear)) }
                TextButton({editing=""}) {Text(ctx.getString(com.pransetu.app.R.string.region_cancel))}
            }})
    }
}

package com.pransetu.app.core.network

import android.content.Context
import com.pransetu.app.core.network.supabase.SupabaseClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.flowOn
import com.pransetu.app.India
import com.pransetu.app.PransetuApplication
import org.json.JSONArray
import org.json.JSONObject

data class SystemAlert(
    val sosId: String,
    val message: String,
    val severityCode: Int,
    val createdAt: Long,
    val weatherWarning: Boolean = false,
    val expires:Long=0
)

internal fun regionalWarning(row:JSONObject, district:String, now:Long):SystemAlert? {
    if (district.isBlank() || row.optString("district_code") != district ||
        row.optBoolean("cancelled",true) || row.optLong("expires_ms") <= now ||
        row.optString("source_id").isBlank() || !row.optString("source_url").startsWith("https://")) return null
    val hazard=row.optString("hazard")
    if (hazard !in setOf("cyclone","heavy_rain","storm","extreme_heat","extreme_cold","flood","snow","wind") ||
        row.optInt("severe_days") !in (if(hazard=="cyclone") 1..7 else 5..7)) return null
    val id=row.optString("id")
    val issued=row.optLong("issued_ms")
    val message=row.optString("message").trim()
    val severity=row.optInt("severity")
    if (issued<=0 || issued>now || severity !in 4..5 || message.isBlank() || id.isBlank()) return null
    return SystemAlert(id,message,severity,issued,true,row.getLong("expires_ms"))
}

internal fun broadcastId(event: JSONObject): String =
    event.optJSONObject("payload")?.optString("broadcast_id")?.takeIf { it.isNotBlank() && it != "null" }
        ?: event.optString("event_id").ifBlank { event.optString("id") }

internal fun broadcastSeverity(payload: JSONObject) = when (payload.optString("severity")) {
    "RED_CRITICAL" -> 5
    "ORANGE_WARNING" -> 4
    else -> 3
}

class SystemAlertService(
    private val context: Context,
    private val supabase: SupabaseClient = SupabaseClient
) {
    private val app=context.applicationContext as PransetuApplication
    private val seen=context.getSharedPreferences("regional-warning-history",Context.MODE_PRIVATE)

    private fun resolve() = app.locationProvider.getBestLiveLocation()?.takeIf {
        context.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)==0 &&
        System.currentTimeMillis()-it.time in 0L..60000L && !it.isFromMockProvider
    }?.let { India.locate(context,it.latitude,it.longitude,it.accuracy) }

    fun pollForAlerts(intervalMs:Long=60000L):Flow<SystemAlert> = kotlinx.coroutines.flow.flow {
        var active:String?=null
        com.pransetu.app.feature.alert.EmergencyAlertNotificationHelper.cancelNotification(context)
        while(true) {
            val start=android.os.SystemClock.elapsedRealtime()
            val area=runCatching { resolve() }.getOrNull()
            if (area!=India.current.value) {
                India.resources.value=emptyList()
                India.selectedSite.value=null
            }
            India.current.value=area
            if(area!=null) India.last.value=area to System.currentTimeMillis()
            val districts=listOfNotNull(area?.code,India.home(context),India.monitor(context))
                .distinct().filter { it.matches(Regex("D[0-9]+")) }
            val cache=mutableListOf<com.pransetu.app.core.data.local.AlertEntity>()
            val eligible=runCatching {
                if(districts.isEmpty()) emptyList() else {
                    val data=JSONArray(supabase.get("regional_warnings",
                        "select=id,source_id,source_url,district_code,hazard,severe_days,severity,message,issued_ms,expires_ms,cancelled&district_code=in.("+districts.joinToString(",")+")&order=severity.desc,issued_ms.desc").getOrThrow())
                    val now=System.currentTimeMillis()
                    val rows=List(data.length()){data.getJSONObject(it)}
                    val alerts=mutableListOf<SystemAlert>()
                    for(row in rows) {
                        val code=row.getString("district_code")
                        val warning=regionalWarning(row,code,now) ?: continue
                        if(code !in districts) continue
                        val name=India.list(context).find { it.code==code }?.toString() ?: continue
                        val local=code==area?.code
                        if(local) alerts.add(warning.copy(message=name+" · "+warning.message))
                        cache.add(com.pransetu.app.core.data.local.AlertEntity("regional-"+warning.sosId,
                            warning.message,warning.severityCode-2,warning.createdAt,"PRANSETU EOC",
                            category=if(local)"BROADCAST" else "WATCH",locationName=name,affectedDistricts=name,
                            impactRadiusKm=0.0,actionInstruction=row.getString("source_url")))
                    }
                    alerts
                }
            }.getOrElse { cache.clear(); emptyList() }
            runCatching {
                val dao=app.database.alertDao()
                dao.removeWithdrawn(cache.map { it.alertId } + "reserved")
                if(cache.isNotEmpty()) dao.mergeFeed(cache)
            }
            active?.let { id -> if(eligible.none {it.sosId==id}) {
                EmergencyAlertEngine.globalDismiss(id)
                active=null
            }}
            if(area!=null && eligible.isNotEmpty() && runCatching { resolve()==area }.getOrDefault(false)) {
                val first=eligible.first()
                val fresh=!seen.contains(first.sosId)
                val editor=seen.edit()
                eligible.forEach { editor.putBoolean(it.sosId,true) }
                if(editor.commit() && fresh && first.expires>System.currentTimeMillis()) {
                    active=first.sosId
                    emit(first)
                }
            }
            India.resources.value=runCatching {
                if(area==null) emptyList() else {
                    val rows=JSONArray(supabase.get("regional_resources","select=*&region_code=eq."+area.code+"&kind=in.(Hospital,Shelter,Cyclone%20Shelter)").getOrThrow())
                    List(rows.length()){rows.getJSONObject(it)}.mapNotNull { r ->
                        if(r.isNull("latitude") || r.isNull("longitude")) null else
                        com.pransetu.app.feature.shelter.Shelter(r.getString("name"),r.getString("kind"),area.name,
                            r.getDouble("latitude"),r.getDouble("longitude"),0,0,false,false,r.optString("phone",""))
                    }
                }
            }.getOrDefault(emptyList())
            delay((intervalMs-(android.os.SystemClock.elapsedRealtime()-start)).coerceAtLeast(1000L))
        }
    }.flowOn(Dispatchers.IO)
}

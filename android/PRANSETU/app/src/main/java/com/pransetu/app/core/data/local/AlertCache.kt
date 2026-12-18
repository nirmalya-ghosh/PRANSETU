package com.pransetu.app.core.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey
import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

@Entity(tableName = "alerts")
data class AlertEntity(
    @PrimaryKey val alertId: String,
    val title: String, // E.g. "CYCLONE", "FLOOD", "TSUNAMI", "LIGHTNING", "HEATWAVE", "EVACUATE"
    val severity: Int, // 3: Critical/Red Alert, 2: High/Orange Alert, 1: Medium/Yellow Watch, 0: Info
    val timestamp: Long,
    val source: String, // E.g. "IMD Bhubaneswar", "OSDMA Control Room", "SRC Odisha", "INCOIS"
    val isRead: Boolean = false,
    val bodyKey: String? = null,
    val category: String = "WEATHER", // "WEATHER", "EVACUATION", "SAFETY"
    val windSpeed: String? = null,
    val rainfall: String? = null,
    val affectedDistricts: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val locationName: String = "",
    val impactRadiusKm: Double = 50.0,
    val isUpcoming: Boolean = false, // false = Active/Issued, true = Upcoming/Forecasted
    val expectedImpactTime: Long? = null,
    val actionInstruction: String? = null
)

// Old installations stored generated warnings alongside observations. Never replay those instructions.
internal fun AlertEntity.forDisplay(): AlertEntity {
    val weather = alertId.startsWith("live_wx_")
    if (!weather && !alertId.startsWith("usgs_live_")) return this
    return copy(title = if (weather) "Open-Meteo" else "EARTHQUAKE",
        source = if (weather) "Open-Meteo" else "USGS", severity = 0, impactRadiusKm = 0.0,
        expectedImpactTime = null, isUpcoming = false, actionInstruction = null,
        windSpeed = if (weather) windSpeed else null,
        bodyKey = if (weather && (severity != 0 || title != "Open-Meteo")) null else bodyKey)
}

@Dao
interface AlertDao {
    @Query("DELETE FROM alerts WHERE (alertId LIKE 'regional-%' OR alertId LIKE 'eoc-%' OR alertId LIKE 'watch-%') AND alertId NOT IN (:ids)")
    fun removeWithdrawn(ids: List<String>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun insertAlerts(alerts: @JvmSuppressWildcards List<AlertEntity>)

    @Query("SELECT * FROM alerts WHERE alertId IN (:ids)")
    fun matching(ids: List<String>): List<AlertEntity>

    @androidx.room.Transaction
    fun mergeFeed(incoming: List<AlertEntity>) {
        incoming.chunked(500).forEach { batch ->
            val saved = matching(batch.map { it.alertId }).associateBy { it.alertId }
            insertAlerts(batch.map { alert ->
                val old = saved[alert.alertId]
                when {
                    old == null -> alert
                    old.timestamp > alert.timestamp -> old
                    old.title == alert.title && old.severity == alert.severity &&
                        old.bodyKey == alert.bodyKey && old.actionInstruction == alert.actionInstruction ->
                            alert.copy(isRead = old.isRead)
                    else -> alert
                }
            })
        }
    }

    @Query("SELECT * FROM alerts ORDER BY isUpcoming ASC, severity DESC, timestamp DESC")
    fun storedAlerts(): Flow<List<AlertEntity>>

    fun observeAllAlerts(): Flow<List<AlertEntity>> = storedAlerts().map { reports ->
        reports.map { it.forDisplay() }.sortedWith(compareByDescending<AlertEntity> { it.severity }.thenByDescending { it.timestamp })
    }

    @Query("SELECT * FROM alerts WHERE isUpcoming = 0 ORDER BY severity DESC, timestamp DESC")
    fun observeActiveAlerts(): Flow<List<AlertEntity>>

    @Query("SELECT * FROM alerts WHERE isUpcoming = 1 ORDER BY expectedImpactTime ASC")
    fun observeUpcomingAlerts(): Flow<List<AlertEntity>>

    @Query("SELECT * FROM alerts WHERE isRead = 0 ORDER BY timestamp DESC")
    fun observeUnreadAlerts(): Flow<List<AlertEntity>>

    @Query("UPDATE alerts SET isRead = 1 WHERE alertId = :alertId")
    fun markAsRead(alertId: String)

    @Query("UPDATE alerts SET isRead = 1 WHERE isRead = 0")
    fun markAllRead()

    @Query("DELETE FROM alerts WHERE timestamp < :beforeTimestamp")
    fun pruneOldAlerts(beforeTimestamp: Long): Int

    @Query("DELETE FROM alerts")
    fun deleteAllAlerts()

    @Query("SELECT COUNT(*) FROM alerts")
    fun count(): Int
}

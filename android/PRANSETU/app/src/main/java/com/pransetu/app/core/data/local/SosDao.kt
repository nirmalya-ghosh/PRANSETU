package com.pransetu.app.core.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import com.pransetu.app.core.sos.DeliveryState
import kotlinx.coroutines.flow.Flow

/**
 * Data Access Object for SOS records.
 * 
 * All operations are suspend or Flow-based for coroutine integration.
 * Idempotent insert via IGNORE strategy ensures deduplication.
 */
@Dao
interface SosDao {

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    fun insertSos(sos: SosEntity): Long

    @Query("""
        UPDATE sos_records SET deliveryState = :state,
          acknowledgedAt = CASE WHEN :state = 'ACKNOWLEDGED' THEN COALESCE(NULLIF(acknowledgedAt, 0), :now) ELSE acknowledgedAt END
        WHERE sosId = :id AND deliveryState != :state AND deliveryState != 'CLOSED'
          AND (deliveryState != 'DISPATCHED' OR :state = 'CLOSED')
          AND (deliveryState != 'ACKNOWLEDGED' OR :state IN ('DISPATCHED','CLOSED'))
    """)
    fun applyRemoteState(id: String, state: DeliveryState, now: Long): Int

    @Query("UPDATE sos_records SET deliveryState = 'QUEUED' WHERE sosId = :id AND deliveryState = 'STORED'")
    fun queueStored(id: String): Int

    @Query("UPDATE sos_records SET retryCount = 0, deliveryState = 'QUEUED' WHERE sosId = :id AND hopCount = 0 AND deliveryState = 'FAILED_RETRYING' AND retryCount >= 5")
    fun reopenFailed(id: String): Int

    @Update
    fun updateSos(sos: SosEntity): Int

    @Query("SELECT * FROM sos_records WHERE sosId = :sosId")
    fun getSosById(sosId: String): SosEntity?

    @Query("SELECT EXISTS(SELECT 1 FROM sos_records WHERE sosId = :sosId)")
    fun hasSos(sosId: String): Boolean

    @Query("SELECT * FROM sos_records ORDER BY createdAt DESC")
    fun observeAllSos(): Flow<List<SosEntity>>

    @Query("SELECT * FROM sos_records WHERE deliveryState IN (:states) ORDER BY createdAt ASC")
    fun observeSosByStates(states: @JvmSuppressWildcards List<DeliveryState>): Flow<List<SosEntity>>

    @Query("""
        SELECT * FROM sos_records 
        WHERE deliveryState IN ('STORED', 'QUEUED', 'FAILED_RETRYING', 'RELAYING')
        AND retryCount < :maxRetries
        ORDER BY createdAt ASC
    """)
    fun getPendingSos(maxRetries: Int): List<SosEntity>

    @Query("UPDATE sos_records SET deliveryState = :newState WHERE sosId = :sosId")
    fun updateDeliveryState(sosId: String, newState: DeliveryState): Int

    @Query("""
        UPDATE sos_records 
        SET deliveryState = :newState, retryCount = retryCount + 1, lastRetryAt = :timestamp 
        WHERE sosId = :sosId AND deliveryState IN ('STORED','QUEUED','RELAYING','FAILED_RETRYING')
    """)
    fun incrementRetry(sosId: String, newState: DeliveryState, timestamp: Long): Int

    @Query("UPDATE sos_records SET deliveryState = 'ACKNOWLEDGED', acknowledgedAt = :timestamp WHERE sosId = :sosId")
    fun markAcknowledged(sosId: String, timestamp: Long)

    @Query("UPDATE sos_records SET audioUrl = :url WHERE sosId = :sosId")
    fun updateAudioUrl(sosId: String, url: String?)

    @Query("SELECT COUNT(*) FROM sos_records")
    fun count(): Int

    @Query("DELETE FROM sos_records WHERE deliveryState = 'CLOSED' AND createdAt < :beforeTimestamp")
    fun pruneClosedSos(beforeTimestamp: Long): Int
}

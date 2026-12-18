package com.pransetu.app.core.data.repository

import android.util.Log
import com.pransetu.app.core.network.supabase.SupabaseClient
import org.json.JSONArray
import org.json.JSONObject

class SupabaseSosRepository(
    private val supabase: SupabaseClient = SupabaseClient
) : SosRepository {

    private val TAG = "SupabaseSosRepository"

    override suspend fun hasSos(sosId: String): Boolean {
        return try {
            val result = supabase.post("rpc/incident_receipt", JSONObject().put("incident",sosId).toString())
            if (result.isSuccess) {
                val jsonArray = JSONArray(result.getOrNull() ?: "[]")
                jsonArray.length() == 1 && jsonArray.getJSONObject(0).getString("sosId") == sosId
            } else {
                false
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error checking SOS existence in Supabase", e)
            false
        }
    }

    override suspend fun submitSos(sos: SosCanonicalModel): Result<Unit> {
        return try {
            if (sos.ttl <= 0) return Result.failure(Exception("TTL expired"))

            val payload = sos.serverPayload()
            val postResult = supabase.post("rpc/submit_incident", JSONObject().put("payload",payload).toString())
            if (postResult.isSuccess) {
                val rows = JSONArray(postResult.getOrThrow())
                check(rows.length() == 1 && rows.getJSONObject(0).getString("sosId") == sos.sosId) {
                    "Missing matching SOS receipt"
                }
                Log.d(TAG, "Successfully submitted SOS ${sos.sosId} to Supabase PostgreSQL!")
                Result.success(Unit)
            } else {
                val err = postResult.exceptionOrNull()
                Log.w(TAG, "Supabase SOS submission issue: ${err?.message}")
                // If it was already received, return success so retries are bounded
                if (err?.message?.contains("duplicate", ignoreCase = true) == true && hasSos(sos.sosId)) {
                    Result.success(Unit)
                } else {
                    Result.failure(err ?: Exception("Unknown Supabase error"))
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to submit SOS to Supabase", e)
            Result.failure(e)
        }
    }

    override suspend fun getSosStatus(sosId: String): Result<String> {
        return try {
            val result = supabase.post("rpc/incident_receipt", JSONObject().put("incident",sosId).toString())
            if (result.isSuccess) {
                val jsonArray = JSONArray(result.getOrNull() ?: "[]")
                if (jsonArray.length() == 1 && jsonArray.getJSONObject(0).getString("sosId") == sosId) {
                    val status = jsonArray.getJSONObject(0).getString("deliveryState")
                    Result.success(status)
                } else {
                    Result.failure(Exception("SOS not found in remote"))
                }
            } else {
                Result.failure(result.exceptionOrNull() ?: Exception("Unknown error fetching status"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error fetching SOS status from Supabase", e)
            Result.failure(e)
        }
    }
}

// Keep the canonical message readable by deployed EOC clients. Never send local media paths.
fun SosCanonicalModel.serverPayload(): JSONObject = JSONObject().apply {
    put("sosId", this@serverPayload.sosId)
    put("protocolVersion", this@serverPayload.protocolVersion)
    put("createdAt", this@serverPayload.createdAt)
    put("source", this@serverPayload.source)
    put("deviceIdentifier", this@serverPayload.deviceIdentifier)
    this@serverPayload.latitude?.let { put("latitude", it) }
    this@serverPayload.longitude?.let { put("longitude", it) }
    this@serverPayload.locationTimestamp?.let { put("locationTimestamp", it) }
    this@serverPayload.locationAccuracy?.let { put("locationAccuracy", it.toDouble()) }
    put("severityCode", this@serverPayload.severityCode)
    put("peopleCount", this@serverPayload.peopleCount)
    put("medicalRequired", this@serverPayload.medicalRequired)
    put("hopCount", this@serverPayload.hopCount)
    put("ttl", this@serverPayload.ttl)
    put("deliveryState", "SERVER_RECEIVED")
    (this@serverPayload.rawText?.takeIf { it.isNotBlank() } ?: this@serverPayload.message)?.let { put("message", it) }
    this@serverPayload.userName?.let { put("userName", it) }
    this@serverPayload.userPhone?.let { put("userPhone", it) }
    this@serverPayload.userEmail?.let { put("userEmail", it) }


}

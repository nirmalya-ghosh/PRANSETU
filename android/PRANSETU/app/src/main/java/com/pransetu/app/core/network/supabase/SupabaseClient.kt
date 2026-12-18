package com.pransetu.app.core.network.supabase

import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

/**
 * Resilient, zero-dependency HTTP Client for Supabase PostgREST & GoTrue Auth.
 * 
 * Target Project: jdgypmmixkzamzcqdewk
 * URL: https://jdgypmmixkzamzcqdewk.supabase.co
 */
object SupabaseClient {

    private const val TAG = "SupabaseClient"

    // Set to your local network IP (e.g., "http://192.168.1.100:8000") or the deployed backend URL.
    // For the test/development environment, point this to the Python FastAPI backend.
    var backendUrl: String = "https://pransetu-v1.vercel.app/api/v1" 

    // Project reference jdgypmmixkzamzcqdewk
    var supabaseUrl: String = "https://jdgypmmixkzamzcqdewk.supabase.co"
    var supabaseAnonKey: String = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpkZ3lwbW1peGt6YW16Y3FkZXdrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODczMjc5NTQsImV4cCI6MjEwMjkwMzk1NH0.M_BS1bOQZ_PxblmX7zY5RJeyU6FB8kmISymHvfMityI"
    var userAccessToken: String? = null

    /**
     * Test mode OTP: Request OTP from backend
     */
    suspend fun requestOtp(phoneNumber: String): Result<String> = withContext(Dispatchers.IO) {
        try {
            val endpoint = "$backendUrl/auth/citizens/request-otp"
            val url = URL(endpoint)
            val payload = JSONObject().apply {
                put("phone_number", phoneNumber)
            }
            
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                doInput = true
                connectTimeout = 12000
                readTimeout = 12000
                setRequestProperty("Content-Type", "application/json")
            }
            
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }
            
            val responseCode = conn.responseCode
            val isSuccess = responseCode in 200..299
            
            val inputStream = if (isSuccess) conn.inputStream else conn.errorStream
            val responseText = BufferedReader(InputStreamReader(inputStream, Charsets.UTF_8)).use { it.readText() }
            
            if (isSuccess) {
                Result.success(responseText)
            } else {
                Result.failure(Exception("Backend HTTP $responseCode: $responseText"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /**
     * Test mode OTP: Verify OTP from backend and receive JWT
     */
    suspend fun verifyOtp(phoneNumber: String, code: String): Result<JSONObject> = withContext(Dispatchers.IO) {
        try {
            val endpoint = "$backendUrl/auth/citizens/verify-otp"
            val url = URL(endpoint)
            val payload = JSONObject().apply {
                put("phone_number", phoneNumber)
                put("code", code)
            }
            
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                doInput = true
                connectTimeout = 12000
                readTimeout = 12000
                setRequestProperty("Content-Type", "application/json")
            }
            
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }
            
            val responseCode = conn.responseCode
            val isSuccess = responseCode in 200..299
            
            val inputStream = if (isSuccess) conn.inputStream else conn.errorStream
            val responseText = BufferedReader(InputStreamReader(inputStream, Charsets.UTF_8)).use { it.readText() }
            
            if (isSuccess) {
                val json = JSONObject(responseText)
                userAccessToken = json.optString("access_token").ifEmpty { null }
                Result.success(json)
            } else {
                Result.failure(Exception("Backend HTTP $responseCode: $responseText"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }


    /**
     * Executes a POST / INSERT request to a Supabase PostgREST table.
     */
    suspend fun post(table: String, jsonPayload: String, bearer: String? = null): Result<String> = withContext(Dispatchers.IO) {
        try {
            val endpoint = "$supabaseUrl/rest/v1/$table"
            val url = URL(endpoint)
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                doInput = true
                connectTimeout = 12000
                readTimeout = 12000
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("apikey", supabaseAnonKey)
                setRequestProperty("Authorization", "Bearer ${bearer ?: userAccessToken ?: supabaseAnonKey}")
                setRequestProperty("Prefer", "return=representation")
            }

            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(jsonPayload)
                writer.flush()
            }

            val responseCode = conn.responseCode
            val isSuccess = responseCode in 200..299

            val inputStream = if (isSuccess) conn.inputStream else conn.errorStream
            val responseText = BufferedReader(InputStreamReader(inputStream, Charsets.UTF_8)).use { it.readText() }

            if (isSuccess) {
                Log.d(TAG, "Supabase POST to $table succeeded ($responseCode)")
                Result.success(responseText)
            } else {
                Log.w(TAG, "Supabase POST to $table failed ($responseCode)")
                // Check if duplicate key violation (already received in database)
                if (bearer == null && table != "sos_events" && (responseText.contains("duplicate key", ignoreCase = true) || responseText.contains("already exists", ignoreCase = true))) {
                    Result.success(responseText)
                } else {
                    Result.failure(Exception("Supabase HTTP $responseCode: $responseText"))
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Exception during Supabase POST to $table", e)
            Result.failure(e)
        }
    }

    /**
     * Executes a GET / Query request to a Supabase PostgREST table.
     */
    suspend fun get(table: String, queryParams: String = ""): Result<String> = withContext(Dispatchers.IO) {
        try {
            val endpoint = if (queryParams.isNotBlank()) "$supabaseUrl/rest/v1/$table?$queryParams" else "$supabaseUrl/rest/v1/$table"
            val url = URL(endpoint)
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                doInput = true
                connectTimeout = 10000
                readTimeout = 10000
                setRequestProperty("apikey", supabaseAnonKey)
                setRequestProperty("Authorization", "Bearer ${userAccessToken ?: supabaseAnonKey}")
                setRequestProperty("Accept", "application/json")
            }

            val responseCode = conn.responseCode
            val isSuccess = responseCode in 200..299

            val inputStream = if (isSuccess) conn.inputStream else conn.errorStream
            val responseText = BufferedReader(InputStreamReader(inputStream, Charsets.UTF_8)).use { it.readText() }

            if (isSuccess) {
                Result.success(responseText)
            } else {
                Result.failure(Exception("Supabase GET HTTP $responseCode: $responseText"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /**
     * Exchanges a Google OAuth ID Token with Supabase GoTrue Auth.
     */
    suspend fun signInWithGoogleIdToken(idToken: String): Result<JSONObject> = withContext(Dispatchers.IO) {
        try {
            val endpoint = "$supabaseUrl/auth/v1/token?grant_type=id_token"
            val url = URL(endpoint)
            val payload = JSONObject().apply {
                put("provider", "google")
                put("id_token", idToken)
            }

            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                doInput = true
                connectTimeout = 12000
                readTimeout = 12000
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("apikey", supabaseAnonKey)
            }

            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }

            val responseCode = conn.responseCode
            val isSuccess = responseCode in 200..299

            val inputStream = if (isSuccess) conn.inputStream else conn.errorStream
            val responseText = BufferedReader(InputStreamReader(inputStream, Charsets.UTF_8)).use { it.readText() }

            if (isSuccess) {
                val json = JSONObject(responseText)
                userAccessToken = json.optString("access_token").ifEmpty { null }
                Result.success(json)
            } else {
                Result.failure(Exception("Supabase Auth HTTP $responseCode: $responseText"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /**
     * Registers a citizen who has completed the onboarding flow.
     */
    suspend fun registerCitizen(phoneNumber: String, fullName: String, deviceId: String? = null): Result<String> = withContext(Dispatchers.IO) {
        try {
            val payload = JSONObject().apply {
                put("phone_number", phoneNumber)
                put("full_name", fullName)
                if (deviceId != null) {
                    put("device_id", deviceId)
                }
            }
            // Use POST with resolution=merge-duplicates to upsert
            val endpoint = "$supabaseUrl/rest/v1/registered_citizens?on_conflict=phone_number"
            val url = URL(endpoint)
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                doInput = true
                connectTimeout = 12000
                readTimeout = 12000
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("apikey", supabaseAnonKey)
                setRequestProperty("Authorization", "Bearer ${userAccessToken ?: supabaseAnonKey}")
                setRequestProperty("Prefer", "resolution=merge-duplicates")
            }

            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }

            val responseCode = conn.responseCode
            val isSuccess = responseCode in 200..299

            val inputStream = if (isSuccess) conn.inputStream else conn.errorStream
            val responseText = BufferedReader(InputStreamReader(inputStream, Charsets.UTF_8)).use { it.readText() }

            if (isSuccess) {
                Log.d(TAG, "Citizen registration successful ($responseCode)")
                Result.success(responseText)
            } else {
                Log.w(TAG, "Citizen registration failed ($responseCode)")
                Result.failure(Exception("Supabase HTTP $responseCode: $responseText"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "Exception during citizen registration", e)
            Result.failure(e)
        }
    }

    /**
     * Uploads a file to a Supabase Storage bucket.
     * Returns the public URL of the uploaded file.
     */
    suspend fun uploadFile(bucket: String, fileName: String, fileBytes: ByteArray, contentType: String): Result<String> = withContext(Dispatchers.IO) {
        try {
            val endpoint = "$supabaseUrl/storage/v1/object/$bucket/$fileName"
            val url = URL(endpoint)
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                doInput = true
                connectTimeout = 30000
                readTimeout = 30000
                setRequestProperty("Content-Type", contentType)
                setRequestProperty("apikey", supabaseAnonKey)
                setRequestProperty("Authorization", "Bearer ${userAccessToken ?: supabaseAnonKey}")
            }

            conn.outputStream.use { os ->
                os.write(fileBytes)
                os.flush()
            }

            val responseCode = conn.responseCode
            val isSuccess = responseCode in 200..299

            if (isSuccess) {
                // Determine public URL
                val publicUrl = "$supabaseUrl/storage/v1/object/public/$bucket/$fileName"
                Result.success(publicUrl)
            } else {
                val inputStream = conn.errorStream
                val responseText = inputStream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).use { br -> br.readText() } } ?: ""
                
                // If it already exists, just return the URL anyway since it's idempotent for our use case
                if (responseText.contains("Duplicate", ignoreCase = true) || responseText.contains("already exists", ignoreCase = true) || responseCode == 409) {
                    val publicUrl = "$supabaseUrl/storage/v1/object/public/$bucket/$fileName"
                    Result.success(publicUrl)
                } else {
                    Result.failure(Exception("Supabase Upload HTTP $responseCode: $responseText"))
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Exception during Supabase upload", e)
            Result.failure(e)
        }
    }
}

package com.pransetu.app

import com.google.firebase.auth.FirebaseAuth
import com.pransetu.app.core.network.supabase.SupabaseClient
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.tasks.await
import org.json.JSONObject

// A single foreground writer conflates movement while HTTP is in flight.
object CitizenSync {
    val state = MutableStateFlow(R.string.sync_local)
    val sharing = MutableStateFlow(false)
    private data class Snapshot(val uid: String, val phone: String, val body: String)

    fun verifiedPhone(): String? = runCatching { FirebaseAuth.getInstance().currentUser?.phoneNumber }.getOrNull()

    suspend fun run(app: PransetuApplication) {
        val auth = runCatching { FirebaseAuth.getInstance() }.getOrNull() ?: return
        val users = callbackFlow {
            val listener = FirebaseAuth.AuthStateListener { trySend(it.currentUser) }
            auth.addAuthStateListener(listener)
            awaitClose { auth.removeAuthStateListener(listener) }
        }
        val account = combine(users, app.userProfileStore.identity, app.languageRepository.selectedLanguageFlow, India.revision) { user, identity, language, _ ->
            val phone = user?.phoneNumber
            if (phone.isNullOrBlank() || identity.first.isBlank() || identity.second != phone) null
            else Snapshot(user.uid, phone, JSONObject().put("p_name", identity.first).put("p_language", language)
                .put("p_home",India.home(app) ?: JSONObject.NULL)
                .put("p_watch",India.monitor(app) ?: JSONObject.NULL).toString())
        }
        combine(account, app.sosRepository.observeAllSos(), app.locationProvider.liveLocationFlow, sharing) { owner, incidents, fix, share ->
            if (owner == null || owner.uid.isBlank()) return@combine null
            val now = System.currentTimeMillis()
            val active = incidents.firstOrNull { it.userPhone == owner.phone && it.hopCount == 0 &&
                !it.deliveryState.terminal && now - it.createdAt in 0..21_600_000L }
            if (!share || active == null || fix == null || now - fix.timestamp !in 0..30_000L) owner
            else owner.copy(body = JSONObject(owner.body).put("p_fix", JSONObject()
                .put("incident", active.sosId).put("time", fix.timestamp)
                .put("lat", fix.latitude).put("lon", fix.longitude).put("accuracy", fix.accuracyMeters)).toString())
        }.distinctUntilChanged().conflate().collect { snapshot ->
            if (snapshot == null) {
                state.value = R.string.sync_local
                return@collect
            }
            state.value = R.string.sync_wait
            val user = auth.currentUser ?: return@collect
            if (user.uid != snapshot.uid || user.phoneNumber != snapshot.phone) return@collect
            try {
                val token = user.getIdToken(false).await().token ?: error("Missing token")
                if (auth.currentUser?.uid != snapshot.uid) return@collect
                if (JSONObject(snapshot.body).has("p_fix") && !sharing.value) return@collect
                val response = SupabaseClient.post("rpc/sync_regional_profile", snapshot.body, token).getOrThrow()
                check(response.isNotBlank() && response.trim() != "null")
                state.value = R.string.sync_ok
                delay(3000)
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (_: Exception) {
                state.value = R.string.sync_failed
                delay(10000)
                throw java.io.IOException("Citizen sync unavailable")
            }
        }
    }
}

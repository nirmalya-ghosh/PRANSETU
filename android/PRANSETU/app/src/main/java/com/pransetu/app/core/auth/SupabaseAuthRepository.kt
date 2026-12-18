package com.pransetu.app.core.auth

import android.content.Context
import android.content.SharedPreferences
import android.util.Base64
import android.util.Log
import com.pransetu.app.core.network.supabase.SupabaseClient
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject

class SupabaseAuthRepository(
    private val context: Context,
    private val supabase: SupabaseClient = SupabaseClient
) : AuthRepository {
    private val TAG = "SupabaseAuthRepository"
    private val prefs: SharedPreferences = context.getSharedPreferences("pransetu_supabase_auth", Context.MODE_PRIVATE)

    private val _currentUser = MutableStateFlow<AuthUser?>(loadCachedUser())
    override val currentUser: StateFlow<AuthUser?> = _currentUser.asStateFlow()

    private fun loadCachedUser(): AuthUser? {
        val uid = prefs.getString("user_uid", null) ?: return null
        val email = prefs.getString("user_email", null)
        val name = prefs.getString("user_display_name", null)
        val photo = prefs.getString("user_photo_url", null)
        val token = prefs.getString("access_token", null)?.takeIf { it.isNotBlank() } ?: return null
        supabase.userAccessToken = token
        return AuthUser(uid = uid, email = email, displayName = name, photoUrl = photo)
    }

    private fun saveUser(user: AuthUser, accessToken: String?) {
        prefs.edit().apply {
            putString("user_uid", user.uid)
            putString("user_email", user.email)
            putString("user_display_name", user.displayName)
            putString("user_photo_url", user.photoUrl)
            putString("access_token", accessToken)
            apply()
        }
        supabase.userAccessToken = accessToken
        _currentUser.value = user
    }

    override suspend fun signInWithGoogle(idToken: String): Result<Unit> = runCatching {
        val session = supabase.signInWithGoogleIdToken(idToken).getOrThrow()
        val token = session.getString("access_token").also { require(it.isNotBlank()) }
        val verified = session.getJSONObject("user")
        val metadata = verified.optJSONObject("user_metadata")
        saveUser(AuthUser(uid = verified.getString("id"), email = verified.optString("email"),
            displayName = metadata?.optString("full_name").orEmpty(), photoUrl = metadata?.optString("avatar_url")), token)
    }

    override fun signOut() {
        FirebasePhoneAuthManager.signOut()
        com.pransetu.app.CitizenSync.sharing.value = false
        prefs.edit().clear().apply()
        supabase.userAccessToken = null
        _currentUser.value = null
        Log.d(TAG, "User signed out from Supabase Auth")
    }
}

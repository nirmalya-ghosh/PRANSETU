package com.pransetu.app.core.network

import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.createSupabaseClient
import io.github.jan.supabase.auth.Auth
import io.github.jan.supabase.auth.auth

object SupabaseManager {
    val client: SupabaseClient by lazy {
        createSupabaseClient(
            supabaseUrl = "https://jdgypmmixkzamzcqdewk.supabase.co",
            supabaseKey = com.pransetu.app.core.network.supabase.SupabaseClient.supabaseAnonKey
        ) {
            install(Auth)
        }
    }
}


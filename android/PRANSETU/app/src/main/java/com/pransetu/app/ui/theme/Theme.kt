package com.pransetu.app.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkColorScheme = darkColorScheme(
    primary = Color(0xFF93C5FD),
    onPrimaryContainer = White,
    primaryContainer = Color(0xFF193D70),
    onPrimary = DeepNavy,
    secondary = ProfessionalBlue,
    onSecondary = White,
    error = EmergencyRed,
    onError = White,
    background = DarkBackground,
    onBackground = White,
    surface = DarkSurface,
    onSurface = White,
    surfaceVariant = DarkSurfaceVariant,
    onSurfaceVariant = SecondaryText,
    outline = DarkBorder
)

private val LightColorScheme = lightColorScheme(
    primary = ProfessionalBlue,
    primaryContainer = Color(0xFFEFF6FF),
    onPrimaryContainer = Color(0xFF172554),
    secondaryContainer = Color(0xFFE2E8F0),
    onSecondaryContainer = DeepNavy,
    outlineVariant = Color(0xFFE2E8F0),
    surfaceContainer = Color(0xFFF1F5F9),
    surfaceContainerHigh = Color(0xFFEFF6FF),
    onPrimary = White,
    secondary = ProfessionalBlue,
    onSecondary = White,
    error = EmergencyRed,
    onError = White,
    background = Color(0xFFF8FAFC),
    onBackground = DarkNavy,
    surface = LightSurface,
    onSurface = DarkNavy,
    surfaceVariant = Color(0xFFF1F5F9),
    onSurfaceVariant = Color(0xFF475569),
    outline = SecondaryText
)

@Composable
fun PRANSETUTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    isEmergencyMode: Boolean = false, // Kept for compatibility but we no longer tint the whole app red
    content: @Composable () -> Unit
) {
    val colorScheme = when {
        darkTheme -> DarkColorScheme
        else -> LightColorScheme
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content
    )
}
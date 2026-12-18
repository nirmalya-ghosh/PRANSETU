package com.pransetu.app.feature.home

import com.pransetu.app.R
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.combinedClickable
import androidx.compose.ui.draw.scale
import androidx.compose.ui.res.stringResource

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.FamilyRestroom
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import com.pransetu.app.core.ui.components.AppHeader
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.pransetu.app.core.ai.VoiceDistressParser
import com.pransetu.app.core.hardware.EmergencyBeaconManager
import com.pransetu.app.core.network.NetworkStatus
import com.pransetu.app.core.sensor.BarometerHazardDetector
import com.pransetu.app.core.sensor.ManDownDetector
import com.pransetu.app.core.sensor.ManDownState
import com.pransetu.app.core.sensor.ShakeDetector
import kotlinx.coroutines.delay

import androidx.compose.ui.tooling.preview.Preview
import com.pransetu.app.core.sensor.ManDownTelemetry
import com.pransetu.app.ui.theme.PRANSETUTheme

@Composable
fun HomeScreen(
    viewModel: HomeViewModel,
    onNavigateToSettings: () -> Unit,
    onNavigateToSosStatus: () -> Unit,
    onNavigateToSafety: () -> Unit,
    onNavigateToContacts: () -> Unit,
    onNavigateToFamilyCircle: () -> Unit = {},
    onNavigateToFirstAid: () -> Unit = {},
    onNavigateToTactical: () -> Unit = {},
    openRoute: (String) -> Unit = {},
    onLogout: () -> Unit = {}
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current

    // Background Sensors & Hardware Daemons (Quiet Lifeline)
    val beaconManager = remember { EmergencyBeaconManager(context) }
    val manDownDetector = remember {
        ManDownDetector(context) { reason, _ ->
            viewModel.handleIntent(HomeIntent.OnSosClicked(message = reason))
            // Auto-toast handles success feedback — no navigation needed
        }
    }
    val manDownTelemetry by manDownDetector.telemetry.collectAsStateWithLifecycle()
    val barometerDetector = remember { BarometerHazardDetector(context) }

    var confirmSos by remember { mutableStateOf(false) }
    var shakeTriggered by remember { mutableStateOf(false) }

    DisposableEffect(Unit) {
        val shakeDetector = ShakeDetector(
            context = context,
            requiredShakeCount = 3,
            onShakeDetected = { shakeTriggered = true }
        )
        shakeDetector.start()
        barometerDetector.start()
        manDownDetector.start()
        onDispose {
            shakeDetector.stop()
            barometerDetector.stop()
            manDownDetector.stop()
            beaconManager.stopBeacon()
        }
    }

    var transcribedText by remember { mutableStateOf<String?>(null) }
    var showVoiceConfirmDialog by remember { mutableStateOf(false) }


    val speechLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->

        if (result.resultCode == Activity.RESULT_OK) {
            val data = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            val spoken = data?.firstOrNull()
            if (!spoken.isNullOrBlank()) {
                transcribedText = spoken
                showVoiceConfirmDialog = true
            } else {
                confirmSos = true
            }
        } else {
            // Cancelled or failed. Do nothing, or maybe send audio only?
            // Usually, user cancels by tapping outside. We should ignore.
        }
    }

    // SOS Instant Trigger Function (Zero Delay, 100% Reliable)
    val triggerSosInstant: (String?) -> Unit = { reason ->
        try {
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (context.getSystemService(Activity.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Activity.VIBRATOR_SERVICE) as? Vibrator
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator?.vibrate(
                    VibrationEffect.createOneShot(200L, 255)
                )
            }
        } catch (_: Exception) {}

        viewModel.handleIntent(HomeIntent.OnSosClicked(reason))
        // No navigation — stay on home screen. Toast will show when transmission completes.
    }

    val failureNotice = stringResource(R.string.error_sos_save, uiState.sosFeedbackMessage.orEmpty())
    LaunchedEffect(uiState.sosTransmitted, uiState.sosFeedbackMessage) {
        if (uiState.sosTransmitted) {
            viewModel.handleIntent(HomeIntent.DismissSosFeedback)
            onNavigateToSosStatus()
        } else if (uiState.sosFeedbackMessage != null) {
            android.widget.Toast.makeText(context, failureNotice, android.widget.Toast.LENGTH_LONG).show()
            viewModel.handleIntent(HomeIntent.DismissSosFeedback)
        }
    }

    LaunchedEffect(shakeTriggered) {
        if (shakeTriggered) {
            shakeTriggered = false
            confirmSos = true
        }
    }

    if (confirmSos) {
        ConfirmDistress(onDismiss = { confirmSos = false }, onSend = {
            confirmSos = false
            triggerSosInstant(null)
        })
    }
    var languages by remember { mutableStateOf(false) }
    if (languages) {
        AlertDialog(onDismissRequest = { languages = false },
            title = { Text(stringResource(R.string.settings_language)) },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    com.pransetu.app.core.localization.LanguageManager.supportedLanguages.forEach { lang ->
                        androidx.compose.material3.TextButton(onClick = {
                            viewModel.handleIntent(HomeIntent.SetLanguage(lang.code))
                            languages = false
                        }, modifier = Modifier.fillMaxWidth()) { Text(lang.nativeName) }
                    }
                }
            },
            confirmButton = { androidx.compose.material3.TextButton(onClick = { languages = false }) { Text(stringResource(R.string.btn_cancel)) } })
    }
    HomeScreenContent(
        uiState = uiState,
        manDownTelemetry = manDownTelemetry,
        showVoiceConfirmDialog = showVoiceConfirmDialog,
        transcribedText = transcribedText,
        openRoute = openRoute,
        dedicated = true,
        onLanguageClick = { languages = true },
        onSosClicked = { confirmSos = true },
        onHold = { triggerSosInstant(null) },
        onGroup = { count, message, medical ->
            viewModel.handleIntent(HomeIntent.OnSosClicked(peopleCount = count, medical = medical, message = message, rawText = message))
        },
        onVoiceEmergencyClick = {
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(
                    RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                )
                putExtra(
                    RecognizerIntent.EXTRA_PROMPT,
                    when (uiState.selectedLanguage) {
                        "or" -> "ଆପଣଙ୍କ ସମସ୍ୟା କୁହନ୍ତୁ..."
                        "hi" -> "अपनी समस्या बताएं..."
                        else -> "Speak your emergency clearly..."
                    }
                )
            }
            try {
                intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, uiState.selectedLanguage)
                speechLauncher.launch(intent)
            } catch (_: Exception) {
                confirmSos = true
                // Auto-toast handles success feedback
            }
        },
        onNavigateToFamilyCircle = onNavigateToFamilyCircle,
        onNavigateToSettings = onNavigateToSettings,
        onConfirmVoiceSos = {
            showVoiceConfirmDialog = false
            val parsed = VoiceDistressParser.parse(transcribedText!!)
            viewModel.handleIntent(
                HomeIntent.OnSosClicked(
                    message = parsed.structuredSummary,
                    rawText = transcribedText,
                )
            )
            // Auto-toast handles success feedback
        },
        onDismissVoiceSos = { showVoiceConfirmDialog = false },
        onCancelManDown = { manDownDetector.cancelCountdown() }
    )
}

@Composable
fun HomeScreenContent(
    uiState: HomeUiState,
    manDownTelemetry: ManDownTelemetry,
    showVoiceConfirmDialog: Boolean,
    transcribedText: String?,
    onLanguageClick: () -> Unit,
    onSosClicked: () -> Unit,
    onVoiceEmergencyClick: () -> Unit,
    onNavigateToFamilyCircle: () -> Unit,
    onNavigateToSettings: () -> Unit,
    onConfirmVoiceSos: () -> Unit,
    onDismissVoiceSos: () -> Unit,
    onCancelManDown: () -> Unit,
    openRoute: (String) -> Unit = {},
    dedicated: Boolean = false,
    onHold: () -> Unit = onSosClicked,
    onGroup: (Int, String?, Boolean) -> Unit = { _, _, _ -> }
) {
    var group by remember { mutableStateOf<Boolean?>(null) }
    Box(Modifier.fillMaxSize()) {
        com.pransetu.app.SafetyDashboard(uiState, openRoute, onLanguageClick, onSosClicked, onHold,
            { if (dedicated) openRoute("text_sos") else group = false },
            { if (dedicated) openRoute("voice_sos") else onVoiceEmergencyClick() },
            { if (dedicated) openRoute("group_sos") else group = true })
                group?.let { multiple ->
                    var medical by remember { mutableStateOf(false) }
                    var people by remember { mutableStateOf("") }
                    var note by remember { mutableStateOf("") }
                    val count = if (multiple) people.toIntOrNull() else 1
                    AlertDialog(
                        onDismissRequest = { group = null },
                        title = { Text(stringResource(if (multiple) R.string.group_sos else R.string.text_sos)) },
                        text = {
                            Column(Modifier.verticalScroll(rememberScrollState()),
                                verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                if (multiple) androidx.compose.material3.OutlinedTextField(
                                    value = people,
                                    onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) people = it },
                                    singleLine = true,
                                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
                                        keyboardType = androidx.compose.ui.text.input.KeyboardType.Number),
                                    label = { Text(stringResource(R.string.group_count)) })
                                androidx.compose.material3.OutlinedTextField(
                                    value = note, onValueChange = { if (it.length <= 500) note = it },
                                    minLines = 2, maxLines = 5,
                                    label = { Text(stringResource(R.string.sos_landmark)) })
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    androidx.compose.material3.Checkbox(medical, { medical = it })
                                    Text(stringResource(R.string.ps_medical))
                                }
                                Text(stringResource(R.string.distress_details), style = MaterialTheme.typography.bodySmall)
                            }
                        },
                        confirmButton = {
                            Button(enabled = if (multiple) (count ?: 0) >= 2 else note.isNotBlank(), onClick = {
                                group = null
                                count?.let { onGroup(it, note.takeIf(String::isNotBlank), medical) }
                            }) { Text(stringResource(if (multiple) R.string.group_send else R.string.send_distress)) }
                        },
                        dismissButton = {
                            androidx.compose.material3.TextButton(onClick = { group = null }) { Text(stringResource(R.string.btn_cancel)) }
                        })
                }

        // VOICE SOS CONFIRMATION DIALOG (ZERO JARGON)
        // ==========================================
        if (showVoiceConfirmDialog && transcribedText != null) {
            AlertDialog(
                onDismissRequest = onDismissVoiceSos,
                title = {
                    Text(
                        text = when (uiState.selectedLanguage) {
                            "or" -> "ଆପଣ ଏହା କହିଛନ୍ତି କି?"
                            "hi" -> "क्या आपने यह कहा?"
                            else -> "Did we hear you correctly?"
                        },
                        fontWeight = FontWeight.Bold,
                        fontSize = 20.sp
                    )
                },
                text = {
                    Column {
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "\"$transcribedText\"",
                                style = MaterialTheme.typography.bodyLarge,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(16.dp),
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = when (uiState.selectedLanguage) {
                                "or" -> "ଏହି ସୂଚନା ତୁରନ୍ତ ଉଦ୍ଧାରକାରୀ ଦଳକୁ ପଠାଯିବ।"
                                "hi" -> "यह जानकारी तुरंत बचाव दल को भेजी जाएगी।"
                                else -> "This emergency description will be sent to rescue teams with your location."
                            },
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                confirmButton = {
                    Button(
                        onClick = onConfirmVoiceSos,
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFD32F2F)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                    ) {
                        Text(
                            text = when (uiState.selectedLanguage) {
                                "or" -> "ହଁ, ଏବେ ସାହାଯ୍ୟ ପଠାନ୍ତୁ"
                                "hi" -> "हां, तुरंत मदद भेजें"
                                else -> "YES, SEND SOS NOW"
                            },
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 16.sp
                        )
                    }
                },
                dismissButton = {
                    OutlinedButton(
                        onClick = onDismissVoiceSos,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                    ) {
                        Text(
                            text = when (uiState.selectedLanguage) {
                                "or" -> "ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ / ବାତିଲ"
                                "hi" -> "पुनः प्रयास करें / रद्द"
                                else -> "Try Again / Cancel"
                            },
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            )
        }

        // ==========================================
        // AUTONOMOUS MAN-DOWN ALARM MODAL
        // ==========================================
        if (manDownTelemetry.state == ManDownState.COUNTDOWN_ACTIVE) {
            AlertDialog(
                onDismissRequest = {},
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Warning, contentDescription = null, tint = Color(0xFFD32F2F))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "FALL / IMPACT DETECTED",
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFFD32F2F),
                            fontSize = 20.sp
                        )
                    }
                },
                text = {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = "A sudden fall or impact was detected. Sending automatic rescue signal in:",
                            style = MaterialTheme.typography.bodyLarge,
                            textAlign = TextAlign.Center
                        )
                        Spacer(modifier = Modifier.height(16.dp))
                        Text(
                            text = "${manDownTelemetry.countdownSeconds}",
                            fontSize = 54.sp,
                            fontWeight = FontWeight.Black,
                            color = Color(0xFFD32F2F)
                        )
                        Text(
                            text = "Seconds remaining",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                confirmButton = {
                    Button(
                        onClick = onCancelManDown,
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2E7D32)),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(56.dp)
                    ) {
                        Text(
                            text = "I AM SAFE (CANCEL)",
                            fontWeight = FontWeight.Black,
                            fontSize = 18.sp
                        )
                    }
                }
            )
        }
    }
}

@Preview(showBackground = true)
@Composable
fun HomeScreenPreview() {
    PRANSETUTheme {
        HomeScreenContent(
            uiState = HomeUiState(
                selectedLanguage = "en",
                networkStatus = NetworkStatus.Available
            ),
            manDownTelemetry = ManDownTelemetry(),
            showVoiceConfirmDialog = false,
            transcribedText = null,
            onLanguageClick = {},
            onSosClicked = {},
            onVoiceEmergencyClick = {},
            onNavigateToFamilyCircle = {},
            onNavigateToSettings = {},
            onConfirmVoiceSos = {},
            onDismissVoiceSos = {},
            onCancelManDown = {}
        )
    }
}

@Preview(showBackground = true)
@Composable
fun HomeScreenOdiaPreview() {
    PRANSETUTheme {
        HomeScreenContent(
            uiState = HomeUiState(
                selectedLanguage = "or",
                networkStatus = NetworkStatus.Unavailable,
                isMeshEnabled = true,
                peerCount = 3
            ),
            manDownTelemetry = ManDownTelemetry(),
            showVoiceConfirmDialog = false,
            transcribedText = null,
            onLanguageClick = {},
            onSosClicked = {},
            onVoiceEmergencyClick = {},
            onNavigateToFamilyCircle = {},
            onNavigateToSettings = {},
            onConfirmVoiceSos = {},
            onDismissVoiceSos = {},
            onCancelManDown = {}
        )
    }
}

@Preview(showBackground = true)
@Composable
fun HomeScreenManDownPreview() {
    PRANSETUTheme {
        HomeScreenContent(
            uiState = HomeUiState(selectedLanguage = "en"),
            manDownTelemetry = ManDownTelemetry(
                state = ManDownState.COUNTDOWN_ACTIVE,
                countdownSeconds = 7
            ),
            showVoiceConfirmDialog = false,
            transcribedText = null,
            onLanguageClick = {},
            onSosClicked = {},
            onVoiceEmergencyClick = {},
            onNavigateToFamilyCircle = {},
            onNavigateToSettings = {},
            onConfirmVoiceSos = {},
            onDismissVoiceSos = {},
            onCancelManDown = {}
        )
    }
}


@Composable
private fun SeniorActionCard(
    icon: ImageVector,
    title: String,
    containerColor: Color,
    contentColor: Color = Color.White,
    iconColor: Color = Color.White,
    onClick: () -> Unit
) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(
            containerColor = containerColor,
            contentColor = contentColor
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = Modifier
            .fillMaxWidth()
            .height(64.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 20.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Start
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = iconColor,
                modifier = Modifier.size(28.dp)
            )
            Spacer(modifier = Modifier.width(16.dp))
            Text(
                text = title,
                fontSize = 16.sp,
                fontWeight = FontWeight.SemiBold,
                color = contentColor
            )
        }
    }
}

@Composable
fun ConfirmDistress(onDismiss: () -> Unit, onSend: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.confirm_distress)) },
        text = { Text(stringResource(R.string.distress_details)) },
        confirmButton = {
            Button(onClick = onSend, colors = ButtonDefaults.buttonColors(
                containerColor = Color(0xFFC02534), contentColor = Color.White)) {
                Text(stringResource(R.string.send_distress))
            }
        },
        dismissButton = {
            androidx.compose.material3.TextButton(onClick = onDismiss) { Text(stringResource(R.string.btn_cancel)) }
        }
    )
}

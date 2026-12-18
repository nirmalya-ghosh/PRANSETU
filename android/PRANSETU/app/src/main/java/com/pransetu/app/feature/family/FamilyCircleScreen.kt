package com.pransetu.app.feature.family

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.telephony.SmsManager
import android.widget.Toast
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.pransetu.app.core.data.local.FamilyMemberEntity
import com.pransetu.app.core.data.local.FamilySafetyStatus
import com.pransetu.app.core.ui.components.PransetuTopAppBar
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FamilyCircleScreen(
    viewModel: FamilyCircleViewModel,
    canNavigateBack: Boolean = false,
    onCheckIn: () -> Unit = { viewModel.markSelfSafe() },
    onNavigateBack: () -> Unit = {}
) {
    val context = LocalContext.current
    val requestBody = familyLabel(com.pransetu.app.R.string.family_request)
    val members by viewModel.members.collectAsStateWithLifecycle()
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }
    var showAddDialog by remember { mutableStateOf(false) }

    LaunchedEffect(uiState.feedbackMessage) {
        uiState.feedbackMessage?.let { msg ->
            snackbarHostState.showSnackbar(msg)
            viewModel.dismissFeedback()
        }
    }

    val selfMember = members.firstOrNull { it.isSelf }
    val nonSelfMembers = members.filter { !it.isSelf }

    val safeCount = members.count { it.status == FamilySafetyStatus.SAFE.name }
    val unknownCount = members.count { it.status == FamilySafetyStatus.UNKNOWN.name }
    val dangerCount = members.count { it.status == FamilySafetyStatus.IN_DANGER.name || it.status == FamilySafetyStatus.NEEDS_HELP.name }

    Scaffold(
        topBar = {
            PransetuTopAppBar(
                title = familyLabel(com.pransetu.app.R.string.nav_family),
                canNavigateBack = canNavigateBack,
                navigateUp = onNavigateBack
            )
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
        containerColor = MaterialTheme.colorScheme.background,
    ) { paddingValues ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            item { Spacer(modifier = Modifier.height(2.dp)) }

            // 1. HERO SECTION: ONE-TOUCH SAFETY BEACON & "I AM SAFE" BUTTON
            item {
                SafetyBeaconHeroCard(
                    uiState = uiState,
                    onBroadcastSafe = onCheckIn
                )
            }

            // 2. STATUS OVERVIEW METRIC CHIPS
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    StatusOverviewMetricCard(
                        label = familyLabel(com.pransetu.app.R.string.family_ok),
                        count = safeCount,
                        color = Color(0xFF10B981),
                        icon = Icons.Default.CheckCircle,
                        modifier = Modifier.weight(1f)
                    )
                    StatusOverviewMetricCard(
                        label = familyLabel(com.pransetu.app.R.string.family_unknown),
                        count = unknownCount,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        icon = Icons.Default.HelpOutline,
                        modifier = Modifier.weight(1f)
                    )
                    StatusOverviewMetricCard(
                        label = familyLabel(com.pransetu.app.R.string.family_distress),
                        count = dangerCount,
                        color = Color(0xFFEF4444),
                        icon = Icons.Default.Warning,
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            // 3. SECTION HEADER WITH ADD MEMBER QUICK ACTION
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = familyLabel(com.pransetu.app.R.string.nav_family) + " (${nonSelfMembers.size})",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaterialTheme.colorScheme.onSurface,
                        letterSpacing = 0.3.sp
                    )

                    Surface(
                        color = Color(0xFF10B981).copy(alpha = 0.15f),
                        shape = RoundedCornerShape(20.dp),
                        border = BorderStroke(1.dp, Color(0xFF10B981).copy(alpha = 0.3f)),
                        modifier = Modifier.clickable { showAddDialog = true }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null, tint = Color(0xFF10B981), modifier = Modifier.size(15.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = familyLabel(com.pransetu.app.R.string.family_add),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF10B981)
                            )
                        }
                    }
                }
            }

            // 4. SELF MEMBER CARD (YOU)
            if (selfMember != null) {
                item {
                    SelfMemberCard(
                        member = selfMember,
                        uiState = uiState
                    )
                }
            }

            // 5. OTHER REGISTERED FAMILY MEMBERS
            if (nonSelfMembers.isNotEmpty()) {
                items(nonSelfMembers, key = { it.id }) { member ->
                    FamilyMemberCard(
                        member = member,
                        onStatusChange = { newStatus -> viewModel.updateStatus(member.id, newStatus) },
                        onDelete = { viewModel.deleteMember(member.id) },
                        onCall = {
                            val cleanNumber = member.phoneNumber.replace(Regex("[^0-9+]"), "")
                            if (cleanNumber.isNotBlank()) {
                                val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$cleanNumber")).apply {
                                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                                }
                                context.startActivity(intent)
                            }
                        },
                        onSendCheckInSms = {
                            val cleanNumber = member.phoneNumber.replace(Regex("[^0-9+]"), "")
                            if (cleanNumber.isNotBlank()) {
                                try {
                                    val compose = android.content.Intent(android.content.Intent.ACTION_SENDTO,
                                        android.net.Uri.fromParts("smsto", cleanNumber, null))
                                        .putExtra("sms_body", requestBody)
                                    context.startActivity(compose)
                                } catch (e: Exception) {
                                    Toast.makeText(context, "SMS Dispatch Error: ${e.message}", Toast.LENGTH_SHORT).show()
                                }
                            }
                        }
                    )
                }
            } else {
                // EMPTY STATE CARD
                item {
                    EmptyFamilyCircleCard(onAddClick = { showAddDialog = true })
                }
            }

            val activity = members.filter { it.lastCheckedInAt>0 && it.status!=FamilySafetyStatus.UNKNOWN.name }
                .sortedByDescending { it.lastCheckedInAt }.take(5)
            if (activity.isNotEmpty()) item {
                Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                    Text(familyLabel(com.pransetu.app.R.string.sp_updates),fontWeight=FontWeight.Bold)
                    activity.forEach { member ->
                        Text(member.name+" · "+java.text.DateFormat.getDateTimeInstance().format(Date(member.lastCheckedInAt)))
                    }
                }
            }
            item { Spacer(modifier = Modifier.height(120.dp)) }
        }
    }

    if (showAddDialog) {
        AddFamilyMemberDialog(
            onDismiss = { showAddDialog = false },
            onAdd = { name, relationship, phone ->
                viewModel.addFamilyMember(name, relationship, phone)
                showAddDialog = false
            }
        )
    }
}

// -----------------------------------------------------------------------------
// HERO COMPONENT: ONE-TOUCH SAFETY BEACON & "I AM SAFE" BUTTON
// -----------------------------------------------------------------------------

@Composable
private fun SafetyBeaconHeroCard(
    uiState: FamilyCircleUiState,
    onBroadcastSafe: () -> Unit
) {
    Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(24.dp)) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(familyLabel(com.pransetu.app.R.string.check_help), style = MaterialTheme.typography.bodyLarge)
            Button(onClick = onBroadcastSafe, modifier = Modifier.fillMaxWidth()) {
                Text(familyLabel(com.pransetu.app.R.string.check_safe))
            }
        }
    }
}

@Composable
private fun familyLabel(id: Int) = androidx.compose.ui.res.stringResource(id)

@Composable
private fun StatusOverviewMetricCard(
    label: String,
    count: Int,
    color: Color,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 12.dp, horizontal = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(imageVector = icon, contentDescription = null, tint = color, modifier = Modifier.size(15.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text(
                    text = count.toString(),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Black,
                    color = color
                )
            }
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = label,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

// -----------------------------------------------------------------------------
// SELF USER CARD (YOU)
// -----------------------------------------------------------------------------

@Composable
private fun SelfMemberCard(
    member: FamilyMemberEntity,
    uiState: FamilyCircleUiState
) {
    val context = LocalContext.current
    val checked = member.lastCheckedInAt > 0 && member.status == FamilySafetyStatus.SAFE.name
    val stamp = java.text.DateFormat.getDateTimeInstance().format(Date(member.lastCheckedInAt))
    val message = familyLabel(com.pransetu.app.R.string.check_safe) + " · " + stamp
    Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(member.name.ifBlank { familyLabel(com.pransetu.app.R.string.home_citizen) },
                style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            if (member.phoneNumber.isNotBlank()) Text(member.phoneNumber)
            Text(if (checked) message else familyLabel(com.pransetu.app.R.string.no_check))
            if (checked) {
                OutlinedButton(onClick = {
                    val share = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, message)
                    }
                    context.startActivity(Intent.createChooser(share, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                }) { Text(familyLabel(com.pransetu.app.R.string.share_check)) }
            }
        }
    }
}

@Composable
private fun FamilyMemberCard(
    member: FamilyMemberEntity,
    onStatusChange: (FamilySafetyStatus) -> Unit,
    onDelete: () -> Unit,
    onCall: () -> Unit,
    onSendCheckInSms: () -> Unit
) {
    val statusColor = when (member.status) {
        FamilySafetyStatus.SAFE.name -> Color(0xFF10B981)
        FamilySafetyStatus.IN_DANGER.name -> Color(0xFFEF4444)
        FamilySafetyStatus.NEEDS_HELP.name -> Color(0xFFF59E0B)
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }

    val dateFormat = remember { SimpleDateFormat("dd MMM, HH:mm", Locale.getDefault()) }
    val lastPing = dateFormat.format(Date(member.lastCheckedInAt))

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                // Avatar with Relationship Initials
                Box(
                    modifier = Modifier
                        .size(46.dp)
                        .clip(CircleShape)
                        .background(statusColor.copy(alpha = 0.2f)),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = member.name.take(2).uppercase(),
                        fontWeight = FontWeight.Black,
                        color = statusColor,
                        fontSize = 15.sp
                    )
                }

                Spacer(modifier = Modifier.width(12.dp))

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = member.name,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Surface(
                            color = Color(0xFF1E293B),
                            shape = RoundedCornerShape(4.dp)
                        ) {
                            Text(
                                text = member.relationship,
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp)
                            )
                        }
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = member.phoneNumber,
                            fontSize = 11.5.sp,
                            color = Color(0xFF64748B),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                // Safety Status Pill
                Surface(
                    color = statusColor.copy(alpha = 0.15f),
                    shape = RoundedCornerShape(8.dp),
                    border = BorderStroke(1.dp, statusColor.copy(alpha = 0.35f))
                ) {
                    Text(
                        text = member.status.replace("_", " "),
                        style = MaterialTheme.typography.labelSmall,
                        color = statusColor,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 10.5.sp,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Location & Actual Battery Row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0xFF0B1320), RoundedCornerShape(10.dp))
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Default.LocationOn, contentDescription = null, tint = Color(0xFF38BDF8), modifier = Modifier.size(15.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(
                        text = member.lastLocationName,
                        fontSize = 11.5.sp,
                        color = Color(0xFFCBD5E1),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                // Actual Battery percentage from Mesh / Telemetry
                if (member.batteryPercent != null) {
                    val batt = member.batteryPercent
                    val battColor = if (batt <= 15) Color(0xFFEF4444) else if (batt <= 40) Color(0xFFF59E0B) else Color(0xFF10B981)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.BatteryFull, contentDescription = null, tint = battColor, modifier = Modifier.size(15.dp))
                        Spacer(modifier = Modifier.width(3.dp))
                        Text(
                            text = "$batt%",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = battColor
                        )
                    }
                } else {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.BatteryUnknown, contentDescription = null, tint = Color(0xFF64748B), modifier = Modifier.size(15.dp))
                        Spacer(modifier = Modifier.width(3.dp))
                        Text(
                            text = "Awaiting Sync",
                            fontSize = 10.sp,
                            color = Color(0xFF64748B)
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = if (member.lastCheckedInAt > 0) lastPing else familyLabel(com.pransetu.app.R.string.no_check),
                fontSize = 10.5.sp,
                color = Color(0xFF64748B)
            )

            Spacer(modifier = Modifier.height(10.dp))

            // Quick Actions: Call, SMS, Status Override, Delete
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                // Direct Phone Call
                OutlinedButton(
                    onClick = onCall,
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, Color(0xFF0284C7).copy(alpha = 0.5f)),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF38BDF8)),
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                ) {
                    Icon(Icons.Default.Phone, contentDescription = null, modifier = Modifier.size(14.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Call", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }

                // Check-in SMS Ping
                OutlinedButton(
                    onClick = onSendCheckInSms,
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, Color(0xFF10B981).copy(alpha = 0.5f)),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF34D399)),
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                ) {
                    Icon(Icons.Default.Send, contentDescription = null, modifier = Modifier.size(14.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Ask Status", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }

                // Status Override (Safe)
                IconButton(
                    onClick = { onStatusChange(FamilySafetyStatus.SAFE) },
                    modifier = Modifier
                        .size(36.dp)
                        .background(Color(0xFF10B981).copy(alpha = 0.15f), CircleShape)
                ) {
                    Icon(Icons.Default.Check, contentDescription = "Mark Safe", tint = Color(0xFF10B981), modifier = Modifier.size(16.dp))
                }

                // Delete member
                IconButton(
                    onClick = onDelete,
                    modifier = Modifier
                        .size(36.dp)
                        .background(Color(0xFFEF4444).copy(alpha = 0.15f), CircleShape)
                ) {
                    Icon(Icons.Default.DeleteOutline, contentDescription = "Remove", tint = Color(0xFFEF4444), modifier = Modifier.size(16.dp))
                }
            }
        }
    }
}

// -----------------------------------------------------------------------------
// EMPTY STATE (WHEN NO FAMILY MEMBERS ADDED YET)
// -----------------------------------------------------------------------------

@Composable
private fun EmptyFamilyCircleCard(onAddClick: () -> Unit) {
    Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp)) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(familyLabel(com.pransetu.app.R.string.family_empty), style = MaterialTheme.typography.bodyLarge)
            OutlinedButton(onClick = onAddClick) { Text(familyLabel(com.pransetu.app.R.string.family_add)) }
        }
    }
}

@Composable
private fun AddFamilyMemberDialog(onDismiss: () -> Unit, onAdd: (String, String, String) -> Unit) {
    var name by remember { mutableStateOf("") }
    var relationship by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    val normalized = phone.filterNot { it.isWhitespace() || it == '-' }
    val valid = normalized.matches(Regex("[+]?[0-9]{7,15}"))
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(familyLabel(com.pransetu.app.R.string.family_add)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(name, { name = it }, singleLine = true,
                    label = { Text(familyLabel(com.pransetu.app.R.string.profile_name)) })
                OutlinedTextField(relationship, { relationship = it }, singleLine = true,
                    label = { Text(familyLabel(com.pransetu.app.R.string.family_relation)) })
                OutlinedTextField(phone, { phone = it }, singleLine = true,
                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
                        keyboardType = androidx.compose.ui.text.input.KeyboardType.Phone),
                    label = { Text(familyLabel(com.pransetu.app.R.string.profile_phone)) })
            }
        },
        confirmButton = {
            Button(enabled = name.isNotBlank() && valid, onClick = {
                onAdd(name.trim(), relationship.trim(), normalized)
            }) { Text(familyLabel(com.pransetu.app.R.string.btn_save)) }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text(familyLabel(com.pransetu.app.R.string.btn_cancel)) }
        })
}

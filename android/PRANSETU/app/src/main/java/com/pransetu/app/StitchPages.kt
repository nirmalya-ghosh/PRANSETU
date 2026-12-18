package com.pransetu.app

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource as label
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.pransetu.app.feature.home.*
import kotlinx.coroutines.*

import com.pransetu.app.core.ui.components.PransetuTopAppBar
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import android.Manifest.permission.*
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import java.util.Date
import java.text.DateFormat

import android.content.Intent
import android.net.Uri
import android.speech.RecognizerIntent
import com.pransetu.app.feature.family.FamilyCircleViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect

@Composable
internal fun WelcomeCard() {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
        Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(Icons.Default.HealthAndSafety,null,Modifier.size(48.dp).welcomeReveal(), tint = MaterialTheme.colorScheme.primary)
            Text("PRANSETU", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Black)
            Text(label(R.string.onboarding_welcome_desc))
            listOf(Icons.Default.Sos to R.string.ps_hold, Icons.Default.Hub to R.string.ps_mesh,
                Icons.Default.VerifiedUser to R.string.check_safe).forEach { (icon,text) ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(icon,null,Modifier.size(24.dp))
                    Spacer(Modifier.width(12.dp))
                    Text(label(text),fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@Composable
internal fun PermissionCards(showHeading:Boolean=true) {
    val context = LocalContext.current
    val permissions = buildList {
        add(R.string.sp_location to arrayOf(ACCESS_COARSE_LOCATION, ACCESS_FINE_LOCATION))
        if (Build.VERSION.SDK_INT >= 31) add(R.string.ps_mesh to buildList {
            add(BLUETOOTH_SCAN); add(BLUETOOTH_ADVERTISE); add(BLUETOOTH_CONNECT)
            if (Build.VERSION.SDK_INT >= 33) add(NEARBY_WIFI_DEVICES)
        }.toTypedArray())
        if (Build.VERSION.SDK_INT >= 33) add(R.string.ps_inbox to arrayOf(POST_NOTIFICATIONS))
        add(R.string.home_voice_sos to arrayOf(RECORD_AUDIO))
    }
    var revision by remember { mutableIntStateOf(0) }
    val app = platform()
    val grant = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        revision++
        app.locationProvider.startContinuousTracking()
    }
    LifecycleResumeEffect(Unit) {
        revision++
        onPauseOrDispose {}
    }
    if(showHeading) Text(label(R.string.sp_access),style=MaterialTheme.typography.headlineSmall,fontWeight=FontWeight.Bold)
    Text(label(R.string.sp_optional))
    key(revision) {
        permissions.forEach { (title, names) ->
            val granted = names.all { context.checkSelfPermission(it) == android.content.pm.PackageManager.PERMISSION_GRANTED }
            OutlinedCard(Modifier.fillMaxWidth()) {
                Row(Modifier.padding(16.dp),verticalAlignment=Alignment.CenterVertically) {
                    Icon(if (granted) Icons.Default.CheckCircle else Icons.Default.Shield,null,
                        tint = if (granted) Color(0xff087755) else MaterialTheme.colorScheme.primary)
                    Text(label(title),Modifier.weight(1f).padding(horizontal=10.dp),fontWeight=FontWeight.Bold)
                    if (granted) Text(label(R.string.sp_granted))
                    else TextButton({ grant.launch(names) }) { Text(label(R.string.sp_allow)) }
                }
            }
        }
    }
    TextButton(onClick = {
        context.startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.parse("package:" + context.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }) { Text(label(R.string.sp_settings)) }
}

@Composable
private fun FreshLocation() {
    val app = platform()
    val fix by app.locationProvider.liveLocationFlow.collectAsStateWithLifecycle()
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { now = System.currentTimeMillis(); delay(1000) } }
    val current = fix?.takeIf { now - it.timestamp in 0L..30000L }
    Card(colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.primaryContainer)) {
        Row(Modifier.fillMaxWidth().padding(18.dp),verticalAlignment=Alignment.CenterVertically) {
            Icon(Icons.Default.MyLocation,null,tint=MaterialTheme.colorScheme.primary)
            Column(Modifier.weight(1f).padding(start=12.dp)) {
                Text(label(R.string.ps_location),fontWeight=FontWeight.Bold)
                Text(current?.let { "%.5f°, %.5f°  ±%.0f m".format(it.latitude,it.longitude,it.accuracyMeters) }
                    ?: label(R.string.ps_missing))
            }
        }
    }
}

@Composable
internal fun CheckInPage(vm: FamilyCircleViewModel, back: () -> Unit) {
    val context = LocalContext.current
    val members by vm.members.collectAsStateWithLifecycle()
    val self = members.firstOrNull { it.isSelf }
    var coordinates by rememberSaveable { mutableStateOf(false) }
    val recorded = self?.takeIf { it.status=="SAFE" && it.lastCheckedInAt>0 }
    val missing = label(R.string.sp_no_app)
    fun launch(intent: Intent) {
        runCatching { context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            .onFailure { android.widget.Toast.makeText(context,missing,android.widget.Toast.LENGTH_SHORT).show() }
    }
    ToolsPage(R.string.check_safe,back) {
        FreshLocation()
        Text(label(R.string.check_help))
        Button({ vm.markSelfSafe() }, enabled=self!=null,modifier=Modifier.fillMaxWidth(),
            colors=ButtonDefaults.buttonColors(containerColor=Color(0xff087755))) {
            Icon(Icons.Default.VerifiedUser,null)
            Text(label(R.string.check_safe),Modifier.padding(10.dp))
        }
        if (recorded!=null) {
            val date = DateFormat.getDateTimeInstance().format(Date(recorded.lastCheckedInAt))
            Text(label(R.string.check_saved) + " · " + date,fontWeight=FontWeight.Bold)
            val hasFix = recorded.lastLocationLat!=null && recorded.lastLocationLon!=null
            if (hasFix) {
                Row(verticalAlignment=Alignment.CenterVertically) {
                    Checkbox(coordinates,{coordinates=it})
                    Text(label(R.string.sp_include) + " · " + recorded.lastLocationName)
                }
            }
            val message = label(R.string.check_safe) + " · " + date +
                if (coordinates && hasFix) " https://maps.google.com/?q=${recorded.lastLocationLat},${recorded.lastLocationLon}" else ""
            OutlinedButton({
                launch(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_TEXT,message),null))
            },Modifier.fillMaxWidth()) { Text(label(R.string.share_check)) }
            members.filterNot { it.isSelf }.forEach { member ->
                OutlinedCard(onClick={
                    launch(Intent(Intent.ACTION_SENDTO,Uri.fromParts("smsto",member.phoneNumber,null))
                        .putExtra("sms_body",message))
                }) {
                    Row(Modifier.fillMaxWidth().padding(16.dp)) {
                        Text(member.name,Modifier.weight(1f))
                        Icon(Icons.Default.Sms,label(R.string.share_check))
                    }
                }
            }
        } else Text(label(R.string.no_check))
    }
}

@Composable
private fun PeopleCounter(title:Int, count:Int, min:Int, max:Int, change:(Int)->Unit) {
    Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
        Text(label(title),Modifier.weight(1f),fontWeight=FontWeight.Medium)
        IconButton({change(count-1)}, enabled=count>min) { Icon(Icons.Default.Remove,"− " + label(title)) }
        Text(count.toString(),Modifier.numberFeedback(count),style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
        IconButton({change(count+1)}, enabled=count<max) { Icon(Icons.Default.Add,"+ " + label(title)) }
    }
}

@Composable
internal fun DispatchPage(mode:String,language:String,submit:(HomeIntent.OnSosClicked)->Unit,back:()->Unit) {
    val group = mode=="group_sos"
    val voice = mode=="voice_sos"
    val title = if(group) R.string.group_sos else if(voice) R.string.home_voice_sos else R.string.text_sos
    var people by rememberSaveable { mutableIntStateOf(if(group) 2 else 1) }
    var injured by rememberSaveable { mutableIntStateOf(0) }
    var urgent by rememberSaveable { mutableIntStateOf(0) }
    var category by rememberSaveable { mutableIntStateOf(-1) }
    var medical by rememberSaveable { mutableStateOf(false) }
    var note by rememberSaveable { mutableStateOf("") }
    var landmark by rememberSaveable { mutableStateOf("") }
    var contact by rememberSaveable { mutableStateOf("") }
    var confirm by rememberSaveable { mutableStateOf(false) }
    val categories=listOf(R.string.sp_flood,R.string.sp_health,R.string.sp_fire)
    val kind=categories.getOrNull(category)?.let { label(it) }
    val body=listOfNotNull(kind, note.trim().takeIf { it.isNotBlank() },
        if(group) label(R.string.sp_injured)+" · "+injured+" / "+people else null,
        if(group) label(R.string.sp_priority)+" · "+urgent+" / "+people else null,
        landmark.trim().takeIf { it.isNotEmpty() }, contact.trim().takeIf { it.isNotEmpty() }).joinToString("\n")
    val needsMedical = medical || injured>0 || category==1
    val mic = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.let {
            note=(note+" "+it).trim().take(1000)
        }
    }
    val ctx=LocalContext.current
    val problem=label(R.string.sp_no_app)
    ToolsPage(title,back) {
        FreshLocation()
        if(group) {
            OutlinedCard {
                Column(Modifier.padding(12.dp)) {
                    PeopleCounter(R.string.group_count,people,2,999) {
                        people=it
                        injured=injured.coerceAtMost(it)
                        urgent=urgent.coerceAtMost(it)
                    }
                    PeopleCounter(R.string.sp_injured,injured,0,people) { injured=it }
                    PeopleCounter(R.string.sp_priority,urgent,0,people) { urgent=it }
                }
            }
        }
        if(voice) {
            VoiceNote()
            Text(label(R.string.sp_speech))
            FilledIconButton(onClick={
                runCatching {
                    mic.launch(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE,language+"-IN"))
                }.onFailure { android.widget.Toast.makeText(ctx,problem,android.widget.Toast.LENGTH_LONG).show() }
            },modifier=Modifier.size(86.dp).align(Alignment.CenterHorizontally)) {
                Icon(Icons.Default.Mic,label(R.string.home_voice_sos),Modifier.size(36.dp))
            }
        } else {
            Text(label(R.string.sp_category),fontWeight=FontWeight.Bold)
            Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                categories.forEachIndexed { i,id ->
                    FilterChip(category==i,{category=if(category==i) -1 else i},{Text(label(id))})
                }
            }
            if (!group) {
                Text(label(R.string.sp_quick),fontWeight=FontWeight.Bold)
                listOf(R.string.sp_trapped,R.string.sp_evacuate,R.string.sp_hurt).forEach { id ->
                    val phrase=label(id)
                    OutlinedButton(onClick={
                        if (phrase !in note) note=(note+" "+phrase).trim().take(1000)
                        if (id==R.string.sp_hurt) medical=true
                    },modifier=Modifier.fillMaxWidth()) { Text(phrase) }
                }
            }
        }
        OutlinedTextField(note,{note=it.take(1000)},modifier=Modifier.fillMaxWidth(),minLines=3,
            label={ Text(label(if(voice) R.string.sp_transcript else R.string.sos_landmark)) })
        if (group) {
            OutlinedTextField(landmark,{landmark=it.take(160)},modifier=Modifier.fillMaxWidth(),
                label={ Text(label(R.string.sp_landmark)) })
            OutlinedTextField(contact,{contact=it.take(80)},modifier=Modifier.fillMaxWidth(),
                label={ Text(label(R.string.sp_coordinator)) })
        }
        Row(verticalAlignment=Alignment.CenterVertically) {
            Checkbox(needsMedical,{medical=it},enabled=injured==0 && category!=1)
            Text(label(R.string.ps_medical))
        }
        Text(label(R.string.distress_details),style=MaterialTheme.typography.bodySmall)
        Button({confirm=true},enabled=body.isNotBlank(),modifier=Modifier.fillMaxWidth(),
            colors=ButtonDefaults.buttonColors(containerColor=Color(0xffba2030))) {
            Text(label(if(group) R.string.group_send else R.string.send_distress),Modifier.padding(8.dp))
        }
    }
    if(confirm) AlertDialog(onDismissRequest={confirm=false},
        title={Text(label(R.string.confirm_distress))},
        text={Column(Modifier.verticalScroll(rememberScrollState())) {
            Text(body)
            if(needsMedical) Text(label(R.string.ps_medical),fontWeight=FontWeight.Bold)
            Text(label(R.string.distress_details))
        }},
        dismissButton={TextButton({confirm=false}) {Text(label(R.string.btn_cancel))}},
        confirmButton={Button({
            confirm=false
            submit(HomeIntent.OnSosClicked(message=body,rawText=body,peopleCount=people,medical=needsMedical))
            back()
        }) {Text(label(R.string.send_distress))}})
}

internal object DisplayPreferences {
    var contrast by mutableStateOf(false)
    var confirmHold by mutableStateOf(false)
    fun read(context: android.content.Context) {
        val store=context.getSharedPreferences("display",0)
        contrast=store.getBoolean("contrast",false)
        confirmHold=store.getBoolean("confirmHold",false)
    }
}

@Composable
internal fun AccessOptions() {
    val context = LocalContext.current
    val store=remember { context.getSharedPreferences("display",0) }
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(horizontal=16.dp,vertical=8.dp)) {
            listOf(R.string.sp_tap to DisplayPreferences.confirmHold,
                R.string.sp_contrast to DisplayPreferences.contrast).forEach { (title,checked) ->
                Row(verticalAlignment=Alignment.CenterVertically) {
                    Text(label(title),Modifier.weight(1f))
                    Switch(checked,{ value ->
                        val key=if(title==R.string.sp_tap) "confirmHold" else "contrast"
                        store.edit().putBoolean(key,value).apply()
                        DisplayPreferences.read(context)
                    })
                }
            }
        }
    }
}

@Suppress("DEPRECATION")
@Composable
private fun VoiceNote() {
    val context=LocalContext.current
    val file=remember { java.io.File(context.cacheDir,"private-note-"+java.util.UUID.randomUUID()+".m4a") }
    var recorder by remember { mutableStateOf<android.media.MediaRecorder?>(null) }
    var player by remember { mutableStateOf<android.media.MediaPlayer?>(null) }
    var elapsed by remember { mutableIntStateOf(0) }
    var ready by  remember { mutableStateOf(false) }
    var issue by remember { mutableStateOf(false) }
    fun stop() {
        recorder?.let { r ->
            ready=runCatching { r.stop() }.isSuccess && file.length()>0
            issue=!ready
            r.release()
            recorder=null
        }
        player?.release()
        player=null
    }
    fun start() {
        issue=false
        elapsed=0
        val r=runCatching {
            if(Build.VERSION.SDK_INT>=31) android.media.MediaRecorder(context) else android.media.MediaRecorder()
        }.getOrNull()
        if(r==null) { issue=true; return }
        try {
            r.setAudioSource(android.media.MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(android.media.MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(android.media.MediaRecorder.AudioEncoder.AAC)
            r.setAudioEncodingBitRate(32000)
            r.setMaxDuration(31000)
            r.setOutputFile(file.absolutePath)
            r.prepare()
            r.start()
            recorder=r
        } catch (_:Exception) { r.release(); issue=true; file.delete() }
    }
    val permission=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        if(it) start() else issue=true
    }
    LifecycleResumeEffect(Unit) {
        onPauseOrDispose { stop() }
    }
    DisposableEffect(Unit) {
        onDispose { stop(); file.delete() }
    }
    LaunchedEffect(recorder) {
        while(recorder!=null && elapsed<30) { delay(1000); elapsed++ }
        if(recorder!=null) stop()
    }
    OutlinedCard {
        Column(Modifier.padding(14.dp)) {
            Text(label(R.string.sp_clip),style=MaterialTheme.typography.bodySmall)
            Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
                Text("00:"+elapsed.toString().padStart(2,'0'),Modifier.weight(1f))
                if(recorder!=null || player!=null) {
                    TextButton({stop()}) {Text(label(R.string.sp_stop))}
                } else if(ready) {
                    TextButton({
                        try {
                            val mp=android.media.MediaPlayer()
                            player=mp
                            mp.setDataSource(file.absolutePath)
                            mp.setOnCompletionListener { stop() }
                            mp.setOnErrorListener { _,_,_ -> stop(); issue=true; true }
                            mp.prepare()
                            mp.start()
                        } catch (_:Exception) { stop(); issue=true }
                    }) {Text(label(R.string.sp_play))}
                    TextButton({file.delete(); ready=false; elapsed=0}) { Text(label(R.string.sp_discard)) }
                } else {
                    TextButton({ permission.launch(RECORD_AUDIO) }) { Text(label(R.string.sp_record)) }
                }
            }
            if(issue) Text(label(R.string.sp_audio_error),color=MaterialTheme.colorScheme.error)
        }
    }
}

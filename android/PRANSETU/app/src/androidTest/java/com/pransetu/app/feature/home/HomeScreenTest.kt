package com.pransetu.app.feature.home

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.room.Room
import androidx.test.platform.app.InstrumentationRegistry
import com.pransetu.app.R
import com.pransetu.app.core.data.local.PransetuDatabase
import com.pransetu.app.core.data.repository.SosCanonicalModel
import com.pransetu.app.core.data.repository.toEntity
import com.pransetu.app.core.data.repository.serverPayload
import com.pransetu.app.core.data.repository.toCanonicalModel
import com.pransetu.app.core.sos.DeliveryState.*
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test

class HomeScreenTest {
    @get:Rule val compose = createComposeRule()
    private val context = InstrumentationRegistry.getInstrumentation().targetContext

    @Test fun refreshPreservesReadUnlessReportChanges() {
        val db = Room.inMemoryDatabaseBuilder(context, PransetuDatabase::class.java).build()
        try {
            val dao = db.alertDao()
            val report = com.pransetu.app.core.data.local.AlertEntity("a", "Test", 1, 1L, "fixture")
            dao.mergeFeed(listOf(report))
            dao.markAllRead()
            dao.mergeFeed(listOf(report.copy(timestamp = 2L)))
            assertTrue(dao.matching(listOf("a")).single().isRead)
            dao.mergeFeed(listOf(report.copy(severity = 3, timestamp = 3L)))
            assertFalse(dao.matching(listOf("a")).single().isRead)
            dao.mergeFeed(listOf(report))
            assertEquals(3, dao.matching(listOf("a")).single().severity)
        } finally { db.close() }
    }

    @Test fun accessibleActionRequestsReview() {
        var reviewed = false
        var sent = false
        compose.setContent { com.pransetu.app.HoldControl({ reviewed = true }, { sent = true }) }
        compose.onNodeWithText("SOS").performClick()
        compose.runOnIdle {
            assertTrue(reviewed)
            assertFalse(sent)
        }
    }

    @Test fun exhaustedRetryPreservesIdAndCannotReopenClosed() {
        val db = Room.inMemoryDatabaseBuilder(context, PransetuDatabase::class.java).build()
        try {
            val dao = db.sosDao()
            val item = SosCanonicalModel(medicalRequired = true).toEntity()
                .copy(deliveryState = FAILED_RETRYING, retryCount = 5)
            dao.insertSos(item)
            assertTrue(dao.getPendingSos(5).isEmpty())
            assertEquals(1, dao.reopenFailed(item.sosId))
            assertEquals(0, dao.reopenFailed(item.sosId))
            assertEquals(item.sosId, dao.getPendingSos(5).single().sosId)
            assertTrue(dao.getPendingSos(5).single().medicalRequired)
            dao.applyRemoteState(item.sosId, CLOSED, 123L)
            assertEquals(0, dao.reopenFailed(item.sosId))
        } finally { db.close() }
    }

    @Test fun cancellationNeverSends() {
        var sent = false
        var dismissed = false
        compose.setContent { ConfirmDistress({ dismissed = true }, { sent = true }) }
        compose.onNodeWithText(context.getString(R.string.btn_cancel)).performClick()
        compose.runOnIdle {
            assertTrue(dismissed)
            assertFalse(sent)
        }
    }

    @Test fun familyProfileDoesNotImplySafety() {
        val db = Room.inMemoryDatabaseBuilder(context, PransetuDatabase::class.java).build()
        try {
            val family = db.familyDao()
            family.insertMember(com.pransetu.app.core.data.local.FamilyMemberEntity(
                id = "self_user", name = "", relationship = "Self", phoneNumber = "",
                lastCheckedInAt = 0, isSelf = true))
            family.setIdentity("ଆଶା", "01234")
            family.updateSelfBattery(42)
            val person = requireNotNull(family.getSelfMember())
            assertEquals("ଆଶା", person.name)
            assertEquals("01234", person.phoneNumber)
            assertEquals("UNKNOWN", person.status)
            assertEquals(0L, person.lastCheckedInAt)
            family.updateSelfStatus("SAFE", "", null, null, 123L)
            assertEquals(123L, family.getSelfMember()?.lastCheckedInAt)
        } finally { db.close() }
    }

    @Test fun transcriptAndLanguageSurviveQueue() {
        val sos = SosCanonicalModel(rawText = "ସାହାଯ୍ୟ", userLanguage = "or", peopleCount = 7,
            audioLocalPath = "/private/voice.m4a", message = "summary")
        val restored = sos.toEntity().toCanonicalModel()
        assertEquals("or", restored.userLanguage)
        val payload = restored.serverPayload()
        assertEquals(sos.rawText, payload.getString("message"))
        assertEquals(7, payload.getInt("peopleCount"))
        assertFalse(payload.has("audioUrl") || payload.has("rawText") || payload.has("audioLocalPath"))
        assertFalse(payload.has("latitude") || payload.has("longitude"))
    }

    @Test fun offlineReopenAndLateRetries() {
        val id = java.util.UUID.randomUUID().toString()
        val file = "test-incident-$id.db"
        fun open() = Room.databaseBuilder(context, PransetuDatabase::class.java, file).build()
        fun withDb(block: (PransetuDatabase) -> Unit) {
            val db = open()
            try { block(db) } finally { db.close() }
        }
        val entity = SosCanonicalModel(sosId = id, peopleCount = 24, userName = "ଆଶା").toEntity().copy(deliveryState = STORED)
        try {
            withDb { db ->
                val dao = db.sosDao()
                dao.insertSos(entity)
                dao.queueStored(id)
                assertEquals(-1L, dao.insertSos(entity.copy(peopleCount = 1)))
            }
            withDb { db ->
                val dao = db.sosDao()
                val saved = dao.getPendingSos(5).single()
                assertEquals(24, saved.peopleCount)
                assertEquals("ଆଶା", saved.userName)
                assertEquals(QUEUED, saved.deliveryState)
                dao.incrementRetry(id, FAILED_RETRYING, 10)
                dao.applyRemoteState(id, SERVER_RECEIVED, 20)
                dao.applyRemoteState(id, ACKNOWLEDGED, 30)
                dao.applyRemoteState(id, DISPATCHED, 40)
                dao.applyRemoteState(id, SERVER_RECEIVED, 50)
                assertEquals(DISPATCHED, dao.getSosById(id)?.deliveryState)
                dao.applyRemoteState(id, CLOSED, 60)
                dao.applyRemoteState(id, ACKNOWLEDGED, 70)
                dao.incrementRetry(id, FAILED_RETRYING, 80)
                assertEquals(CLOSED, dao.getSosById(id)?.deliveryState)
                assertEquals(30L, dao.getSosById(id)?.acknowledgedAt)
                assertTrue(dao.getPendingSos(5).isEmpty())
            }
        } finally {
            context.deleteDatabase(file)
        }
    }
}

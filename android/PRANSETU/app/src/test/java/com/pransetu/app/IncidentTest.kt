package com.pransetu.app

import com.pransetu.app.core.sos.DeliveryState
import com.pransetu.app.core.data.repository.*
import org.junit.Assert.*
import org.junit.Test

class IncidentTest {
    @Test fun receiptRequiresServerState() {
        assertEquals(listOf("SERVER_RECEIVED", "ACKNOWLEDGED", "DISPATCHED", "CLOSED"),
            DeliveryState.entries.filter { it.serverReceived }.map { it.name })
        assertFalse(DeliveryState.FAILED_RETRYING.terminal)
        assertTrue(DeliveryState.EXPIRED.terminal)
    }

    @Test fun groupSurvivesOfflineStorage() {
        val original = SosCanonicalModel(peopleCount = 24, userName = "ଆଶା", userPhone = "01234", rawText = "ସାହାଯ୍ୟ")
        val restored = original.toEntity().toCanonicalModel()
        assertEquals(original.sosId, restored.sosId)
        assertEquals(24, restored.peopleCount)
        assertEquals(original.userName, restored.userName)
        assertEquals(original.userPhone, restored.userPhone)
        assertEquals(original.rawText, restored.rawText)
    }
}

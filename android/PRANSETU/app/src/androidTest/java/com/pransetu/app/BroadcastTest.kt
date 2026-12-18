package com.pransetu.app

import com.pransetu.app.core.network.broadcastId
import com.pransetu.app.core.network.broadcastSeverity
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class BroadcastTest {
    @Test fun dualChannelIdentity() {
        val event = JSONObject().put("event_id", "row")
        assertEquals("row", broadcastId(event))
        event.put("payload", JSONObject().put("broadcast_id", "campaign"))
        assertEquals("campaign", broadcastId(event))
    }

    @Test fun watchDoesNotBecomeCritical() {
        for ((level, code) in mapOf("RED_CRITICAL" to 5, "ORANGE_WARNING" to 4, "YELLOW_WATCH" to 3)) {
            assertEquals(code, broadcastSeverity(JSONObject().put("severity", level)))
        }
    }
}

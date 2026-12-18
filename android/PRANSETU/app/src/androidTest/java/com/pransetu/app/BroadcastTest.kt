package com.pransetu.app

import com.pransetu.app.core.network.broadcastId
import com.pransetu.app.core.network.broadcastSeverity
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class BroadcastTest {
    @Test fun onlyFreshWeatherWarningsAreAudible() {
        val row = JSONObject().put("id","id").put("message","test").put("issued_ms",1000L).put("severity",4)
        assertEquals(null, com.pransetu.app.core.network.weatherWarning(row, 2000))
        row.put("category","WEATHER")
        assertEquals(true, com.pransetu.app.core.network.weatherWarning(row, 2000)?.weatherWarning)
        assertEquals(null, com.pransetu.app.core.network.weatherWarning(row, 62000))
        row.put("severity",3)
        assertEquals(null, com.pransetu.app.core.network.weatherWarning(row, 2000))
    }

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

package com.pransetu.app

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import com.pransetu.app.feature.home.HomeIntent
import org.junit.Assert.*
import com.pransetu.app.core.data.local.forDisplay
import org.junit.Rule
import org.junit.Test

class StitchTest {
    @get:Rule val compose = createComposeRule()
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private fun text(id:Int)=compose.onNodeWithText(context.getString(id))
    private var sent:HomeIntent.OnSosClicked?=null
    private fun form(mode:String) {
        compose.setContent { DispatchPage(mode,"en",{sent=it},{}) }
    }
    @Test fun cachedObservationsDoNotTriggerEvacuation() {
        val old=com.pransetu.app.core.data.local.AlertEntity("live_wx_old","STORM SURGE",3,1L,"Open-Meteo",
            actionInstruction="test")
        val safe=old.forDisplay()
        assertEquals(0,safe.severity)
        assertNull(safe.actionInstruction)
        assertEquals(0.0,safe.impactRadiusKm,0.0)
        assertEquals(3,old.copy(alertId="eoc-real").forDisplay().severity)
    }
    @Test fun medicalTemplateRequiresReviewAndCancelSendsNothing() {
        form("text_sos")
        text(R.string.send_distress).assertIsNotEnabled()
        text(R.string.sp_hurt).performScrollTo().performClick()
        text(R.string.send_distress).performScrollTo().performClick()
        text(R.string.confirm_distress).assertExists()
        text(R.string.btn_cancel).performClick()
        compose.runOnIdle { assertNull(sent) }
    }
    @Test fun groupCountsReachOnlyConfirmedCallback() {
        form("group_sos")
        for (id in listOf(R.string.group_count,R.string.sp_injured,R.string.sp_priority)) {
            compose.onNodeWithContentDescription("+ "+context.getString(id)).performScrollTo().performClick()
        }
        text(R.string.group_send).performScrollTo().performClick()
        compose.runOnIdle { assertNull(sent) }
        text(R.string.send_distress).performClick()
        compose.runOnIdle {
            assertEquals(3,sent?.peopleCount)
            assertEquals(true,sent?.medical)
            assertTrue(sent?.message?.contains("1 / 3")==true)
        }
    }
    @Test fun voiceFallbackCanEditAndReviewWithoutMicrophone() {
        form("voice_sos")
        compose.onNode(hasSetTextAction()).performScrollTo().performTextInput("Test draft")
        text(R.string.send_distress).performScrollTo().performClick()
        text(R.string.confirm_distress).assertExists()
        compose.runOnIdle { assertNull(sent) }
    }
    @Test fun essentialPermissionsCanBeReviewedWithoutGranting() {
        compose.setContent { ToolsPage(R.string.sp_intro,{}) { PermissionCards() } }
        text(R.string.sp_location).assertExists()
        text(R.string.sp_settings).performScrollTo().assertIsDisplayed()
    }
}

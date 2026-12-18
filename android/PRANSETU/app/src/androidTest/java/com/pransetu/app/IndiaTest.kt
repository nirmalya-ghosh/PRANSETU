package com.pransetu.app
import org.junit.Test
import org.junit.Assert.*
import com.pransetu.app.core.network.regionalWarning
import org.json.JSONObject

class IndiaTest {
    @Test fun boundaries() {
        val ctx=androidx.test.platform.app.InstrumentationRegistry.getInstrumentation().targetContext
        val states=India.list(ctx).groupBy{it.state}
        assertEquals(36,states.size)
        for((state,rows) in states) assertTrue(state,rows.any { India.locate(ctx,it.lat,it.lon,5f)==it })
        assertEquals("D704",India.locate(ctx,23.52,87.31,10f)?.code)
        assertEquals("S27",India.locate(ctx,19.076,72.8777,10f)?.state)
        assertNull(India.locate(ctx,23.52,87.31,2000f))
        assertNull(India.locate(ctx,0.0,0.0,5f))
    }
    @Test fun warnings(){
        val row=JSONObject().put("district_code","D704").put("source_id","a").put("source_url","https://mausam.imd.gov.in/")
            .put("issued_ms",1).put("expires_ms",10).put("severity",4).put("hazard","storm")
            .put("message","test").put("cancelled",false).put("id","test")
        fun allowed()=regionalWarning(row,"D704",5)!=null
        for(i in 0..8){ row.put("severe_days",i); assertEquals(i in 5..7,allowed()) }
        row.put("hazard","cyclone").put("severe_days",1)
        assertTrue(allowed())
        assertNull(regionalWarning(row,"D518",5))
        assertNull(regionalWarning(row,"D704",10))
        row.put("cancelled",true)
        assertFalse(allowed())
    }
}

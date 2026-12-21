const fs=require('fs'), {chromium}=require('playwright-core')
const png=require('pngjs').PNG, qr=require('jsqr')
const assert=require('assert/strict')
const expected='https://github.com/nirmalya-ghosh/PRANSETU/releases/latest/download/PRANSETU-latest.apk'
const decode=bytes=>{let p=png.sync.read(bytes);return qr(p.data,p.width,p.height)?.data}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try {
 const page=await browser.newPage()
 const base='https://pransetu-command.vercel.app'
 for(const name of ['pransetu-latest-qr.png','pransetu-1.1.0.png','pransetu-1.2.0.png']){
   const resp=await page.request.get(base+'/assets/'+name)
   assert.equal(decode(await resp.body()),expected)
   console.log('Verified QR '+name)
 }
 const r=await page.request.get(base+'/assets/apk-manifest.json')
 const m=await r.json()
 assert.equal(m.downloadUrl,expected)
 console.log('live manifest',m.versionName,m.sha256)
 for(const width of [390,1440]){
   await page.setViewportSize({width,height:900})
   await page.goto(base,{waitUntil:'domcontentloaded'})
   const image=page.locator('img[src="/assets/pransetu-latest-qr.png"]').first()
   await image.waitFor({state:'visible',timeout:10000})
   await image.scrollIntoViewIfNeeded()
   await page.waitForTimeout(800)
   const capture=await image.screenshot()
   assert.equal(decode(capture),expected)
   assert(await page.locator('a[href="'+expected+'"]').count()>=1)
   assert((await page.locator('body').innerText()).includes(m.versionName))
   console.log('Verified rendered QR and link',width)
 }
 }finally{await browser.close()}
})()

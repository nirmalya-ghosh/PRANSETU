import test from 'node:test'
import assert from 'node:assert/strict'
import { withFix } from '../src/services/verifiedFix.ts'
const now = Date.now()
const s = {id:'case',userPhone:'+910000000001',status:'Pending'}
const fix = {incident_id:s.id,phone_number:s.userPhone,latitude:20.3,longitude:85.5,accuracy_m:12,fixed_at:new Date(now-1000).toISOString()}
test('fresh matching device fix overlays the original incident without mutating it',()=>{
  const result=withFix(s,fix,now)
  assert.equal(result.accuracyM,12)
  assert.equal(result.lat,20.3)
  assert.equal(s.lat,undefined)
})
test('cross-account, invalid, late, future and unrelated fixes never replace a pin',()=>{
 for(const override of [{phone_number:'other'},{incident_id:'other'},{latitude:91},{latitude:0,longitude:0},{accuracy_m:0},{fixed_at:new Date(now-46000).toISOString()},{fixed_at:new Date(now+6000).toISOString()}]){
  assert.equal(withFix(s,{...fix,...override},now),s)
 }
})
test('closed, practice and newer reports are preserved',()=>{
 for(const override of [{status:'Resolved'},{isSimulated:true},{locationTimestamp:new Date(now).toISOString()}]){
  const other={...s,...override}
  assert.equal(withFix(other,fix,now),other)
 }
})

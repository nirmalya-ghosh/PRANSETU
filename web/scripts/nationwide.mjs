// Disposable PostGIS database only. No external dispatch or network clients.
import {PGlite} from '@electric-sql/pglite'
import {postgis} from '@electric-sql/pglite-postgis'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
const [web,regions]=process.argv.slice(2)
const db=new PGlite({extensions:{postgis}})
const sql=async text=>db.exec(text)
const query=async(text,args=[])=>(await db.query(text,args)).rows
const operator=randomUUID()
try{
 await sql(`create extension postgis;
 create role anon; create role authenticated;create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.jwt() returns jsonb language sql as $$select current_setting('request.jwt.claims',true)::jsonb$$;
 create function auth.uid() returns uuid language sql as $$select (auth.jwt()->>'sub')::uuid$$;
 grant usage on schema auth to anon,authenticated;
 create publication supabase_realtime;
 create function auth.role() returns text language sql as $$select current_user::text$$;`)
 await sql(readFileSync(web+'/../backend/schema.sql','utf8'))
 const dir=web+'/supabase/migrations/'
 for(const f of readdirSync(dir).filter(x=>x.endsWith('.sql')).sort())await sql(readFileSync(dir+f,'utf8'))
 console.log('Applied migrations')
 const catalog=JSON.parse(readFileSync(web+'/src/india.json','utf8'))
 const sample=new Set([...new Map(catalog.map(d=>[d.state,d.code])).values(),'D704','D482','D483'])
 for(const line of readFileSync(regions,'utf8').split('\n')){
   const code=line.match(/values[(]'([SD][0-9]+)'/)?.[1]
   if(code&&(code.startsWith('S')||sample.has(code)))await sql(line)
 }
 console.log('Boundaries loaded')
 await query('insert into auth.users values($1)',[operator])
 async function role(name,region){
   await sql('reset role;delete from operator_regions;')
   if(region)await query('insert into operator_regions values ($1,$2)',[operator,region])
   await query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:operator,app_metadata:{pransetu_role:name}})])
   await sql('set role authenticated')
 }
 async function send(latitude,longitude,accuracy=10){
   const sosId=randomUUID()
   const payload={sosId,latitude,longitude,locationAccuracy:accuracy,severityCode:4,peopleCount:1,ttl:32,locationTimestamp:1000,createdAt:1100,hopCount:3,medicalRequired:false,message:'ISOLATED TEST'}
   return (await query('select * from submit_incident($1)',[payload]))[0]
 }
 await sql(`insert into regions values('TEST-LOCAL','S19','D704','D704','TEST ONLY','authority',
 st_multi(st_setsrid(st_makeenvelope(87.30,23.51,87.32,23.53),4326)),'test','test');
 insert into response_endpoints(region_code,hazard,organization,endpoint_url,authorization_ref,verified_until,enabled)
 values('TEST-LOCAL','rescue','TEST ONLY','https://example.invalid/','TEST',now()+interval '1 hour',true);`)
 await sql('set role anon')
 for(const [id,home] of [['TEST-Durgapur','D704'],['TEST-Mumbai','D483']]){
   await query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,iss:'https://securetoken.google.com/pransetu-f4a23',aud:'pransetu-f4a23',firebase:{sign_in_provider:'phone'},phone_number:id==='TEST-Durgapur'?'+910000000001':'+910000000002'})])
   await query("select sync_regional_profile($1,'en',$2,null)",[id,home])
 }
 await sql("reset role")
 assert.deepEqual(await query('select id,home_code from citizen_presence order by id'),[{id:'TEST-Durgapur',home_code:'D704'},{id:'TEST-Mumbai',home_code:'D483'}])
 await sql("set role anon")
 const wb=await send(23.52,87.31)
 assert.equal(wb.district_code,'D704')
 assert.equal((await send(19.076,72.8777)).state_code,'S27')
 assert.equal((await send(null,null)).state_code,null)
 assert.equal((await send(23.52,87.31,1200)).state_code,null)
 await assert.rejects(query('select * from sos_events'))
 for(const region of ['S19','D704','TEST-LOCAL','S27','S21',null]){
   await role('EOC_OPERATOR',region)
   const rows=await query('select * from sos_events where "sosId"=$1',[wb.sosId])
   if(region==='TEST-LOCAL'){
     assert.equal(rows[0].authority_code,'TEST-LOCAL')
     assert.ok(rows[0].endpoint_id)
     assert.equal(rows[0].hopCount,3)
     assert.equal(rows[0].deliveryState,'SERVER_RECEIVED')
   }
   assert.equal(rows.length,['S19','D704','TEST-LOCAL'].includes(region)?1:0)
 }
 await role('EOC_OPERATOR','S27')
 const ack=()=>query(`update sos_events set "deliveryState"='ACKNOWLEDGED' where "sosId"=$1 returning "deliveryState"`,[wb.sosId])
 assert.equal((await ack()).length,0)
 await role('EOC_OPERATOR','D704')
 assert.equal((await ack()).length,1)
 await sql('reset role')
 assert.equal((await query('select * from routing_audit where incident_id=$1',[wb.sosId])).length,2)
 await sql('set role anon')
 assert.equal((await query('select * from incident_receipt($1)',[wb.sosId]))[0].deliveryState,'ACKNOWLEDGED')
 const warning=(days,hazard)=>query(`insert into regional_warnings(source_id,source_url,district_code,hazard,starts_on,severe_days,severity,message,expires_ms)
 values(case when $1='storm' then 'TEST'||$2::int else 'TEST' end,'https://mausam.imd.gov.in/','D704',$1,(now() at time zone 'Asia/Kolkata')::date,$2,4,'ISOLATED TEST',extract(epoch from now())*1000+300000)`,[hazard,days])
 await role('SUPER_ADMIN')
 await assert.rejects(warning(1,'cyclone'))
 await sql("reset role;insert into verified_bulletins values('TEST','D704','https://mausam.imd.gov.in/','cyclone',(now() at time zone 'Asia/Kolkata')::date,1,4,now()+interval '1 hour',repeat('0',64),'TEST');")
 await sql("insert into verified_bulletins select 'TEST'||n,'D704',source_url,'storm',starts_on,n,severity,valid_until,evidence_digest,reviewed_by from verified_bulletins cross join generate_series(4,7) n;")
 await role('EOC_OPERATOR','D704')
 await assert.rejects(warning(1,'cyclone'))
 await role('SUPER_ADMIN')
 await assert.rejects(warning(4,'storm'))
 for(const days of [5,6,7]) await warning(days,'storm')
 await warning(1,'cyclone')
 await assert.rejects(warning(1,'cyclone'))
 assert.equal((await query('select id from regional_warnings')).length,4)
 await sql('update regional_warnings set cancelled=true')
 assert.equal((await query('select id from regional_warnings')).length,0)
 for(const d of catalog.filter(d=>sample.has(d.code))){
   const r=await send(d.lat,d.lon,1)
   assert.equal(r.district_code,d.code,d.name)
 }
 console.log('PASS district routing, missing and inaccurate GPS, travel, visibility, cyclone, duration, duplicate, withdrawal and 36 state/UT samples')
}catch(e){console.error(e.message,e.detail,e.where,e.stack?.slice(0,400));process.exitCode=1}
finally{await db.close()}

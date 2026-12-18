import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
await db.exec(`create role authenticated; create role anon; create schema auth;
create function auth.jwt() returns jsonb language sql as $$ select current_setting('request.jwt.claims',true)::jsonb $$;
grant usage on schema auth to authenticated, anon;
create publication supabase_realtime;`)
await db.exec(readFileSync(new URL('../supabase/migrations/202612180001_citizen_presence.sql',import.meta.url),'utf8'))
const claims = c => db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(c)])
const identity = sub => claims({iss:'https://securetoken.google.com/pransetu-f4a23',aud:'pransetu-f4a23',sub,
 phone_number:sub==='A'?'+910000000001':'+910000000002',firebase:{sign_in_provider:'phone'}})
const sync = (name,fix=null) => db.query("select sync_citizen($1,'en',$2)",[name,fix])
const rows = async () => (await db.query('select * from citizen_presence order by id')).rows
await db.exec('set role anon')
await claims({})
await assert.rejects(sync('spoof'))
await assert.rejects(rows())
await identity('A')
await sync('First')
await db.exec('set role authenticated')
await identity('B')
await sync('Second')
assert.equal((await rows()).length,0)
await assert.rejects(db.exec("update citizen_presence set full_name='attack'"))
await identity('A')
const fix={incident:'22222222-1111-4444-8888-222222222222',time:Date.now(),lat:21,lon:85,accuracy:10}
await sync('Updated',fix)
await sync('Old',{...fix,time:fix.time-2000})
await assert.rejects(sync('Stale',{...fix,time:fix.time-100000}))
await assert.rejects(sync('Invalid',{...fix,lat:91}))
await claims({app_metadata:{pransetu_role:'EOC_OPERATOR'}})
const data = await rows()
assert.deepEqual(data.map(r=>r.full_name),['Updated','Second'])
assert.equal(data[0].latitude,21)
assert.equal(data[1].latitude,null)
await identity('A')
await sync('Updated')
await claims({app_metadata:{pransetu_role:'EOC_OPERATOR'}})
assert.equal((await rows())[0].latitude,null)
await db.exec('reset role')
await db.exec(readFileSync(new URL('../supabase/migrations/202612180002_weather_warnings.sql',import.meta.url),'utf8'))
await db.exec('set role authenticated')
const weather = "insert into weather_warnings(message,severity) values ('test',4) returning id"
await assert.rejects(db.exec(weather))
await claims({app_metadata:{pransetu_role:'SUPER_ADMIN'}})
await db.exec(weather)
await assert.rejects(db.exec("insert into weather_warnings(message,severity) values ('test',3)"))
await db.exec('set role anon')
await assert.rejects(db.exec(weather))
assert.equal((await db.query('select * from weather_warnings')).rows.length,1)
console.log('PASS: only administrator may insert high severity warnings')
await db.close()
console.log('PASS: anonymous denial, verified ownership, operator access, two accounts, updates, stale/invalid GPS, stop tracking')

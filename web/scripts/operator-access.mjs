import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
const db=new PGlite()
const owner=randomUUID(), applicant=randomUUID(), stranger=randomUUID()
const q=async(sql,params=[])=>(await db.query(sql,params)).rows
const role=async(id,email)=>q("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,email,role:'authenticated'})])
const status=async(ask=false)=>(await q('select command_access($1) as grant_info',[ask]))[0].grant_info
const decide=(action,expected)=>q('select command_decide($1,$2,$3)',[applicant,action,expected])
try {
await db.exec(`create schema auth;create role anon;create role authenticated;
grant usage on schema auth to authenticated,anon;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);
create function auth.jwt() returns jsonb language sql as $$ select current_setting('request.jwt.claims',true)::jsonb $$;
create function auth.uid() returns uuid language sql as $$ select (auth.jwt()->>'sub')::uuid $$;
create table public.sos_events(id int); insert into sos_events values (1);
grant select on sos_events to anon,authenticated;
create policy legacy on sos_events for select using(true);
set pransetu.owner_email='owner@example.invalid';`)
await db.exec(readFileSync(process.argv[2],'utf8'))
await q("insert into auth.users values($1,'owner@example.invalid',now(),null),($2,'applicant@example.invalid',now(),null),($3,'stranger@example.invalid',null,null)",[owner,applicant,stranger])
await db.exec('set role authenticated')
await role(stranger,'owner@example.invalid')
await assert.rejects(status())
await role(stranger,'stranger@example.invalid')
await assert.rejects(status(true))
await role(applicant,'applicant@example.invalid')
assert.equal((await status()).status,'unrequested')
assert.equal((await status(true)).status,'pending')
assert.equal((await q('select * from sos_events')).length,0)
await assert.rejects(q('select * from command_queue()'))
await assert.rejects(decide('approved','pending'))
await role(owner,'owner@example.invalid')
assert.equal((await status()).role,'SUPER_ADMIN')
assert.equal((await q('select * from command_queue()')).length,1)
await decide('denied','pending')
await assert.rejects(decide('approved','pending'))
await decide('approved','denied')
await role(applicant,'applicant@example.invalid')
assert.equal((await status()).role,'EOC_OPERATOR')
assert.equal((await q('select * from sos_events')).length,1)
await assert.rejects(decide('approved','approved'))
await role(owner,'owner@example.invalid')
await decide('revoked','approved')
await role(applicant,'applicant@example.invalid')
assert.equal((await status(true)).status,'revoked')
assert.equal((await q('select * from sos_events')).length,0)
await db.exec('reset role')
assert.equal((await q('select * from pransetu_private.decisions')).length,3)
console.log('PASS owner binding, unverified and forged claims, pending isolation, owner-only decisions, denial, stale update, approval, revocation and audit')
} catch(e){console.error(e.message,e.where);process.exitCode=1} finally{await db.close()}

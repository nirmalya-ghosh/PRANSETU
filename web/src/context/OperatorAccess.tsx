import {useEffect,useState,useRef,useCallback} from 'react'
import {supabase} from '../lib/supabase'
import type {Session} from '@supabase/supabase-js'

type State='checking'|'unrequested'|'pending'|'denied'|'revoked'|'approved'|'offline'
type Grant={status:State,role?:'SUPER_ADMIN'|'EOC_OPERATOR'}
export function useOperatorAccess(){
  const [session,setSession]=useState<Session|null>(null)
  const [grant,setGrant]=useState<Grant>({status:'checking'})
  const [ready,setReady]=useState(false)
  const [attempt,retry]=useState(0)
  const generation=useRef(0)
  useEffect(()=>{
    localStorage.removeItem('pransetu_cached_citizens')
    localStorage.removeItem('access_token')
    let identity:string|undefined
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('pransetu-auth') : null
    const syncFromStorage = () => {
      void supabase.auth.getSession().then(({data}) => {
        const next = data.session
        if (next?.user.id !== identity) {
          identity = next?.user.id
          generation.current++
          setGrant({status:'checking'})
          retry(n=>n+1)
        }
        setSession(next)
        setReady(true)
      })
    }
    const {data}=supabase.auth.onAuthStateChange((event,next)=>{
      if(event==='SIGNED_OUT'||next?.user.id!==identity){
        identity=next?.user.id
        generation.current++
        setGrant({status:'checking'})
        retry(n=>n+1)
      }
      setSession(next)
      setReady(true)
      if (event==='SIGNED_IN' || event==='TOKEN_REFRESHED' || event==='SIGNED_OUT') {
        try { channel?.postMessage({event}) } catch {}
      }
    })
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.includes('auth-token')) syncFromStorage()
    }
    const onBroadcast = () => syncFromStorage()
    window.addEventListener('storage', onStorage)
    channel?.addEventListener('message', onBroadcast)
    return ()=>{
      generation.current++
      window.removeEventListener('storage', onStorage)
      channel?.removeEventListener('message', onBroadcast)
      channel?.close()
      data.subscription.unsubscribe()
    }
  },[])
  const check=useCallback(async(request=false)=>{
    if(!session)return
    const ticket=++generation.current
    try{
      const {data,error}=await supabase.rpc('command_access',{request_access:request})
      if(ticket!==generation.current)return
      if(error||!data)throw Error()
      const result=data as Grant
      if(result.status==='approved'){
        if(result.role!=='SUPER_ADMIN'&&result.role!=='EOC_OPERATOR')throw Error()
        if(session.user.app_metadata.pransetu_role!==result.role){
          const refreshed=await supabase.auth.refreshSession()
          if(ticket!==generation.current)return
          if(refreshed.error||refreshed.data.user?.app_metadata.pransetu_role!==result.role)throw Error()
        }
        if(location.hash.includes('access_token=')||location.hash.includes('error='))history.replaceState(null,'','/')
      }
      if(ticket===generation.current)setGrant(result)
    }catch{if(ticket===generation.current)setGrant({status:'offline'})}
  },[session])
  useEffect(()=>{
    if(!session)return
    const refresh=()=>{void check()}
    refresh()
    const timer=setInterval(refresh,12000)
    window.addEventListener('focus',refresh)
    return ()=>{generation.current++;clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[check,attempt,session])
  const logout=()=>{
    generation.current++
    setSession(null)
    setGrant({status:'checking'})
    history.replaceState(null,'','/')
    void supabase.auth.signOut({scope:'local'})
  }
  return {session,grant,ready,logout,check}
}

const messages:Record<State,string>={
  checking:'Verifying operator access…',
  unrequested:'Email verified. Request permission from the command centre owner to continue.',
  pending:'Waiting for owner approval. Keep this tab open. Your dashboard will open automatically when approved.',
  denied:'Your request was declined. Contact the command centre owner for review.',
  revoked:'Your access has been revoked. Contact the command centre owner for review.',
  approved:'Opening your command centre…',
  offline:'Email session found. The approval service is unavailable. Access remains locked.'
}
// A display reference for matching requests, never a credential.
function reference(id:string){
  return 'PS-'+id.slice(0,8).toUpperCase()
}
export function Waiting({account,email,status,check,logout}:{account:string,email?:string,status:State,check:(request?:boolean)=>Promise<void>,logout:()=>void}){
  const [busy,setBusy]=useState(false)
  return <main className="min-h-dvh bg-[#06142b] grid place-items-center p-5">
    <section className="bg-white rounded-3xl p-8 max-w-md text-slate-900 grid gap-5">
      <strong className="text-blue-700 tracking-widest">PRANSETU</strong>
      <h1 className="text-2xl font-bold">Command centre access</h1>
      <p className="break-all">{email}</p>
      <p role="status">{messages[status]}</p>
      {status==='pending'&&<div className="rounded-xl bg-blue-50 p-4">
        <p className="text-sm">Request reference</p>
        <strong className="font-mono text-xl tracking-wider">{reference(account)}</strong>
        <p className="text-sm">Share this reference with the owner to match your request. Keep your email sign-in link private.</p>
      </div>}
      {status!=='checking'&&<button className="bg-blue-700 rounded-lg text-white py-3" disabled={busy} onClick={async()=>{
        setBusy(true);await check(status==='unrequested');setBusy(false)
      }}>{status==='unrequested'?'Request access':'Check access'}</button>}
      <button onClick={logout}>Sign out</button>
    </section>
  </main>
}

type RequestRow={account:string,email:string,status:'approved'|'pending'|'denied'|'revoked',requested_at:string}
export function OwnerPanel(){
  const dialog=useRef<HTMLDialogElement>(null)
  const [rows,setRows]=useState<RequestRow[]>([])
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const refresh=useCallback(async()=>{
    const {data,error}=await supabase.rpc('command_queue')
    if(error){setRows([]);setNotice('Unable to load access requests.');return}
    setRows(data||[])
  },[])
  useEffect(()=>{void refresh();const timer=setInterval(refresh,15000);return ()=>clearInterval(timer)},[refresh])
  async function decide(row:RequestRow,decision:string){
    if(!confirm(row.email+' — change access to '+decision+'?'))return
    setBusy(true)
    try{
      const {error}=await supabase.rpc('command_decide',{subject:row.account,decision,expected:row.status})
      setNotice(error?'No change confirmed. Review the current status.':'Decision recorded.')
      await refresh()
    }finally{setBusy(false)}
  }
  return <>
    <button className="self-end m-2 bg-blue-700 text-white px-4 py-2 rounded-xl text-sm" onClick={()=>{dialog.current?.showModal();void refresh()}}>
      Operator access · {rows.filter(r=>r.status==='pending').length} pending
    </button>
    <dialog ref={dialog} className="m-auto p-6 rounded-2xl w-full max-w-xl max-h-[85vh] overflow-auto bg-white text-slate-900 backdrop:bg-slate-950/60">
      <div className="flex justify-between gap-4"><h2 className="font-bold text-xl">Operator access</h2><button onClick={()=>dialog.current?.close()}>Close</button></div>
      <p className="text-sm my-3">Approval grants operator access to incident records. Only the owner can manage access.</p>
      <p role="status">{notice}</p>
      {!rows.length&&!notice&&<p>No requests yet.</p>}
      {rows.map(row=><article key={row.account} className="py-4 border-t grid gap-2">
        <strong className="break-all">{row.email}</strong>
        <span className="text-sm">{reference(row.account)} · {row.status} · {new Date(row.requested_at).toLocaleString()}</span>
        <div className="flex gap-3">
          {row.status!=='approved'&&<button className="bg-blue-700 text-white p-2 rounded-md" disabled={busy} onClick={()=>decide(row,'approved')}>Approve</button>}
          {row.status==='pending'&&<button disabled={busy} onClick={()=>decide(row,'denied')}>Decline</button>}
          {row.status==='approved'&&<button className="text-red-700" disabled={busy} onClick={()=>decide(row,'revoked')}>Revoke</button>}
        </div>
      </article>)}
    </dialog>
  </>
}

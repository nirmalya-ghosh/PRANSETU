import {useState,useEffect} from 'react'
import districts from './india.json'
import {useEOC} from './context/EOCContext'
import {supabase} from './lib/supabase'

const states=[...new Map(districts.map(d=>[d.state,d.stateName])).entries()].sort((a,b)=>a[1].localeCompare(b[1]))
const input='border border-outline-variant rounded-lg p-2 bg-surface text-on-surface min-w-0'
const dateIST=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date())
export function Workspace(){
 const {signals,region,setRegion}=useEOC()
 const state=districts.find(d=>d.code===region)?.state||region
 return <section className="flex flex-wrap items-center gap-3 p-3 text-sm">
 <strong>Incident workspace</strong>
 <select className={input} aria-label="State or territory" value={state} onChange={e=>setRegion(e.target.value)}>
 <option value="">All authorized regions</option><option value="review">Needs location review</option>
 {states.map(([code,name])=><option key={code} value={code}>{name}</option>)}</select>
 {state.startsWith('S')&&<select aria-label="District" className={input} value={region} onChange={e=>setRegion(e.target.value)}>
 <option value={state}>All authorized districts</option>{districts.filter(d=>d.state===state).map(d=><option value={d.code} key={d.code}>{d.name}</option>)}</select>}
 {signals.length} incidents · {signals.filter(s=>s.status!=='Resolved').length} open</section>
}
type Daily={time:string[],[key:string]:(string|number|null)[]}
const fields=['temperature_2m_min','temperature_2m_max','precipitation_sum','wind_gusts_10m_max','precipitation_probability_max']
type Warning={id:string,district_code:string,hazard:string,message:string,expires_ms:number,source_url:string}
// One reproducible interior sample per state. These are point forecasts, never warnings.
const reference=states.map(([code])=>districts.find(d=>d.state===code)!)
function Outlook({select}:{select:(district:string)=>void}){
 const [samples,setSamples]=useState<Daily[]>([])
 const [notice,setNotice]=useState('Loading reference points…')
 useEffect(()=>{
  const ctl=new AbortController()
  const refresh=async()=>{
   try{
    const url='https://api.open-meteo.com/v1/forecast?timezone=Asia%2FKolkata&forecast_days=7&latitude='+reference.map(d=>d.lat).join(',')+'&longitude='+reference.map(d=>d.lon).join(',')+'&daily='+fields.join(',')
    const response=await fetch(url,{signal:ctl.signal})
    const batch=await response.json()
    if(!response.ok||batch.length!==reference.length||batch.some((x:{daily:Daily,location_id:number},i:number)=>(x.location_id??0)!==i||x.daily?.time.length!==7))throw Error()
    if(!ctl.signal.aborted){
     setSamples(batch.map((x:{daily:Daily})=>x.daily))
     setNotice('Updated '+new Date().toLocaleString('en-IN'))
    }
   }catch{if(!ctl.signal.aborted){setSamples([]);setNotice('Reference forecasts unavailable')}}
  }
  refresh()
  const timer=setInterval(refresh,1800000)
  return ()=>{ctl.abort();clearInterval(timer)}
 },[])
 const peak=(series:(string|number|null)[])=>series?.length===7&&series.every(Number.isFinite)?Math.max(...series.map(Number)):'—'
 return <details className="glass-card p-4 rounded-xl">
 <summary className="cursor-pointer font-bold">Seven-day outlook · 36 reference locations · {notice}</summary>
 <p className="my-2">One point per state or territory. Values show the highest daily forecast at that point. Select a row to review all seven days below.</p>
 <div className="max-h-72 overflow-auto"><table className="w-full text-left">
 <thead><tr><th>State or UT · district</th><th>High °C</th><th>Precipitation mm</th><th>Gust km/h</th></tr></thead>
 <tbody>{samples.map((daily,i)=><tr key={reference[i].code} className="border-t">
 <td><button type="button" className="underline py-2" onClick={()=>select(reference[i].code)}>{reference[i].stateName} · {reference[i].name}</button></td>
 {fields.slice(1,4).map(f=><td key={f}>{peak(daily[f])}</td>)}</tr>)}</tbody></table></div>
 </details>
}
export function WeatherDesk(){
 const {region}=useEOC()
 const [code,choose]=useState(region.startsWith('D')?region:'')
 const district=districts.find(d=>d.code===code)
 const [daily,setDaily]=useState<Daily>()
 const [status,setStatus]=useState('')
 const [warnings,setWarnings]=useState<Warning[]>()
 const [revision,reload]=useState(0)
 const [result,report]=useState('')
 const [busy,sending]=useState(false)
 const [hazard,change]=useState('heavy_rain')
 useEffect(()=>{
   let alive=true
   const refresh=async()=>{
     const {data,error}=await supabase.from('regional_warnings').select('id,district_code,hazard,message,expires_ms,source_url').order('expires_ms')
     if(alive)setWarnings(error?undefined:data||[])
   }
   refresh()
   const timer=setInterval(refresh,60000)
   return ()=>{alive=false;clearInterval(timer)}
 },[revision])
 useEffect(()=>{
   setDaily(undefined);setStatus('')
   if(!district)return
   const request=new AbortController()
   const refresh=async()=>{
     setStatus('Updating forecast…')
     try{
       const url='https://api.open-meteo.com/v1/forecast?timezone=Asia%2FKolkata&forecast_days=7&latitude='+district.lat+'&longitude='+district.lon+'&daily='+fields.join(',')
       const r=await fetch(url,{signal:request.signal})
       const data=await r.json()
       if(!r.ok||data.daily?.time?.length!==7||fields.some(f=>data.daily[f]?.length!==7))throw Error()
       if(!request.signal.aborted){setDaily(data.daily);setStatus('Fetched '+new Date().toLocaleString('en-IN'))}
     }catch{if(!request.signal.aborted){setDaily(undefined);setStatus('Forecast unavailable')}}
   }
   refresh()
   const timer=setInterval(refresh,1800000)
   return ()=>{request.abort();clearInterval(timer)}
 },[district])
 return <main className="p-5 space-y-5 overflow-auto">
 <h1 className="text-2xl font-bold">India · Weather desk</h1>
 <section aria-live="polite" className="glass-card rounded-xl p-4 space-y-2">
 <h2 className="font-bold">Active warnings across India</h2>
 {!warnings?'Warning registry unavailable':warnings.length===0?'No active warnings in the registry':warnings.map(w=><div key={w.id} className="border-t p-2">
 <strong>{districts.find(d=>d.code===w.district_code)?.name} · {w.hazard}</strong> {w.message} · Until {new Date(w.expires_ms).toLocaleString('en-IN')} <a className="underline" rel="noreferrer" target="_blank" href={w.source_url}>Bulletin</a>
 <button className={input} disabled={busy} onClick={async()=>{
 if(!confirm('Withdraw this district warning?'))return
 sending(true)
 const {error,count}=await supabase.from('regional_warnings').update({cancelled:true},{count:'exact'}).eq('id',w.id)
 report(error||count!==1?'Withdrawal unconfirmed':'Withdrawn');sending(false);reload(x=>x+1)
 }}>Withdraw</button></div>)}</section>
 <Outlook select={value=>{if(!busy&&value!==code){setDaily(undefined);choose(value);report('')}}}/>
 <select aria-label="Forecast district" className={input} value={code} onChange={e=>{setDaily(undefined);choose(e.target.value);report('')}} disabled={busy}>
 <option value="">Select a forecast district</option>
 {states.map(([s,n])=><optgroup key={s} label={n}>{districts.filter(d=>d.state===s).map(d=><option key={d.code} value={d.code}>{d.name} · {n}</option>)}</optgroup>)}</select>
 <p>Seven-day point forecast from <a href="https://open-meteo.com/" className="underline">Open-Meteo</a>. District conditions can vary. Forecasts never trigger citizen alerts. {status}</p>
 {daily&&<div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{['Day (IST)','Low °C','High °C','Precipitation mm','Gust km/h','Rain %'].map(f=><th key={f}>{f}</th>)}</tr></thead>
 <tbody>{daily.time.map((day,i)=><tr className="border-t" key={day}><td>{day}</td>{fields.map(f=><td className="py-2" key={f}>{daily[f][i]??'—'}</td>)}</tr>)}</tbody></table></div>}
 <p role="status">{result}</p>
 {district&&<form key={code} className="glass-card rounded-xl p-5 grid gap-3" onSubmit={async e=>{
 e.preventDefault()
 if(busy||!warnings)return
 const f=new FormData(e.currentTarget)
 const starts_on=String(f.get('start')), severe_days=Number(f.get('days'))
 const until=Date.parse(starts_on+'T00:00:00+05:30')+severe_days*86400000
 if(until>Date.parse(dateIST()+'T00:00:00+05:30')+7*86400000)return report('The warning must fit within the next seven calendar days.')
 if(!confirm('Issue a citizen warning for '+district.name+', '+district.stateName+'?'))return
 sending(true)
 const {error}=await supabase.from('regional_warnings').insert({district_code:code,hazard,starts_on,severe_days,expires_ms:until,severity:Number(f.get('severity')),source_url:f.get('url'),source_id:String(f.get('reference')).trim(),message:f.get('message')})
 sending(false);report(error?'Publication failed. Check authorization, bulletin ID and source.':'Published to registry. Device receipt unconfirmed.');reload(x=>x+1)
 }}>
 <h2 className="font-bold">Review a preverified bulletin · {district.name}, {district.stateName}</h2>
 <select className={input} aria-label="Hazard" value={hazard} onChange={e=>change(e.target.value)}>{['heavy_rain','cyclone','extreme_heat','extreme_cold','wind','flood','snow','storm'].map(h=><option key={h}>{h}</option>)}</select>
 <select name="severity" className={input} aria-label="Severity"><option value="4">Severe</option><option value="5">Extreme</option></select>
 <label>First affected date (IST) <input required type="date" className={input} name="start" min={dateIST()}/></label>
 <label>Consecutive severe days <input className={input} required type="number" min={hazard==='cyclone'?1:5} max={7} name="days"/></label>
 <input required className={input} name="reference" placeholder="Official bulletin ID" pattern=".*[^ ].*"/>
 <input required className={input} name="url" type="url" placeholder="Official bulletin URL"/>
 <textarea required className={input} name="message" maxLength={1000} placeholder="Include affected area, dates and official advice"/>
 <label><input required type="checkbox"/> I verified the bulletin, affected district, severity and duration against the issuing authority.</label>
 <button disabled={busy||!warnings} className="bg-primary text-on-primary rounded-lg p-3 disabled:opacity-50">Review and publish</button>
 </form>}</main>
}

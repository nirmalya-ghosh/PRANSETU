import {useState} from 'react';
import {useEOC} from '../../context/EOCContext';

export function CitizenRegistry() {
  const {presence,signals}=useEOC();
  const [query,setQuery]=useState('');
  const [reveal,setReveal]=useState(false);
  const list=presence.citizens.filter(c=>(c.full_name+' '+c.phone_number).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>b.updated_at.localeCompare(a.updated_at));
  return <section className="p-6 text-on-surface overflow-auto">
    <h1 className="text-2xl font-bold">Citizen registry</h1>
    <p role="status" className="my-3 text-sm">{presence.error ? 'Registry unavailable. Displayed records may be outdated.' :
      presence.connected ? 'Realtime connected' : 'Reconnecting · checking every 30 seconds'}</p>
    <div className="flex flex-wrap gap-4 items-center my-5">
      <input className="border border-outline-variant bg-surface rounded-lg p-3 flex-1" type="search" aria-label="Search citizens"
        placeholder="Search by name or phone" value={query} onChange={e=>setQuery(e.target.value)}/>
      <button onClick={()=>setReveal(!reveal)}>{reveal?'Mask':'Show'} phone numbers</button>
    </div>
    <table className="w-full text-left text-sm"><thead><tr>{['Citizen','Verified phone','Language','Last update','SOS location'].map(h=>
      <th className="p-3" key={h}>{h}</th>)}</tr></thead><tbody>
      {list.map(c=>{
        const linked=signals.find(s=>s.id===c.incident_id && s.userPhone===c.phone_number && s.status!=='Resolved' && !s.isSimulated);
        const age=c.fixed_at ? presence.now-Date.parse(c.fixed_at) : Infinity;
        return <tr className="border-t border-outline-variant" key={c.id}>
          <td className="p-3 font-semibold">{c.full_name}</td><td>{reveal?c.phone_number:'•••• '+c.phone_number.slice(-4)}</td>
          <td>{c.language}</td><td>{new Date(c.updated_at).toLocaleString('en-IN')}</td>
          <td>{linked && age>=-5000 && age<=45000 ?
            <span>{c.latitude?.toFixed(5)}, {c.longitude?.toFixed(5)} · ±{c.accuracy_m} m · {Math.max(0,Math.floor(age/1000))} s ago</span>
            : 'No current fix'}</td></tr>;
      })}
    </tbody></table>
    {!list.length && <p className="p-4">No matching records available.</p>}
  </section>;
}

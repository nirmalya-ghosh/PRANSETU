import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';


export interface Citizen {
  id:string; full_name:string; phone_number:string; language:string; updated_at:string;
  incident_id:string|null; latitude:number|null; longitude:number|null; accuracy_m:number|null; fixed_at:string|null;
}

export function usePresence() {
  const [citizens, setCitizens] = useState<Citizen[]>([]);
  const [error, setError] = useState(false);
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    let closed=false, sequence=0;
    const load=async () => {
      const start=++sequence;
      const snapshot:Citizen[]=[];
      for (;;) {
        const {data,error}=await supabase.from('citizen_presence').select('*').order('id').range(snapshot.length,snapshot.length+499);
        if (closed || start!==sequence) return;
        if(error || !data) {setError(true); return;}
        snapshot.push(...data);
        if(data.length<500) break;
      }
      setCitizens(snapshot);
      setError(false);
    };
    const channel=supabase.channel('verified-citizens').on('postgres_changes',
      {event:'*',schema:'public',table:'citizen_presence'},change=>{
        if(closed) return;
        const next=change.new as Citizen;
        if (!next.id) { void load(); return; }
        setCitizens(prev=>{
          const old=prev.find(c=>c.id===next.id);
          if(old && old.updated_at>next.updated_at) return prev;
          return [next,...prev.filter(c=>c.id!==next.id)];
        });
      }).subscribe(status=>{
        if(closed) return;
        setConnected(status==='SUBSCRIBED');
        if(status==='SUBSCRIBED') void load();
      });
    void load();
    const interval=setInterval(load,30000);
    const clock=setInterval(()=>setNow(Date.now()),5000);
    return ()=>{closed=true;clearInterval(interval);clearInterval(clock);void supabase.removeChannel(channel);};
  },[]);
  return {citizens,connected,error,now};
}

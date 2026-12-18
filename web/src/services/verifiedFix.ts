import type { SOSSignal } from '../context/EOCContext';
import type { Citizen } from './presence';

export function withFix(s:SOSSignal,c:Citizen|undefined,now:number):SOSSignal {
  if (!c || c.incident_id!==s.id || s.isSimulated || s.status==='Resolved' || !s.userPhone ||
      c.phone_number!==s.userPhone || !c.fixed_at || c.latitude==null || c.longitude==null ||
      !Number.isFinite(c.latitude) || !Number.isFinite(c.longitude) || !Number.isFinite(c.accuracy_m) || !c.accuracy_m || c.accuracy_m<=0 ||
      Math.abs(c.latitude)>90 || Math.abs(c.longitude)>180 || (c.latitude===0 && c.longitude===0)) return s;
  const ts=Date.parse(c.fixed_at);
  if (!Number.isFinite(ts) || ts>now+5000 || now-ts>45000 || (s.locationTimestamp && Date.parse(s.locationTimestamp)>=ts)) return s;
  return {...s,lat:c.latitude,lng:c.longitude,loc:c.latitude.toFixed(5)+', '+c.longitude.toFixed(5),
    hasValidGps:true,accuracyM:c.accuracy_m,locationTimestamp:c.fixed_at};
}

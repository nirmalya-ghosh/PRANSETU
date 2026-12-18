import { ShieldCheck, Mail, Eye, EyeOff, ArrowRight, Download, RadioTower } from 'lucide-react';
import { useOperatorAccess, Waiting } from './OperatorAccess';
import { useApkManifest } from '../components/layout/ApkQrCode';
import { supabase } from '../lib/supabase';
import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import type { User, Role, Permission } from '../types/role';

interface AuthContextType {
  user: User | null;
  login: (role: Role) => void;
  logout: () => void;
  hasPermission: (permission: Permission) => boolean;
}

const rolePermissions: Record<Role, Permission[]> = {
  SUPER_ADMIN: [
    'sos.view', 'sos.acknowledge', 'sos.escalate', 'sos.exact_location',
    'incident.view', 'incident.manage', 'incident.priority.change',
    'rescue.view', 'rescue.assign', 'rescue.dispatch',
    'campaign.view', 'campaign.create', 'alert.publish',
    'users.manage', 'system.config', 'audit.view'
  ],
  DISASTER_MANAGEMENT_OFFICER: [
    'sos.view', 'sos.acknowledge', 'sos.escalate',
    'incident.view', 'incident.manage', 'incident.priority.change',
    'rescue.view', 'rescue.assign', 'rescue.dispatch', // DMO can approve rescue
    'campaign.view', 'campaign.create', 'alert.publish'
  ],
  EOC_OPERATOR: [
    'sos.view', 'sos.acknowledge', 'sos.escalate', 'sos.exact_location',
    'incident.view'
  ],
  RESCUE_COORDINATOR: [
    'sos.view', 'sos.exact_location',
    'incident.view',
    'rescue.view', 'rescue.assign', 'rescue.dispatch'
  ],
  OBSERVER: [
    'sos.view', 'sos.mask_phone', 'incident.view', 'rescue.view'
  ]
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const {session,grant,ready,check,logout}=useOperatorAccess()
  const apk = useApkManifest()
  const [notice, setNotice] = useState('');
  const [link,setLink] = useState(true);
  const [visible,setVisible] = useState(false);
  const [sent,setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  if(!ready)return <main className="grid min-h-dvh place-items-center">Checking your session…</main>
  if(session&&(!grant.role||grant.status!=='approved'))return <Waiting account={session.user.id} email={session.user.email} status={grant.status} check={check} logout={logout}/>
  const role=grant.role
  const user:User|null=session&&role?{id:session.user.id,email:session.user.email||'',name:session.user.email||'Operator',role,permissions:rolePermissions[role]}:null
  if (!user) return <main className="min-h-dvh grid place-items-center bg-[#06142b] text-slate-900 p-4 sm:p-8" style={{backgroundImage:'radial-gradient(ellipse at top left,#103e66,transparent 65%)'}}>
    <div className="grid md:grid-cols-2 max-w-4xl w-full rounded-3xl overflow-hidden shadow-2xl border border-white/15">
      <section className="bg-[#0b2545] text-white p-6 sm:p-10 flex flex-col justify-between gap-8">
        <div className="flex items-center gap-3 font-bold tracking-[.15em]"><ShieldCheck size={32} className="text-teal-300"/>PRANSETU</div>
        <div>
          <RadioTower size={40} className="text-teal-300 mb-5 hidden md:block"/>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">Command centre</h1>
          <p className="mt-3 text-blue-100 leading-relaxed">Review SOS reports, coordinate responders and manage weather warnings.</p>
        </div>
        <div className="text-blue-100 text-sm border-t border-white/20 pt-5">Restricted to authorized operators. Citizens use the Android app.</div>
      </section>
      <section className="bg-white p-6 sm:p-10">
        <h2 className="font-bold text-2xl">Operator sign-in</h2>
        <p className="text-sm text-slate-600 mt-2">Use your verified email for access or to request approval.</p>
        <form className="grid gap-4 mt-6" onSubmit={async e=>{
          e.preventDefault()
          if(busy)return
          const form=new FormData(e.currentTarget)
          const email=String(form.get('email')).trim()
          setBusy(true); setNotice(''); setSent(false)
          try {
            const readiness=await supabase.rpc('command_role')
            if(readiness.error){
              setNotice('The owner approval service is unavailable. Please try again later.')
              return
            }
            const {error}=link
              ? await supabase.auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:window.location.origin+'/'}})
              : await supabase.auth.signInWithPassword({email,password:String(form.get('password'))})
            if(error) setNotice(error.status===429?'Too many attempts. Please wait before trying again.':link?'Unable to send a link. Check your operator email or contact your administrator.':'Sign-in failed. Check your details or try an email link.')
            else if(link)setSent(true)
          }catch{setNotice('Unable to reach the authentication service. Check your connection.')}
          finally{setBusy(false)}
        }}>
          <label className="text-sm font-medium">Operator email
            <input required type="email" name="email" autoComplete="username" disabled={busy} onChange={()=>{setNotice('');setSent(false)}} className="block w-full mt-2 p-3 rounded-lg border border-slate-300 focus:outline-blue-600"/>
          </label>
          {!link&&<div><label htmlFor="operator-password" className="text-sm font-medium">Password</label>
            <div className="relative mt-2">
              <input id="operator-password" name="password" required autoComplete="current-password" type={visible?'text':'password'} className="w-full p-3 pr-12 rounded-lg border border-slate-300 focus:outline-blue-600"/>
              <button type="button" aria-label={visible?'Hide password':'Show password'} className="absolute right-0 inset-y-0 px-3 text-slate-600 cursor-pointer" onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button>
            </div></div>}
          {notice&&<p role="alert" className="text-red-800 text-sm">{notice}</p>}
          {sent&&<p role="status" className="text-emerald-800 text-sm">Check your inbox and spam folder. Open the verification link in this desktop browser. Leave this tab open for automatic sign-in.</p>}
          <button disabled={busy} className="bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white p-3 rounded-lg flex justify-center items-center gap-2 font-medium cursor-pointer">{busy?'Please wait…':link?'Send sign-in link':'Sign in'}<ArrowRight size={18}/></button>
          <button type="button" disabled={busy} className="text-blue-700 flex justify-center items-center gap-2 text-sm font-medium cursor-pointer" onClick={()=>{setLink(!link);setNotice('');setSent(false);setVisible(false)}}><Mail size={16}/>{link?'Use password instead':'Sign in with an email link'}</button>
        </form>
        <details className="text-sm mt-5 text-slate-700"><summary className="cursor-pointer font-semibold">First time here?</summary>
          <p className="mt-2">Verify your email, then request access. The owner reviews each request. Your dashboard opens automatically after approval.</p>
        </details>
      </section>
      <a href={apk.downloadUrl} className="md:col-span-2 flex items-center gap-4 bg-slate-50 p-5 sm:px-10 border-t border-slate-200">
        <img src={apk.qrImage} width="100" height="100" alt="Scan to download latest PRANSETU Android APK"/>
        <span className="text-sm text-slate-600"><strong className="flex items-center gap-2 mb-1 text-blue-700"><Download size={17}/>Download Android app</strong>Version {apk.versionName} · {apk.sizeLabel} · Always latest release</span>
      </a>
    </div>
  </main>;
  return <AuthContext.Provider key={user.id} value={{user, login: () => {}, logout,
    hasPermission: permission => user.permissions.includes(permission)}}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('Missing authenticated operator');
  return context;
};

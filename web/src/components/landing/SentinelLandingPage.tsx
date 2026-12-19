import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  Globe2,
  Lock,
  Mail,
  MapPin,
  Radio,
  Shield,
  ShieldAlert,
  Smartphone,
  Users,
  WifiOff,
} from 'lucide-react';
import type { ApkManifest } from '../layout/ApkQrCode';

interface LandingPageProps {
  apk: ApkManifest;
  link: boolean;
  setLink: (v: boolean) => void;
  visible: boolean;
  setVisible: (v: boolean) => void;
  busy: boolean;
  notice: string;
  rateLimitInfo: string | null;
  cooldownSec: number;
  clearMessages: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => Promise<void>;
}

const ECOSYSTEM_PILLARS = [
  {
    icon: Smartphone,
    title: 'Citizen Mobile App',
    tag: 'Android · Offline-First',
    desc: 'One-tap Text, Voice, and Group SOS with local Room persistence, family safety check-ins, and multilingual Indian interface.',
    accent: 'from-sky-500/20 to-blue-600/10 border-sky-400/25 text-sky-300',
  },
  {
    icon: WifiOff,
    title: 'Zero-Cellular Mesh Relay',
    tag: 'Nearby · Multi-Hop',
    desc: 'When towers collapse, SOS packets hop phone-to-phone with unique IDs and duplicate suppression until a peer reaches connectivity.',
    accent: 'from-teal-500/20 to-emerald-600/10 border-teal-400/25 text-teal-300',
  },
  {
    icon: MapPin,
    title: 'Live GIS Command Centre',
    tag: '783 Districts · India',
    desc: 'Real-time SOS mapping, multi-layer radar & terrain basemaps, automated district routing, IVR outreach, and verified weather bulletins.',
    accent: 'from-indigo-500/20 to-blue-600/10 border-indigo-400/25 text-indigo-300',
  },
  {
    icon: Lock,
    title: 'Verified Access Governance',
    tag: 'RBAC · Audit Trail',
    desc: 'Email-verified identity paired with administrator approval, jurisdiction locks (State / District / Municipal), and immutable audit logging.',
    accent: 'from-amber-500/20 to-orange-600/10 border-amber-400/25 text-amber-300',
  },
];

const SOS_PIPELINE = [
  {
    step: '01',
    title: 'Citizen Confirms SOS',
    desc: 'Message, people count, medical flag, and live GPS fix (when available) are captured with a unique incident ID.',
    icon: ShieldAlert,
  },
  {
    step: '02',
    title: 'Saved Locally First',
    desc: 'Written immediately to encrypted on-device storage before network I/O — zero data loss if signal drops mid-tap.',
    icon: Smartphone,
  },
  {
    step: '03',
    title: 'Offline Mesh Handoff',
    desc: 'Without internet, nearby PRANSETU devices relay the packet across hops until any peer regains mobile data or Wi-Fi.',
    icon: Radio,
  },
  {
    step: '04',
    title: 'Verified Server Receipt',
    desc: 'Cloud ingestion confirms the exact incident ID and routes the case to the authorized state or district workspace.',
    icon: CheckCircle2,
  },
  {
    step: '05',
    title: 'Command Dispatch',
    desc: 'Approved operators review location freshness, coordinate rescue teams, and push status updates back to the sender.',
    icon: Bell,
  },
];

const GUIDE_TABS = {
  citizens: {
    label: 'For Citizens',
    title: 'Stay Prepared Even Without Mobile Network',
    points: [
      'Scan the QR code or download the latest PRANSETU Android APK directly onto your phone (Android 7.0+ / API 24).',
      'Choose your preferred language (English, Odia, Hindi, and expanding Indian locales) and enable Location & Nearby permissions.',
      'Use Preparedness → Practice SOS to run drills safely without contacting live emergency services.',
      'During a real emergency, SOS requests are saved locally, queued automatically, and relayed via nearby peers if offline.',
    ],
  },
  operators: {
    label: 'For New Operators',
    title: 'How to Request Command Centre Access',
    points: [
      'Enter your official email address in the Command Centre Sign-In box above and click Send verification link.',
      'Open the verification email on your phone or another device, match the 4-digit pairing code, and confirm sign-in.',
      'Your original desktop browser automatically continues to the Access Request Portal — complete your organization & jurisdiction details.',
      'Receive your unique Request ID (PS-REQ-YYYY-NNNNNN). Once approved by the administrator, your dashboard unlocks automatically.',
    ],
  },
  admins: {
    label: 'For Administrators',
    title: 'Governance, Jurisdiction Locks & Security',
    points: [
      'Administrators sign in with verified email identity and review incoming access requests from a dedicated authority panel.',
      'Every approved operator is assigned a specific role (National, State, District, Municipal, Responder, or Observer) and validity window.',
      'Database-level policies ensure regional operators can only access incidents inside their assigned geography.',
      'Active sessions can be monitored, trusted, suspended, or revoked immediately with a complete immutable audit trail.',
    ],
  },
} as const;

export const SentinelLandingPage: React.FC<LandingPageProps> = ({
  apk,
  link,
  setLink,
  visible,
  setVisible,
  busy,
  notice,
  rateLimitInfo,
  cooldownSec,
  clearMessages,
  onSubmit,
}) => {
  const [guideTab, setGuideTab] = useState<keyof typeof GUIDE_TABS>('operators');
  const activeGuide = GUIDE_TABS[guideTab];

  return (
    <div className="min-h-dvh bg-[#030b18] text-slate-100 selection:bg-teal-400/30 selection:text-teal-100 overflow-x-clip">
      {/* Ambient Background Glow + Tactical Grid */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.16]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(56,189,248,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.18) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div className="absolute -top-40 -left-32 w-[560px] h-[560px] rounded-full bg-sky-600/20 blur-[120px]" />
        <div className="absolute top-32 -right-32 w-[500px] h-[500px] rounded-full bg-teal-500/15 blur-[120px]" />
        <div className="absolute bottom-0 left-1/3 w-[600px] h-[360px] rounded-full bg-blue-700/15 blur-[140px]" />
      </div>

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#030b18]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center gap-3 shrink-0 group">
            <img
              src="/pransetu_logo.png"
              alt="PRANSETU Logo"
              className="w-9 h-9 rounded-xl border border-white/15 shadow-md object-cover bg-[#0b2545]"
            />
            <div className="leading-tight">
              <div className="font-display font-bold tracking-[0.14em] text-sm sm:text-base text-white flex items-center gap-2">
                PRANSETU
                <span className="hidden sm:inline text-xs font-normal tracking-normal text-teal-300/90">
                  ପ୍ରାଣସେତୁ
                </span>
              </div>
              <div className="text-[9.5px] font-mono tracking-[0.18em] text-slate-400 uppercase">
                One Nation · One Safety Network
              </div>
            </div>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-300">
            <a href="#how-it-works" className="hover:text-teal-300 transition-colors">
              How It Works
            </a>
            <a href="#ecosystem" className="hover:text-teal-300 transition-colors">
              Ecosystem
            </a>
            <a href="#guide" className="hover:text-teal-300 transition-colors">
              Access Guide
            </a>
            <a href="#download" className="hover:text-teal-300 transition-colors">
              Citizen App
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href="https://github.com/nirmalya-ghosh/PRANSETU"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 transition-colors"
            >
              GitHub
              <ExternalLink className="w-3 h-3 opacity-75" />
            </a>
            <a
              href="#access-portal"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#030b18] text-xs font-bold transition-colors shadow-lg shadow-sky-500/20"
            >
              Sign In
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* HERO + COMMAND CENTRE ACCESS CARD */}
      <section id="top" className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-14 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Mission Pitch */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-teal-400/30 bg-teal-400/10 text-teal-200 text-[11px] font-mono uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-teal-400 animate-pulse" />
              India’s Offline-First Disaster Response Ecosystem
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-bold tracking-tight leading-[1.08] text-white">
              Connecting Lives{' '}
              <span className="bg-gradient-to-r from-sky-300 via-teal-300 to-emerald-300 bg-clip-text text-transparent">
                When Networks Fail.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
              PRANSETU combines an offline-capable citizen Android app, zero-cellular mesh relaying, and a unified
              real-time Command Centre — engineered so distress signals survive blackouts and reach verified responders
              across India.
            </p>

            {/* Key Capability Highlights */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              {[
                { val: '783', label: 'Districts Mapped' },
                { val: '28 + 8', label: 'States & UTs' },
                { val: 'Offline', label: 'Mesh SOS Relay' },
                { val: 'v' + apk.versionName, label: 'Latest Build' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-sm px-3.5 py-3"
                >
                  <div className="font-display font-bold text-lg text-white">{stat.val}</div>
                  <div className="text-[11px] text-slate-400">{stat.label}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href={apk.downloadUrl}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-sky-500 to-teal-400 hover:from-sky-400 hover:to-teal-300 text-[#030b18] font-bold text-sm shadow-xl shadow-sky-500/20 transition-all"
              >
                <Download className="w-4 h-4" />
                Download Citizen App ({apk.sizeLabel})
              </a>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-semibold text-sm transition-colors"
              >
                How PRANSETU Works
                <ChevronRight className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Right: Command Centre Access Card */}
          <div id="access-portal" className="lg:col-span-5 scroll-mt-24">
            <div className="rounded-3xl bg-white text-slate-900 shadow-2xl shadow-black/50 border border-white/20 overflow-hidden">
              {/* Branded Navy Strip */}
              <div className="bg-gradient-to-r from-[#0b2545] to-[#103860] text-white px-6 py-5 flex items-center gap-3.5 border-b-2 border-teal-400">
                <img
                  src="/pransetu_logo.png"
                  alt="PRANSETU"
                  className="w-11 h-11 rounded-xl border border-white/20 bg-[#06142b] shrink-0 object-cover"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-teal-300 font-semibold">
                    Command Centre Access
                  </div>
                  <div className="font-display font-bold text-lg text-white leading-snug">
                    Authorized Operator Sign-In
                  </div>
                </div>
              </div>

              <div className="p-6 sm:p-7">
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Enter your official email address. You’ll receive a secure verification link to confirm your identity
                  and access your assigned Command Centre workspace.
                </p>

                {/* 3-Step Flow Indicator */}
                <div className="mt-4 grid grid-cols-3 gap-1.5 text-[10px] font-mono uppercase tracking-wide text-slate-600">
                  <div className="rounded-lg bg-blue-50 border border-blue-200 px-2 py-1.5 text-center text-blue-800 font-semibold">
                    1. Verify Email
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-2 py-1.5 text-center">
                    2. Confirm Code
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-2 py-1.5 text-center">
                    3. Enter Portal
                  </div>
                </div>

                <form className="grid gap-4 mt-5" onSubmit={onSubmit}>
                  <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                    Official Email Address
                    <input
                      required
                      type="email"
                      name="email"
                      autoComplete="username"
                      placeholder="name@organization.gov.in"
                      disabled={busy}
                      onChange={clearMessages}
                      className="block w-full mt-1.5 p-3 rounded-xl border border-slate-300 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition"
                    />
                  </label>

                  {!link && (
                    <div>
                      <label
                        htmlFor="operator-password"
                        className="text-xs font-semibold text-slate-700 uppercase tracking-wide"
                      >
                        Password
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="operator-password"
                          name="password"
                          required
                          autoComplete="current-password"
                          type={visible ? 'text' : 'password'}
                          placeholder="Enter your password"
                          className="w-full p-3 pr-12 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition"
                        />
                        <button
                          type="button"
                          aria-label={visible ? 'Hide password' : 'Show password'}
                          className="absolute right-0 inset-y-0 px-3 text-slate-500 hover:text-slate-800 cursor-pointer"
                          onClick={() => setVisible(!visible)}
                        >
                          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>
                  )}

                  {rateLimitInfo && (
                    <div
                      role="status"
                      className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-1 text-xs text-amber-900"
                    >
                      <div className="font-semibold">Email sender temporarily throttled</div>
                      <p className="text-amber-800 leading-relaxed">
                        {cooldownSec > 0
                          ? `Please wait ${cooldownSec}s or enter a different email address.`
                          : 'You can try again now.'}{' '}
                        Connect Custom SMTP in Supabase Auth for unlimited concurrent sign-ins.
                      </p>
                    </div>
                  )}

                  {notice && (
                    <p role="alert" className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl p-3">
                      {notice}
                    </p>
                  )}

                  <button
                    disabled={busy || (link && cooldownSec > 0)}
                    className="bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-60 text-white py-3.5 px-4 rounded-xl flex justify-center items-center gap-2 font-semibold text-sm shadow-lg shadow-blue-700/20 transition cursor-pointer"
                  >
                    {busy
                      ? 'Preparing verification…'
                      : link
                        ? cooldownSec > 0
                          ? `Retry in ${cooldownSec}s`
                          : 'Send verification link'
                        : 'Sign in'}
                    <ArrowRight size={17} />
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    className="text-blue-700 hover:text-blue-900 flex justify-center items-center gap-1.5 text-xs font-semibold cursor-pointer"
                    onClick={() => {
                      setLink(!link);
                      clearMessages();
                      setVisible(false);
                    }}
                  >
                    <Mail size={14} />
                    {link ? 'Use password instead' : 'Sign in with email verification link'}
                  </button>
                </form>

                <div className="mt-5 pt-4 border-t border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
                  <Shield className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>New to the Command Centre?</strong> Verifying your email lets you submit an access request
                    for administrator review and jurisdiction assignment.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HOW AN SOS TRAVELS */}
      <section id="how-it-works" className="relative z-10 border-t border-white/10 bg-[#050f21]/80 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-teal-300 font-semibold mb-2">
              Resilient Emergency Workflow
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
              How an SOS Travels Across PRANSETU
            </h2>
            <p className="text-sm sm:text-base text-slate-400 mt-3 leading-relaxed">
              Every distress report is built to survive spotty connections, blackouts, and high-stress evacuations —
              giving citizens clarity and responders verified evidence.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {SOS_PIPELINE.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] hover:border-teal-400/30 p-5 transition-all flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-teal-300">{item.step}</span>
                    <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-300">
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <h3 className="font-display font-bold text-base text-white">{item.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ECOSYSTEM PILLARS */}
      <section id="ecosystem" className="relative z-10 border-t border-white/10 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-sky-300 font-semibold mb-2">
              Unified Platform Architecture
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
              One Ecosystem. Every Layer of Response.
            </h2>
            <p className="text-sm sm:text-base text-slate-400 mt-3 leading-relaxed">
              Designed for citizens, field volunteers, municipal control rooms, and national disaster coordinators
              operating under one secure roof.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            {ECOSYSTEM_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] hover:border-white/25 p-6 transition-all flex gap-4"
                >
                  <div
                    className={`w-12 h-12 rounded-2xl bg-gradient-to-br border flex items-center justify-center shrink-0 ${pillar.accent}`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display font-bold text-lg text-white">{pillar.title}</h3>
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-white/10 text-slate-300 border border-white/10">
                        {pillar.tag}
                      </span>
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed">{pillar.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ACCESS GUIDE & CITIZEN APP DOWNLOAD */}
      <section id="guide" className="relative z-10 border-t border-white/10 bg-[#050f21]/80 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-8 items-start">
          {/* Interactive Manual / Access Guide */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-teal-300 font-semibold mb-2">
                Getting Started Guide
              </div>
              <h2 className="font-display text-3xl font-bold text-white tracking-tight">
                Quick Manual for Your Role
              </h2>
            </div>

            <div className="inline-flex flex-wrap gap-2 p-1.5 rounded-2xl bg-white/[0.04] border border-white/10">
              {(Object.keys(GUIDE_TABS) as Array<keyof typeof GUIDE_TABS>).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setGuideTab(key)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    guideTab === key
                      ? 'bg-sky-500 text-[#030b18] shadow-md'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {GUIDE_TABS[key].label}
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 space-y-4">
              <div className="flex items-center gap-2.5 text-white font-display font-bold text-xl">
                <Users className="w-5 h-5 text-teal-300 shrink-0" />
                {activeGuide.title}
              </div>
              <ul className="space-y-3">
                {activeGuide.points.map((point, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm text-slate-300 leading-relaxed">
                    <span className="w-6 h-6 rounded-full bg-teal-400/15 border border-teal-400/30 text-teal-300 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Permanent Citizen App QR Card */}
          <div id="download" className="lg:col-span-5 scroll-mt-24">
            <div className="rounded-3xl border border-sky-400/25 bg-gradient-to-b from-[#0a1e3a] to-[#061326] p-6 sm:p-7 space-y-5 shadow-2xl">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-sky-300 font-semibold">
                    PRANSETU Citizen App
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white mt-0.5">
                    Android v{apk.versionName}
                  </h3>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                  Always Latest
                </span>
              </div>

              <div className="flex items-center gap-5 bg-white rounded-2xl p-4 text-slate-900">
                <img
                  src={apk.qrImage}
                  width="116"
                  height="116"
                  alt={`Scan to download PRANSETU Android v${apk.versionName}`}
                  className="rounded-lg shrink-0"
                />
                <div className="space-y-1.5 text-xs">
                  <div className="font-bold text-sm text-[#0b2545]">Scan with any Android phone</div>
                  <p className="text-slate-600 leading-relaxed">
                    Permanent QR code — automatically serves the newest published APK release whenever the app is
                    updated.
                  </p>
                  <div className="font-mono text-[11px] text-slate-500">
                    {apk.sizeLabel} · Android API {apk.minApi}+
                  </div>
                </div>
              </div>

              <a
                href={apk.downloadUrl}
                download="PRANSETU-latest.apk"
                className="w-full py-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#030b18] font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 transition-colors"
              >
                <Download className="w-4 h-4" />
                Download Latest APK ({apk.sizeLabel})
              </a>

              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-[11px] text-amber-200 leading-relaxed">
                <strong>Evaluation build notice:</strong> For supervised testing and drills, open{' '}
                <strong>Preparedness → Practice SOS</strong> inside the app. SHA-256:{' '}
                <span className="font-mono break-all text-amber-100/90">{apk.sha256.slice(0, 20)}…</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PROFESSIONAL FOOTER */}
      <footer className="relative z-10 border-t border-white/10 bg-[#020812]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-white/10">
            <div className="sm:col-span-2 space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pransetu_logo.png"
                  alt="PRANSETU"
                  className="w-10 h-10 rounded-xl border border-white/15 object-cover"
                />
                <div>
                  <div className="font-display font-bold tracking-[0.14em] text-base text-white">
                    PRANSETU · ପ୍ରାଣସେତୁ
                  </div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-teal-300">
                    One Nation · One Safety Network
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed max-w-md">
                Offline-first emergency communication, mesh SOS relaying, and jurisdiction-controlled disaster command
                infrastructure designed for resilient response across India.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="font-mono uppercase tracking-wider text-slate-200 font-bold">Platform</div>
              <ul className="space-y-2 text-slate-400">
                <li><a href="#access-portal" className="hover:text-teal-300 transition-colors">Command Centre Sign-In</a></li>
                <li><a href="#how-it-works" className="hover:text-teal-300 transition-colors">How an SOS Travels</a></li>
                <li><a href="#ecosystem" className="hover:text-teal-300 transition-colors">Ecosystem Architecture</a></li>
                <li><a href="#download" className="hover:text-teal-300 transition-colors">Download Android App</a></li>
              </ul>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="font-mono uppercase tracking-wider text-slate-200 font-bold">Resources</div>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <a
                    href="https://github.com/nirmalya-ghosh/PRANSETU"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-teal-300 transition-colors inline-flex items-center gap-1"
                  >
                    Source Repository <ExternalLink className="w-3 h-3" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/nirmalya-ghosh/PRANSETU/releases/latest"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-teal-300 transition-colors inline-flex items-center gap-1"
                  >
                    Latest Releases <ExternalLink className="w-3 h-3" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/nirmalya-ghosh/PRANSETU/blob/main/NATIONAL.md"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-teal-300 transition-colors inline-flex items-center gap-1"
                  >
                    Nationwide Test Report <ExternalLink className="w-3 h-3" />
                  </a>
                </li>
                <li>
                  <a href="#guide" className="hover:text-teal-300 transition-colors">Operator Access Guide</a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-500">
            <div className="flex items-center gap-2">
              <Globe2 className="w-3.5 h-3.5 text-teal-400/80" />
              <span>© {new Date().getFullYear()} PRANSETU. All rights reserved.</span>
            </div>
            <div>
              Supervised evaluation platform · Do not rely on PRANSETU as your sole means of emergency assistance.
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

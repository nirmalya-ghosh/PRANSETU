import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldPlus } from 'lucide-react';
import { useSound } from '../../context/SoundContext';

interface RegisterProps {
  onNavigateToLogin: () => void;
}

export const Register: React.FC<RegisterProps> = ({ onNavigateToLogin }) => {
  const { playSuccess } = useSound();

  const [fullName, setFullName] = useState('');
  const [badgeId, setBadgeId] = useState('');
  const [department, setDepartment] = useState('');
  const [accessRole, setAccessRole] = useState('');
  const [phone, setPhone] = useState('+91 ');
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    setTimeout(() => {
      setIsSubmitting(false);
      setIsSuccess(true);
      playSuccess();

      setTimeout(() => {
        setIsSuccess(false);
        onNavigateToLogin();
      }, 2200);
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-background text-on-background flex items-center justify-center relative overflow-hidden p-4 tactical-grid-bg">
      <div className="absolute -top-32 right-0 w-96 h-96 rounded-full bg-primary/15 blur-3xl pointer-events-none" />

      <main className="relative z-10 w-full max-w-lg animate-fade-up">
        <div className="glass-card rounded-2xl overflow-hidden shadow-2xl">
          <div className="h-1 w-full bg-gradient-to-r from-secondary via-primary to-secondary" />
          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
                  <ShieldPlus className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="font-display text-xl font-bold text-on-surface">Request EOC Credentials</h1>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">
                    Operator Authorization Protocol
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onNavigateToLogin}
                className="text-xs text-on-surface-variant hover:text-primary inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            </div>

            {isSuccess ? (
              <div className="p-6 rounded-xl bg-secondary/10 border border-secondary/30 text-center space-y-2 animate-scale-in">
                <CheckCircle2 className="w-10 h-10 text-secondary mx-auto" />
                <h2 className="font-display font-bold text-base text-on-surface">Request Queued for Verification</h2>
                <p className="text-xs text-on-surface-variant">
                  Super Admin will validate your agency badge ID. Redirecting to sign-in...
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-[11px] font-mono uppercase text-on-surface-variant block mb-1">Full Name</label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Dr. S. Mohanty"
                      className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-mono uppercase text-on-surface-variant block mb-1">Gov Badge ID</label>
                    <input
                      required
                      value={badgeId}
                      onChange={(e) => setBadgeId(e.target.value)}
                      placeholder="OD-EOC-2041"
                      className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-2.5 text-sm font-mono text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-mono uppercase text-on-surface-variant block mb-1">Agency / Department</label>
                  <select
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                  >
                    <option value="" disabled>Select agency...</option>
                    <option value="odsma">OSDMA (Odisha State Disaster Management Authority)</option>
                    <option value="ndrf">NDRF (National Disaster Response Force)</option>
                    <option value="odraf">ODRAF (Odisha Disaster Rapid Action Force)</option>
                    <option value="health">Department of Health &amp; EMS</option>
                    <option value="police">State Police / Coastal Security</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-mono uppercase text-on-surface-variant block mb-1">Requested Role</label>
                  <select
                    required
                    value={accessRole}
                    onChange={(e) => setAccessRole(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                  >
                    <option value="" disabled>Select clearance level...</option>
                    <option value="dmo">Disaster Management Officer</option>
                    <option value="eoc_operator">EOC Operator</option>
                    <option value="rescue_coordinator">Rescue Coordinator</option>
                    <option value="observer">Observer</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-[11px] font-mono uppercase text-on-surface-variant block mb-1">Mobile Number</label>
                    <input
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-2.5 text-sm font-mono text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-mono uppercase text-on-surface-variant block mb-1">Official Email</label>
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="officer@odisha.gov.in"
                      className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 rounded-xl bg-primary hover:bg-primary/90 text-on-primary font-bold text-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? 'Submitting Authorization Request...' : 'Submit Access Request'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

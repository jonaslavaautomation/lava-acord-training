import { useState } from 'react';
import { AlertCircle, ArrowRight, Loader2, Mail, User } from 'lucide-react';
import { BrandLockup } from '../components/BrandLockup';
import { useAuth } from '../context/AuthContext';
import { isValidEmail } from '../lib/traineeLogin';

/** Trainees (VAs) sign in or register here with their email and full name. No password. */
export function TraineeStart() {
  const { traineeSignIn } = useAuth();
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const complete = isValidEmail(email) && firstName.trim() && lastName.trim();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) { setError('Please enter a valid email address, for example maria@agency.com.'); return; }
    setBusy(true); setError(null);
    try {
      await traineeSignIn({ email, firstName, lastName });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md animate-fade-in">
        <div className="flex flex-col items-center gap-3 mb-8">
          <BrandLockup size="lg" />
          <div className="text-[11px] text-muted-500 uppercase tracking-wider leading-tight">ACORD Training Simulator</div>
        </div>

        <form onSubmit={submit} className="card p-7 space-y-4" noValidate>
          <div>
            <h1 className="text-xl font-semibold text-white tracking-tight">Sign in or register</h1>
            <p className="text-sm text-muted-400 mt-1">Enter your email and full name. No password needed.</p>
          </div>

          <Field icon={<Mail className="w-4 h-4" />} label="Email (work or personal)">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254}
              className="input pl-9" placeholder="maria@agency.com" autoComplete="email" inputMode="email" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field icon={<User className="w-4 h-4" />} label="First name">
              <input value={firstName} onChange={(e) => setFirstName(e.target.value)} required maxLength={60} className="input pl-9" placeholder="Maria" autoComplete="given-name" />
            </Field>
            <Field icon={<User className="w-4 h-4" />} label="Last name">
              <input value={lastName} onChange={(e) => setLastName(e.target.value)} required maxLength={60} className="input pl-9" placeholder="Santos" autoComplete="family-name" />
            </Field>
          </div>

          {error && <div role="alert" className="flex items-start gap-2 p-3 rounded-lg bg-lava-600/10 border border-lava-600/20 text-xs text-lava-300"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</div>}

          <button type="submit" disabled={busy || !complete} className="btn-primary w-full py-3">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
            Continue
          </button>

          <ul className="text-[11px] text-muted-500 leading-relaxed space-y-1 list-disc pl-4">
            <li><span className="text-slate-300">First time?</span> This creates your account.</li>
            <li><span className="text-slate-300">Coming back?</span> Use the same email and the same name, on any computer. Your progress is saved to your account.</li>
          </ul>
          <p className="text-[11px] text-muted-600 text-center pt-1">
            Trainer or administrator? <a href="/admin" className="text-muted-400 hover:text-white underline underline-offset-2">Sign in here</a>
          </p>
        </form>
      </div>
    </div>
  );
}

function Field({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative mt-1.5">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-500">{icon}</span>
        {children}
      </div>
    </label>
  );
}

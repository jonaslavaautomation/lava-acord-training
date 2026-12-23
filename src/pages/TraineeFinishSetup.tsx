import { useState } from 'react';
import { AlertCircle, ArrowRight, Building2, GraduationCap, Loader2 } from 'lucide-react';
import { BrandLockup } from '../components/BrandLockup';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

/** One-time step after registering: the agency and trainer (used by the trainer dashboard and progress reports). */
export function TraineeFinishSetup() {
  const { profile, session, refreshProfile, signOut } = useAuth();
  const [agency, setAgency] = useState(profile?.agency_name ?? '');
  const [trainer, setTrainer] = useState(profile?.trainer_name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const meta = session?.user.user_metadata ?? {};
  const first = profile?.first_name || (meta.first_name as string | undefined) || profile?.full_name?.split(' ')[0] || '';
  const last = profile?.last_name || (meta.last_name as string | undefined) || profile?.full_name?.split(' ').slice(1).join(' ') || '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error: err } = await supabase.rpc('update_trainee_details', {
      p_first_name: first, p_last_name: last, p_agency_name: agency, p_trainer_name: trainer,
    });
    if (err) { setError('Could not save. Please try again.'); setBusy(false); return; }
    await refreshProfile();
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md animate-fade-in">
        <div className="flex flex-col items-center gap-3 mb-8">
          <BrandLockup size="lg" />
          <div className="text-[11px] text-muted-500 uppercase tracking-wider leading-tight">ACORD Training Simulator</div>
        </div>
        <form onSubmit={submit} className="card p-7 space-y-4">
          <div>
            <h1 className="text-xl font-semibold text-white tracking-tight">Welcome{first ? `, ${first}` : ''}! One last step</h1>
            <p className="text-sm text-muted-400 mt-1">Tell us your agency and trainer so your trainer can follow your progress. You only do this once.</p>
          </div>
          <Field icon={<Building2 className="w-4 h-4" />} label="Insurance agency">
            <input value={agency} onChange={(e) => setAgency(e.target.value)} required maxLength={120} className="input pl-9" placeholder="Agency you are connected with" autoComplete="organization" />
          </Field>
          <Field icon={<GraduationCap className="w-4 h-4" />} label="Trainer">
            <input value={trainer} onChange={(e) => setTrainer(e.target.value)} required maxLength={120} className="input pl-9" placeholder="Name of your trainer" />
          </Field>
          {error && <div role="alert" className="flex items-start gap-2 p-3 rounded-lg bg-lava-600/10 border border-lava-600/20 text-xs text-lava-300"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</div>}
          <button type="submit" disabled={busy || !agency.trim() || !trainer.trim()} className="btn-primary w-full py-3">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
            Start training
          </button>
          <button type="button" onClick={signOut} className="block mx-auto text-xs text-muted-400 hover:text-white">Not you? Sign out</button>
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

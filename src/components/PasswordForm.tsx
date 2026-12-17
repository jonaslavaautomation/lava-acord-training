import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const MIN_PASSWORD_LENGTH = 8;

/** New password + confirm. Used by the reset/invite screen and by Settings. */
export function PasswordForm({ submitLabel, onDone }: { submitLabel: string; onDone?: () => void }) {
  const { updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setSaved(false);
    if (password.length < MIN_PASSWORD_LENGTH) { setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`); return; }
    if (password !== confirm) { setError('The two passwords do not match.'); return; }
    setBusy(true);
    try {
      await updatePassword(password);
      setPassword(''); setConfirm(''); setSaved(true);
      onDone?.();
    } catch (err) {
      const msg = (err as Error).message;
      setError(/different from the old/i.test(msg) ? 'Choose a password different from your current one.' : msg);
    } finally {
      setBusy(false);
    }
  };

  const input = (value: string, set: (v: string) => void, placeholder: string) => (
    <div className="relative">
      <Lock className="w-4 h-4 text-muted-500 absolute left-3 top-1/2 -translate-y-1/2" />
      <input type="password" value={value} onChange={(e) => set(e.target.value)} required minLength={MIN_PASSWORD_LENGTH}
        className="input pl-9" placeholder={placeholder} autoComplete="new-password" />
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-400 uppercase tracking-wider">New password</span>
        {input(password, setPassword, `At least ${MIN_PASSWORD_LENGTH} characters`)}
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-400 uppercase tracking-wider">Confirm new password</span>
        {input(confirm, setConfirm, 'Type it again')}
      </label>
      {error && <p className="flex items-center gap-2 text-sm text-lava-300"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</p>}
      {saved && <p className="flex items-center gap-2 text-sm text-emerald-400"><CheckCircle2 className="w-4 h-4 shrink-0" /> Password saved.</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full justify-center py-2.5">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null} {submitLabel}
      </button>
    </form>
  );
}

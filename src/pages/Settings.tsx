import { User, Mail, Calendar, Users, Clock, Bell, Globe, Shield, Building2, GraduationCap } from 'lucide-react';
import { useApp } from '../AppContext';
import { Topbar } from '../components/Topbar';
import { Badge } from '../components/ui';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { PasswordForm } from '../components/PasswordForm';
import { normalizeName, traineePassword } from '../lib/traineeLogin';
import { supabase } from '../lib/supabase';

export function Settings() {
  const { student } = useApp();
  const { profile, refreshProfile, isTrainee } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [saved, setSaved] = useState(false);
  const saveName = async () => {
    const { error } = await supabase.rpc('update_my_profile', { p_full_name: name });
    if (!error) { await refreshProfile(); setSaved(true); setTimeout(() => setSaved(false), 2000); }
  };
  const [notifications, setNotifications] = useState({ email: true, reminders: true, results: true, weekly: false });
  const [theme, setTheme] = useState('dark');

  return (
    <div>
      <Topbar title="Settings" subtitle="Manage your profile and training preferences" />
      <div className="px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-[900px]">
        {/* Profile */}
        <div className="card p-6 animate-fade-in">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-lava-600 to-lava-800 flex items-center justify-center text-white text-xl font-semibold">
              {student.avatarInitials}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">{student.name}</h2>
              <p className="text-sm text-muted-400">{student.role}</p>
              <Badge variant="lava"><Users className="w-3 h-3" /> {student.cohort}</Badge>
            </div>
          </div>

          {isTrainee ? <TraineeDetailsForm /> : (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-3 rounded-lg bg-bg-base border border-line-subtle">
              <div className="flex items-center gap-2 text-xs text-muted-500 mb-1"><User className="w-4 h-4" /> Full Name</div>
              <div className="flex items-center gap-2">
                <input value={name} onChange={(e) => setName(e.target.value)} className="input text-sm py-1.5" />
                <button onClick={saveName} disabled={!name.trim() || name === profile?.full_name} className="btn-secondary text-xs py-1.5">{saved ? 'Saved' : 'Save'}</button>
              </div>
            </div>
            <SettingField icon={<Mail className="w-4 h-4" />} label="Email" value={student.email} />
            <SettingField icon={<Calendar className="w-4 h-4" />} label="Joined" value={student.joinedDate} />
            <SettingField icon={<Clock className="w-4 h-4" />} label="Training Hours" value={`${student.totalTrainingHours}h`} />
          </div>
          )}
        </div>

        {/* Notifications */}
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-5">
            <Bell className="w-4 h-4 text-lava-400" />
            <h3 className="text-sm font-semibold text-white">Notifications</h3>
          </div>
          <div className="space-y-4">
            <ToggleRow
              label="Email notifications"
              description="Receive assessment results and updates via email"
              value={notifications.email}
              onChange={(v) => setNotifications((n) => ({ ...n, email: v }))}
            />
            <ToggleRow
              label="Training reminders"
              description="Get reminded about pending modules and expiring attempts"
              value={notifications.reminders}
              onChange={(v) => setNotifications((n) => ({ ...n, reminders: v }))}
            />
            <ToggleRow
              label="Results notifications"
              description="Notify me immediately when an assessment is graded"
              value={notifications.results}
              onChange={(v) => setNotifications((n) => ({ ...n, results: v }))}
            />
            <ToggleRow
              label="Weekly progress summary"
              description="A digest of your training progress every Monday"
              value={notifications.weekly}
              onChange={(v) => setNotifications((n) => ({ ...n, weekly: v }))}
            />
          </div>
        </div>

        {/* Appearance */}
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-5">
            <Globe className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">Appearance</h3>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 rounded-lg bg-bg-base border border-line-subtle">
              <div>
                <div className="text-sm font-medium text-white">Theme</div>
                <div className="text-xs text-muted-400 mt-0.5">The platform is optimized for dark mode</div>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-bg-elevated border border-line-subtle">
                <button
                  onClick={() => setTheme('dark')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${theme === 'dark' ? 'bg-lava-600 text-white' : 'text-muted-400'}`}
                >
                  Dark
                </button>
                <button
                  onClick={() => setTheme('light')}
                  disabled
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all opacity-40 cursor-not-allowed ${theme === 'light' ? 'bg-lava-600 text-white' : 'text-muted-400'}`}
                >
                  Light
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Security: password sign-in accounts only (trainees have no password) */}
        {!isTrainee && (
          <div className="card p-6">
            <div className="flex items-center gap-2 mb-1">
              <Shield className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">Change password</h3>
            </div>
            <p className="text-xs text-muted-400 mb-4">Used to sign in at the administrator page{profile?.email ? ` as ${profile.email}` : ''}.</p>
            <div className="max-w-sm"><PasswordForm submitLabel="Save new password" /></div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Trainees (no email account) edit the details they entered on the start screen. */
function TraineeDetailsForm() {
  const { profile, refreshProfile, isEmailTrainee, session } = useAuth();
  const [d, setD] = useState({
    first: profile?.first_name ?? '', last: profile?.last_name ?? '',
    agency: profile?.agency_name ?? '', trainer: profile?.trainer_name ?? '',
  });
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const complete = d.first.trim() && d.last.trim() && d.agency.trim() && d.trainer.trim();
  const save = async () => {
    setStatus('saving');
    const { error } = await supabase.rpc('update_trainee_details', {
      p_first_name: d.first, p_last_name: d.last, p_agency_name: d.agency, p_trainer_name: d.trainer,
    });
    if (error) { setStatus('error'); return; }
    // Email + name trainees sign in with their name: keep the sign-in in step with a corrected name.
    const email = session?.user.email;
    if (isEmailTrainee && email && normalizeName(d.first, d.last) !== normalizeName(profile?.first_name ?? '', profile?.last_name ?? '')) {
      const { error: pwError } = await supabase.auth.updateUser({ password: await traineePassword(email, d.first, d.last) });
      if (pwError) {
        // Put the old name back so the trainee can still sign in.
        await supabase.rpc('update_trainee_details', { p_first_name: profile?.first_name, p_last_name: profile?.last_name, p_agency_name: d.agency, p_trainer_name: d.trainer });
        setStatus('error'); return;
      }
    }
    await refreshProfile();
    setStatus('saved'); setTimeout(() => setStatus('idle'), 2000);
  };
  const field = (key: keyof typeof d, label: string, icon: React.ReactNode) => (
    <label className="p-3 rounded-lg bg-bg-base border border-line-subtle block">
      <div className="flex items-center gap-2 text-xs text-muted-500 mb-1">{icon} {label}</div>
      <input value={d[key]} onChange={(e) => setD({ ...d, [key]: e.target.value })} className="input text-sm py-1.5" />
    </label>
  );
  return (
    <div className="space-y-3">
      {isEmailTrainee && session?.user.email && (
        <p className="flex items-start gap-2 text-xs text-muted-400">
          <Mail className="w-4 h-4 shrink-0 text-muted-500" />
          <span>You sign in with <span className="text-slate-200">{session.user.email}</span> and your first and last name. If you change your name here, use the new name next time you sign in.</span>
        </p>
      )}
      <div className="grid sm:grid-cols-2 gap-4">
        {field('first', 'First name', <User className="w-4 h-4" />)}
        {field('last', 'Last name', <User className="w-4 h-4" />)}
        {field('agency', 'Insurance agency', <Building2 className="w-4 h-4" />)}
        {field('trainer', 'Trainer', <GraduationCap className="w-4 h-4" />)}
      </div>
      <div className="flex items-center gap-3">
        <button onClick={save} disabled={!complete || status === 'saving'} className="btn-secondary text-xs py-1.5">
          {status === 'saved' ? 'Saved' : status === 'saving' ? 'Saving…' : 'Save details'}
        </button>
        {status === 'error' && <span className="text-xs text-lava-300">Could not save. Please try again.</span>}
      </div>
    </div>
  );
}

function SettingField({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="p-3 rounded-lg bg-bg-base border border-line-subtle">
      <div className="flex items-center gap-2 text-xs text-muted-500 mb-1">
        {icon} {label}
      </div>
      <div className="text-sm text-slate-200">{value}</div>
    </div>
  );
}

function ToggleRow({ label, description, value, onChange }: { label: string; description: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between p-3 rounded-lg bg-bg-base border border-line-subtle">
      <div>
        <div className="text-sm font-medium text-white">{label}</div>
        <div className="text-xs text-muted-400 mt-0.5">{description}</div>
      </div>
      <button
        onClick={() => onChange(!value)}
        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${value ? 'bg-lava-600' : 'bg-line-strong'}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${value ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );
}

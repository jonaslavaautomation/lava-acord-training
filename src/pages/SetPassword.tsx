import { BrandLockup } from '../components/BrandLockup';
import { PasswordForm } from '../components/PasswordForm';
import { useAuth } from '../context/AuthContext';

/** Shown after opening a password-reset or invite email link: choose a password before using the app. */
export function SetPassword() {
  const { session, signOut } = useAuth();
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md animate-fade-in">
        <div className="flex flex-col items-center gap-3 mb-8">
          <BrandLockup size="lg" />
          <div className="text-[11px] text-muted-500 uppercase tracking-wider leading-tight">ACORD Training Simulator</div>
        </div>
        <div className="card p-7 space-y-5">
          <div>
            <h1 className="text-xl font-semibold text-white tracking-tight">Choose your password</h1>
            <p className="text-sm text-muted-400 mt-1">
              {session?.user.email ? <>For <span className="text-slate-200">{session.user.email}</span>. </> : null}
              You'll use it to sign in at the administrator page from now on.
            </p>
          </div>
          <PasswordForm submitLabel="Save password and continue" />
          <button onClick={signOut} className="text-xs text-muted-400 hover:text-white">Cancel and sign out</button>
        </div>
      </div>
    </div>
  );
}

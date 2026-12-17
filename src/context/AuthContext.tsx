import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types';

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** True for trainees who started with their name only (Supabase anonymous session). */
  isTrainee: boolean;
  startTraining: (details: TraineeDetails) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  /** True after opening a password-reset or invite email link: the user must choose a password first. */
  needsNewPassword: boolean;
  /** Sets the signed-in user's password (reset link, invite link or Settings). */
  updatePassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export interface TraineeDetails {
  firstName: string;
  lastName: string;
  agencyName: string;
  trainerName: string;
}

const AuthContext = createContext<AuthState | null>(null);

/** Reset and invite links from Supabase emails land with "type=recovery" / "type=invite" in the address. */
const OPENED_FROM_EMAIL_LINK = typeof window !== 'undefined' && /type=(recovery|invite)/.test(window.location.hash + window.location.search);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsNewPassword, setNeedsNewPassword] = useState(OPENED_FROM_EMAIL_LINK);

  const loadProfile = useCallback(async (uid: string | undefined) => {
    if (!uid) { setProfile(null); return; }
    // The profile row is created by a database trigger on sign-up; retry briefly in case it lags.
    for (let i = 0; i < 4; i++) {
      const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
      if (data) { setProfile(data as Profile); return; }
      await new Promise((r) => setTimeout(r, 400));
    }
    setProfile(null);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session?.user.id);
      if (active) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setNeedsNewPassword(true);
      if (event === 'SIGNED_OUT') setNeedsNewPassword(false);
      setSession(s);
      // Defer DB calls out of the auth callback (supabase-js recommendation).
      setTimeout(() => { loadProfile(s?.user.id); }, 0);
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  }, []);

  const startTraining = useCallback(async (d: TraineeDetails) => {
    const clean = (v: string) => v.trim().replace(/\s+/g, ' ');
    const { error } = await supabase.auth.signInAnonymously({
      options: {
        data: {
          first_name: clean(d.firstName), last_name: clean(d.lastName),
          agency_name: clean(d.agencyName), trainer_name: clean(d.trainerName),
          full_name: `${clean(d.firstName)} ${clean(d.lastName)}`,
        },
      },
    });
    if (error) {
      if (/anonymous/i.test(error.message)) {
        throw new Error('Trainee access is not switched on yet. Please ask your administrator to enable anonymous sign-ins in Supabase.');
      }
      throw new Error(error.message);
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    if (error) throw new Error(error.message);
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error(error.message);
    setNeedsNewPassword(false);
    // Remove the one-time link details from the address bar.
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(() => loadProfile(session?.user.id), [loadProfile, session?.user.id]);

  const isStaff = profile?.role === 'trainer' || profile?.role === 'admin';
  const isAdmin = profile?.role === 'admin';
  const isTrainee = !!session?.user.is_anonymous;

  return (
    <AuthContext.Provider value={{ session, profile, loading, isStaff, isAdmin, isTrainee, signIn, startTraining, sendPasswordReset, needsNewPassword, updatePassword, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

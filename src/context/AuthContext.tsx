import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types';
import { cleanName, EMAIL_NAME_LOGIN, normalizeEmail, traineePassword } from '@/lib/traineeLogin';

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** True for trainees: email + name accounts, and older browser-only (anonymous) trainees. */
  isTrainee: boolean;
  /** True only for older browser-only trainees (no email): signing out loses their progress. */
  isGuestTrainee: boolean;
  /** True for trainees who sign in with email + name (their name is part of their sign-in). */
  isEmailTrainee: boolean;
  /** Trainee sign-in: the same email + name opens the account, a new email creates it, a different name is refused. */
  traineeSignIn: (details: TraineeSignIn) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  /** True after opening a password-reset or invite email link: the user must choose a password first. */
  needsNewPassword: boolean;
  /** Sets the signed-in user's password (reset link, invite link or Settings). */
  updatePassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export interface TraineeSignIn {
  email: string;
  firstName: string;
  lastName: string;
}

const NAME_MISMATCH = 'This email is already registered with a different name. Type your first and last name exactly as you did the first time. (Trainers and administrators sign in at the admin page.)';
const STAFF_ACCOUNT = 'This is a trainer or administrator account. Please sign in at the admin page with your password.';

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

  const traineeSignIn = useCallback(async (d: TraineeSignIn) => {
    const email = normalizeEmail(d.email);
    const first = cleanName(d.firstName);
    const last = cleanName(d.lastName);
    const password = await traineePassword(email, first, last);

    // Coming back: the same email + name opens the account.
    const attempt = await supabase.auth.signInWithPassword({ email, password });
    const error = attempt.error;
    let data = attempt.data;
    if (error && /email not confirmed/i.test(error.message)) {
      throw new Error('Your account is waiting for email confirmation. Please ask your administrator to turn off "Confirm email" in Supabase (Authentication > Sign In / Providers > Email).');
    }
    if (error) {
      // New email: create the account. An existing email with another name (or a staff password) is refused.
      const up = await supabase.auth.signUp({
        email, password,
        options: { data: { first_name: first, last_name: last, full_name: `${first} ${last}`, login: EMAIL_NAME_LOGIN } },
      });
      if (up.error) {
        if (/already|registered|exists/i.test(up.error.message)) throw new Error(NAME_MISMATCH);
        if (/signups? not allowed|disabled/i.test(up.error.message)) throw new Error('New sign-ups are switched off. Please ask your administrator to allow new users in Supabase.');
        throw new Error(up.error.message);
      }
      // With email confirmation on, Supabase answers an existing email with a placeholder user and no identities.
      if (up.data.user && (up.data.user.identities ?? []).length === 0) throw new Error(NAME_MISMATCH);
      if (!up.data.session) {
        throw new Error('Your account was created, but it needs email confirmation first. Please ask your administrator to turn off "Confirm email" in Supabase (Authentication > Sign In / Providers > Email).');
      }
      data = { user: up.data.user!, session: up.data.session } as typeof data;
    }

    // Only trainee accounts open this way; staff use their password at /admin.
    const { data: me } = await supabase.from('profiles').select('role').eq('id', data.user!.id).maybeSingle();
    if (me && me.role !== 'student') {
      await supabase.auth.signOut();
      throw new Error(STAFF_ACCOUNT);
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    if (error) throw new Error(error.message);
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    // A real password ends email + name sign-in for this account (e.g. a trainee promoted to trainer).
    const { error } = await supabase.auth.updateUser({ password, data: { login: 'password' } });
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
  const isGuestTrainee = !!session?.user.is_anonymous;
  const isEmailTrainee = !isGuestTrainee && session?.user.user_metadata?.login === EMAIL_NAME_LOGIN && profile?.role === 'student';
  const isTrainee = isGuestTrainee || isEmailTrainee;

  return (
    <AuthContext.Provider value={{ session, profile, loading, isStaff, isAdmin, isTrainee, isGuestTrainee, isEmailTrainee, signIn, traineeSignIn, sendPasswordReset, needsNewPassword, updatePassword, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

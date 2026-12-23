/**
 * Trainee sign-in with email + full name (owner's choice: no password for trainees).
 *
 * Under the hood each trainee is a normal Supabase email account whose password is derived from their email and
 * name. So the same email + the same name opens the same account (and its progress) on any computer, and the same
 * email with a different name is refused. Trainer and admin accounts have real passwords, so this page can't
 * open them. Anyone who knows a trainee's email and name can open that trainee's training: acceptable for
 * training progress, which is why staff never sign in this way.
 */

/** user_metadata.login of accounts created here. */
export const EMAIL_NAME_LOGIN = 'email-name';

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
/** Case, extra spaces and accents in different forms don't matter: "maria  santos" = "Maria Santos". */
export const normalizeName = (first: string, last: string) =>
  `${first} ${last}`.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
export const cleanName = (s: string) => s.trim().replace(/\s+/g, ' ');

/** The account password for this email + name (never shown or stored). */
export async function traineePassword(email: string, first: string, last: string): Promise<string> {
  const text = `lava-acord-trainee-v1|${normalizeEmail(email)}|${normalizeName(first, last)}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  // A fixed prefix keeps it valid under any Supabase password-strength setting (upper, lower, digit, symbol).
  return `Lv#1${hex}`;
}

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

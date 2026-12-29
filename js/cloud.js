// cloud.js — everything that talks to Supabase: accounts (username + password)
// and reading/writing the synced data. The sync *logic* lives in sync.js.

import { SUPABASE_URL, SUPABASE_ANON_KEY, USERNAME_EMAIL_DOMAIN } from '../config.js';

export const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
export const PASSWORD_MIN = 8;

export function isConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function libraryLoaded() {
  return typeof window !== 'undefined' && window.supabase && typeof window.supabase.createClient === 'function';
}

let client = null;

export function getClient() {
  if (client) return client;
  if (!isConfigured() || !libraryLoaded()) return null;
  client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return client;
}

// "alice" -> "alice@tangocho.invalid". Supabase needs an e-mail-shaped
// identifier; nothing is ever sent to it.
export function emailFor(username) {
  return `${String(username).trim().toLowerCase()}@${USERNAME_EMAIL_DOMAIN}`;
}

export function validateUsername(username) {
  if (!username) return 'Choose a username.';
  if (!USERNAME_RE.test(username)) return 'Usernames are 3–20 letters, numbers or underscores.';
  return '';
}

export function validatePassword(password) {
  if (!password) return 'Enter a password.';
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  return '';
}

// Turn Supabase / network errors into short, human sentences.
export function friendlyError(err) {
  const raw = (err && (err.message || err.error_description || err.msg)) || (typeof err === 'string' ? err : '');
  const msg = String(raw).toLowerCase();
  const status = err && (err.status || err.statusCode);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (offline || msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed') || msg.includes('network request failed')) {
    return 'No connection. Check your internet and try again.';
  }
  if (status === 429 || msg.includes('rate limit') || msg.includes('too many requests') || msg.includes('over_request_rate_limit')) {
    return 'Too many attempts. Wait a few minutes, then try again.';
  }
  if (msg.includes('invalid login credentials') || msg.includes('invalid credentials') || msg.includes('invalid_credentials')) {
    return 'Wrong username or password.';
  }
  if (msg.includes('already registered') || msg.includes('already been registered') || msg.includes('already exists') || msg.includes('user_already_exists')) {
    return 'That username is taken. Try another one.';
  }
  if (msg.includes('email rate limit') || msg.includes('over_email_send_rate_limit') || msg.includes('error sending confirmation')) {
    return 'Sign-ups are blocked because this site still requires e-mail confirmation. The person hosting it needs to turn off "Confirm email" in Supabase (README, step 3).';
  }
  if (msg.includes('email not confirmed') || msg.includes('email_not_confirmed')) {
    return 'This site still requires e-mail confirmation. The person hosting it needs to turn off "Confirm email" in Supabase (README, step 3).';
  }
  if (msg.includes('password should') || msg.includes('weak password') || msg.includes('weak_password') || msg.includes('password is too')) {
    return 'That password is too weak for this server. Try a longer one with more variety.';
  }
  if (msg.includes('unable to validate email') || msg.includes('invalid email') || msg.includes('email address') && msg.includes('invalid')) {
    return 'The server rejected the username format. The host may need to change USERNAME_EMAIL_DOMAIN in config.js.';
  }
  if (msg.includes('database error')) {
    return 'The database rejected the sign-up. Has supabase/schema.sql been run? (README, step 2)';
  }
  if (msg.includes('should be different') || msg.includes('same password') || msg.includes('same_password')) {
    return 'The new password must be different from the current one.';
  }
  if (msg.includes('signups not allowed') || msg.includes('signup_disabled')) {
    return 'New accounts are switched off on this site.';
  }
  if (msg.includes('jwt') || msg.includes('not signed in') || status === 401) {
    return 'Your session expired. Please log in again.';
  }
  if (msg.includes('permission denied') || status === 403 || msg.includes('row-level security')) {
    return 'The database refused the request. Check that supabase/schema.sql was run completely.';
  }
  return raw ? String(raw) : 'Something went wrong.';
}

// ---------------------------------------------------------------------------
// accounts
// ---------------------------------------------------------------------------

export async function signUp(username, password) {
  const sb = getClient();
  const { data, error } = await sb.auth.signUp({
    email: emailFor(username),
    password,
    options: { data: { username } },
  });
  if (error) throw error;
  if (!data.session) {
    // Supabase only withholds the session when e-mail confirmation is on.
    throw new Error('Email not confirmed');
  }
  return data.session.user;
}

export async function signIn(username, password) {
  const sb = getClient();
  const { data, error } = await sb.auth.signInWithPassword({ email: emailFor(username), password });
  if (error) throw error;
  return data.user;
}

// Signs out this device only; other devices stay logged in.
export async function signOut() {
  const sb = getClient();
  if (!sb) return;
  const { error } = await sb.auth.signOut({ scope: 'local' });
  if (error) throw error;
}

export async function changePassword(username, currentPassword, newPassword) {
  const sb = getClient();
  // Prove the current password before changing anything.
  const { error: checkError } = await sb.auth.signInWithPassword({ email: emailFor(username), password: currentPassword });
  if (checkError) {
    const e = new Error('Invalid login credentials');
    e.cause = checkError;
    throw e;
  }
  const { error } = await sb.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function getSession() {
  const sb = getClient();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session || null;
}

export function onAuthChange(callback) {
  const sb = getClient();
  if (!sb) return () => {};
  const { data } = sb.auth.onAuthStateChange((event, session) => callback(event, session));
  return () => data.subscription.unsubscribe();
}

export function usernameOf(user) {
  const meta = (user && user.user_metadata) || {};
  if (typeof meta.username === 'string' && meta.username) return meta.username;
  if (user && typeof user.email === 'string') return user.email.split('@')[0];
  return 'you';
}

// If the Supabase library itself could not load (first visit while offline),
// the saved session can still tell us who was logged in on this device.
export function readStoredUser() {
  try {
    const ref = new URL(SUPABASE_URL).hostname.split('.')[0];
    const raw = localStorage.getItem(`sb-${ref}-auth-token`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const user = parsed && parsed.user;
    return user && user.id ? user : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// data
// ---------------------------------------------------------------------------

export async function fetchProfile(uid) {
  const sb = getClient();
  const { data, error } = await sb.from('profiles').select('username, settings, settings_ts').eq('id', uid).maybeSingle();
  if (error) throw error;
  return data || null;
}

// The profile is normally created by a database trigger at sign-up. This is
// the fallback for projects where the trigger was not installed.
export async function ensureProfile(user) {
  const existing = await fetchProfile(user.id);
  if (existing) return existing;
  const sb = getClient();
  const { data, error } = await sb
    .from('profiles')
    .insert({ id: user.id, username: usernameOf(user) })
    .select('username, settings, settings_ts')
    .single();
  if (error) {
    if (String(error.code) === '23505') return fetchProfile(user.id); // created meanwhile
    throw error;
  }
  return data;
}

// Only overwrites when our change is newer than what the server has.
export async function pushSettings(uid, settings, ts) {
  const sb = getClient();
  const { error } = await sb.from('profiles').update({ settings, settings_ts: ts }).eq('id', uid).lt('settings_ts', ts);
  if (error) throw error;
}

export async function pushReviewOps(ops) {
  const sb = getClient();
  const { error } = await sb.rpc('apply_review_ops', { ops });
  if (error) throw error;
}

export async function pullReviewItems(sinceIso) {
  const sb = getClient();
  let query = sb
    .from('review_items')
    .select('card_id, marked, client_ts, synced_at')
    .order('synced_at', { ascending: true })
    .limit(5000);
  if (sinceIso) query = query.gt('synced_at', sinceIso);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

// ============================================================================
//  Tangochō — configuration
//  Accounts are OFF while these are empty: the app opens straight away and saves
//  progress in the browser. To turn accounts on, fill in the two values below from your Supabase project
//  (Dashboard → Project Settings → API). See README.md, step 4.
// ============================================================================

// Your project URL, e.g. 'https://abcdefghijklmnop.supabase.co'
export const SUPABASE_URL = '';

// The "anon" / "publishable" key. This key is designed to be public: it only
// lets the browser talk to the database through the Row Level Security rules
// in supabase/schema.sql. NEVER put the "service_role" / secret key here.
export const SUPABASE_ANON_KEY = '';

// Usernames are turned into pretend e-mail addresses for the login system
// (e.g. "alice" → "alice@tangocho.vercel.app"). Nothing is ever e-mailed; the
// domain is simply the app's own address, which receives no mail. Supabase
// rejects reserved names such as ".invalid" or "example.com", so use a real-
// looking domain you control. Do not change this once people have signed up.
export const USERNAME_EMAIL_DOMAIN = 'tangocho.vercel.app';

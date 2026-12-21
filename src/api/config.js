// Public Supabase connection details. The publishable (anon) key is meant to be in the browser:
// what each visitor may read or write is enforced by row level security in supabase/schema.sql.
// Build-time env vars (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) override these.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://chdzyvyvdypmjgupyrvg.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_f4sdNst38X-mSxc3iB3jxA_Hv6bt7fY';

// Google sign-in with Google's own button (Google Identity Services): Google then shows the site's name and address,
// not the Supabase address. The client must list the site's address under "Authorized JavaScript origins" in Google Cloud;
// on other addresses (local preview, the old github.io address) the site falls back to the redirect sign-in.
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '557522235345-4j5uok6s0bofqh2gcskpvstjtle8mm7c.apps.googleusercontent.com';
// iPhone/iPad sign in through a full-page trip to Google that comes back here (supabase/functions/google-login).
export const GOOGLE_LOGIN_URI = `${SUPABASE_URL}/functions/v1/google-login`;
export const GOOGLE_BUTTON_HOSTS = ['nafalhaasimon.co.il', 'www.nafalhaasimon.co.il'];

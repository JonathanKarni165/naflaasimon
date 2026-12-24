// נפל האסימון: return address for "המשך עם Google" on iPhone and iPad.
// There the site opens Google's sign-in in the same tab (redirect mode) instead of a pop-up, which iOS often leaves
// on a blank white page. Google then POSTs the signed ID token here; this sends the browser straight back to the
// site with the token in the address fragment (#gis=...). The fragment never reaches any server; the page passes the
// token to Supabase with the one-time nonce it kept in sessionStorage, so a token posted by anyone else is refused.
// Deploy with JWT verification off (Google calls it without a Supabase key), and add
// https://<ref>.supabase.co/functions/v1/google-login to "Authorized redirect URIs" of the Google OAuth client.
const SITE = 'https://nafalhaasimon.co.il';
const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

Deno.serve(async (req) => {
  let credential = '';
  if (req.method === 'POST') {
    const form = await req.formData().catch(() => null);
    credential = String(form?.get('credential') || '');
  }
  const ok = credential.length < 8000 && JWT.test(credential);
  const to = `${SITE}/#${ok ? `gis=${credential}` : 'gis_error=1'}`;
  return new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
});

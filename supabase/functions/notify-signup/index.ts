// נפל האסימון: tells the site admin (nafalaasimon@gmail.com, or ADMIN_EMAIL) that a new account was opened.
// Called by the database when a profile is created (supabase/signup-notify.sql). Each account is mailed at most once
// (profiles.signup_notified_at); a notice also lists anyone a failed call missed. Tutor profiles have their own mail (notify-tutor).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { SITE, esc, layout, button, send } from '../_shared/mail.ts';

const env = (k: string) => Deno.env.get(k) || '';
const ADMIN = () => env('ADMIN_EMAIL') || 'nafalaasimon@gmail.com';
const when = (iso: string) => new Date(iso).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const { id } = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(String(id || ''))) return new Response('bad request', { status: 400 });
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const now = new Date();
  try {
    // Everyone not mailed yet (last 2 days), this account included; mark them in one go.
    const since = new Date(now.getTime() - 2 * 24 * 3600 * 1000).toISOString();
    const { data: rows } = await db.from('profiles').update({ signup_notified_at: now.toISOString() })
      .is('signup_notified_at', null).gt('created_at', since).eq('is_admin', false)
      .select('id, name, email, created_at');
    const list = (rows || []).sort((a: any, b: any) => a.created_at.localeCompare(b.created_at));
    if (!list.length) return new Response('nothing to send', { status: 200 });
    const { count: total } = await db.from('profiles').select('id', { count: 'exact', head: true }).eq('is_admin', false);

    const one = list.length === 1;
    const subject = one ? `נרשם/ה חדש/ה לאתר: ${list[0].name || list[0].email}` : `${list.length} נרשמים חדשים לאתר`;
    const link = `${SITE}panel-stats/`;
    const rowsHtml = list.map((p: any) => `<tr>
      <td style="padding:8px 0;border-bottom:1px solid #EFE8D6"><b>${esc(p.name || 'בלי שם')}</b><br><span dir="ltr" style="color:#4F4644;font-size:14px">${esc(p.email || '')}</span></td>
      <td style="padding:8px 0;border-bottom:1px solid #EFE8D6;color:#7D7976;font-size:14px;white-space:nowrap;text-align:left">${esc(when(p.created_at))}</td></tr>`).join('');
    const html = layout(subject, `
      <p>${one ? 'חשבון חדש נפתח בנפל האסימון:' : `${list.length} חשבונות חדשים נפתחו בנפל האסימון:`}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 14px">${rowsHtml}</table>
      <p style="margin:0;color:#4F4644">סך הכל באתר עכשיו: <b>${total ?? '?'}</b> חשבונות. מי שיפתח פרופיל מורה יגיע אליכם גם במייל נפרד לאישור.</p>
      ${button(link, 'לסטטיסטיקות באתר')}`, 'קיבלת את המייל כי את/ה מנהל/ת באתר נפל האסימון.');
    const text = `${one ? 'חשבון חדש נפתח' : `${list.length} חשבונות חדשים נפתחו`} בנפל האסימון:\n\n${list.map((p: any) => `${p.name || 'בלי שם'} · ${p.email || ''} · ${when(p.created_at)}`).join('\n')}\n\nסך הכל באתר: ${total ?? '?'} חשבונות.\n${link}`;
    await send({ to: ADMIN(), subject, html, text });
    return new Response('sent', { status: 200 });
  } catch (e) {
    console.error(e);
    return new Response('mail failed', { status: 502 });
  }
});

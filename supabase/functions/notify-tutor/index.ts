// נפל האסימון: emails about a tutor profile's approval state.
// - a new (or re-submitted) profile waits for approval → mail to the site admin;
// - the admin approved or rejected it → mail to the tutor.
// Called by the database (supabase/tutor-notify.sql) when tutors.approval changes. Each state is mailed once:
// claim_tutor_notice() records the last state mailed, so calling the public URL again sends nothing.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { SITE, esc, layout, button, quote, send } from '../_shared/mail.ts';

const env = (k: string) => Deno.env.get(k) || '';
const ADMIN = () => env('ADMIN_EMAIL') || 'nafalaasimon@gmail.com';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const { tutor_id } = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(String(tutor_id || ''))) return new Response('missing tutor_id', { status: 400 });
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: rows, error } = await db.rpc('claim_tutor_notice', { t: tutor_id });
  const t = Array.isArray(rows) ? rows[0] : rows;
  if (error || !t) return new Response('nothing to send', { status: 200 });
  const first = String(t.name || '').split(' ')[0];

  try {
    if (t.approval === 'pending') {
      // Opens the admin panel with this tutor's details already open, ready to approve (after signing in as admin).
      const link = `${SITE}panel-admin/?approve=${t.id}`;
      const subject = `מורה חדש מחכה לאישור: ${t.name}`;
      const text = `${t.name} ${t.resubmitted ? 'תיקן/ה את הפרופיל ושלח/ה אותו שוב' : 'פתח/ה פרופיל מורה'} והפרופיל מחכה לאישור.\n\nמקצועות: ${(t.subjects || []).join(', ')}\n\nלבדיקה ואישור: ${link}`;
      const html = layout(subject, `<p><b>${esc(t.name)}</b> ${t.resubmitted ? 'תיקן/ה את הפרופיל ושלח/ה אותו שוב' : 'פתח/ה פרופיל מורה'}, והוא לא מופיע באתר עד שתאשרו.</p>
        <p>מקצועות: ${esc((t.subjects || []).join(', ') || 'לא צוינו')}</p>${t.headline ? quote(t.headline) : ''}${button(link, 'לבדיקה ואישור')}`, 'קיבלת את המייל כי את/ה מנהל/ת באתר נפל האסימון.');
      await send({ to: ADMIN(), subject, html, text });
    } else if (t.approval === 'approved' || t.approval === 'rejected') {
      if (!t.owner_id) return new Response('no owner', { status: 200 });
      const to = (await db.auth.admin.getUserById(t.owner_id)).data?.user?.email;
      if (!to) return new Response('no email', { status: 200 });
      const ok = t.approval === 'approved';
      const link = ok ? `${SITE}tutor/${t.id}/` : `${SITE}panel/`;
      const subject = ok ? 'הפרופיל שלך אושר ומופיע באתר' : 'הפרופיל שלך צריך תיקון';
      const text = ok
        ? `היי ${first},\n\nהפרופיל שלך בנפל האסימון אושר, ותלמידים כבר יכולים למצוא אותך בחיפוש ולשלוח פניות.\nעכשיו אפשר גם לפתוח קבוצות למידה מהפאנל.\n\nהפרופיל שלך: ${link}`
        : `היי ${first},\n\nבדקנו את הפרופיל שלך ועוד לא אישרנו אותו.${t.reject_reason ? `\nהסיבה: ${t.reject_reason}` : ''}\n\nאפשר לתקן ולשמור בפאנל, והפרופיל יחזור לבדיקה: ${link}`;
      const html = ok
        ? layout(subject, `<p>היי ${esc(first)},</p><p>הפרופיל שלך <b>אושר</b>, ותלמידים כבר יכולים למצוא אותך בחיפוש ולשלוח לך פניות. מעכשיו אפשר גם לפתוח קבוצות למידה ומרתונים מהפאנל.</p>${button(link, 'לפרופיל שלי')}`, 'קיבלת את המייל כי פתחת פרופיל מורה בנפל האסימון.')
        : layout(subject, `<p>היי ${esc(first)},</p><p>בדקנו את הפרופיל שלך ועוד לא אישרנו אותו.</p>${t.reject_reason ? quote(t.reject_reason) : ''}<p>אפשר לתקן את הפרטים ולשמור בפאנל, והפרופיל יחזור לבדיקה.</p>${button(link, 'לתיקון בפאנל')}`, 'קיבלת את המייל כי פתחת פרופיל מורה בנפל האסימון.');
      await send({ to, subject, html, text });
    }
  } catch (e) { console.error(e); return new Response('send failed', { status: 500 }); }
  return new Response('sent', { status: 200 });
});

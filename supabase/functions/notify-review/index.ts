// נפל האסימון: emails a tutor when a student writes them a new review.
// Called by the database right after a review is added (supabase/review-email.sql). Each review is mailed at most once
// (notified_at) and only within 10 minutes of being written. Sending (Resend) lives in ../_shared/mail.ts.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { SITE, esc, layout, button, quote, send } from '../_shared/mail.ts';

const env = (k: string) => Deno.env.get(k) || '';
// Same smoothing as the site's search (src/lib/ranking.js): every tutor starts with 2 virtual reviews of 4.5.
const PRIOR_WEIGHT = 2, PRIOR_MEAN = 4.5;
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const { id } = await req.json().catch(() => ({}));
  if (!id) return new Response('bad request', { status: 400 });
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const now = new Date();
  const since = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
  try {
    const { data: r } = await db.from('reviews').update({ notified_at: now.toISOString() })
      .eq('id', id).is('notified_at', null).gt('created_at', since)
      .select('id, rating, text, user_name, tutor_id, tutors(name, owner_id, is_example)').maybeSingle();
    if (!r) return new Response('nothing to send', { status: 200 });
    const t = (r as any).tutors;
    if (!t?.owner_id || t.is_example) return new Response('no tutor account', { status: 200 });
    const to = (await db.auth.admin.getUserById(t.owner_id)).data?.user?.email || '';
    if (!to) return new Response('no recipient', { status: 200 });

    const { data: all } = await db.from('reviews').select('rating').eq('tutor_id', (r as any).tutor_id);
    const n = (all || []).length || 1;
    const sum = (all || []).reduce((a: number, x: any) => a + Number(x.rating || 0), 0) || Number((r as any).rating);
    const avg = sum / n;
    const weighted = (PRIOR_WEIGHT * PRIOR_MEAN + sum) / (PRIOR_WEIGHT + n);

    const first = String(t.name || '').split(' ')[0];
    const student = String((r as any).user_name || 'תלמיד/ה').split(' ')[0];
    const rating = Number((r as any).rating);
    const link = `${SITE}#tutor-${(r as any).tutor_id}`;
    const subject = `קיבלת ביקורת חדשה: ${rating} כוכבים`;
    const avgTxt = avg.toFixed(1), wTxt = weighted.toFixed(2);
    const txt = String((r as any).text || '').trim();
    const html = layout(subject, `
      <p>היי ${esc(first)},</p>
      <p><b>${esc(student)}</b> כתב/ה עליך ביקורת בנפל האסימון:</p>
      <div style="font-size:26px;letter-spacing:3px;color:#C9A43C;line-height:1.2;margin:6px 0" aria-label="${rating} מתוך 5">${stars(rating)}</div>
      ${txt ? quote(txt) : ''}
      <div style="background:#FBF6E3;border:1.5px solid #DFC166;border-radius:12px;padding:14px 16px;margin:18px 0 6px">
        <div style="font-weight:bold;margin-bottom:6px">מה זה אומר בשבילך</div>
        <div>יש לך עכשיו <b>${n}</b> ${n === 1 ? 'ביקורת' : 'ביקורות'}, בממוצע <b>${avgTxt}</b>. הביקורת מופיעה בפרופיל שלך, וכל תלמיד שנכנס אליו רואה אותה.</div>
        <div style="margin-top:8px">בחיפוש אנחנו משתמשים בדירוג משוקלל, שמתחיל כאילו יש לכל מורה שתי ביקורות של 4.5. ככה ביקורת אחת לא מקפיצה ולא מפילה אף אחד. הדירוג המשוקלל שלך עכשיו: <b>${wTxt}</b>. המיקום בחיפוש תלוי גם בהתאמה למה שחיפשו, בפניות, בתלמידים שסימנת ובמרחק.</div>
        <div style="margin-top:8px">רוצים עוד ביקורות? אחרי שיעור, סמנו בפאנל "נקבע שיעור", ואנחנו נזכיר לתלמיד לכתוב ביקורת.</div>
      </div>
      ${button(link, 'לפרופיל שלי')}
      <p style="margin:16px 0 0;font-size:14px;color:#4F4644">הביקורת לא נכונה או פוגענית? השיבו למייל הזה ונבדוק.</p>`,
      'קיבלת את המייל כי יש לך פרופיל מורה בנפל האסימון.');
    const text = `היי ${first},\n\n${student} כתב/ה עליך ביקורת בנפל האסימון: ${rating} מתוך 5 כוכבים.\n${txt ? `\n"${txt}"\n` : ''}\nיש לך עכשיו ${n} ביקורות, בממוצע ${avgTxt}. בחיפוש אנחנו משתמשים בדירוג משוקלל (כאילו יש לכל מורה שתי ביקורות של 4.5), והדירוג המשוקלל שלך עכשיו ${wTxt}. המיקום תלוי גם בהתאמה לחיפוש, בפניות, בתלמידים שסימנת ובמרחק.\n\nלפרופיל שלך: ${link}\n\nהביקורת לא נכונה או פוגענית? השיבו למייל הזה ונבדוק.`;
    await send({ to, subject, html, text });
    return new Response('sent', { status: 200 });
  } catch (e) {
    console.error(e);
    return new Response('mail failed', { status: 502 });
  }
});

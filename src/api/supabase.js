// Real backend: Supabase (Postgres + Google sign-in + storage). Same interface as api/demo.js.
import { MESSAGES } from '../lib/moderation.js';
import { cleanPhone } from '../lib/format.js';
import { createClient } from '@supabase/supabase-js';
import { cityByName } from '../data/constants.js';
import { coursesFromLegacy } from '../data/topics.js';

import { SUPABASE_URL, SUPABASE_KEY, GOOGLE_CLIENT_ID, GOOGLE_BUTTON_HOSTS, GOOGLE_LOGIN_URI } from './config.js';

// PKCE: the sign-in result comes back as ?code=... in the query string. The default (implicit) flow appends
// #access_token=... to the address, which collides with this site's #hash routes and silently drops the login.
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: 'pkce' } });
// Version of the terms a person agreed to; bump it when the terms change materially.
const TERMS_VERSION = '2026-11-24';

export const mode = 'supabase';
export const demoUsers = [];

let user = null;
const listeners = new Set();

async function loadProfile(session) {
  if (!session?.user) return null;
  const u = session.user;
  const cols = 'name, is_admin, avatar, phone, birth_date, area, profile_done, whatsapp_optin';
  let { data, error } = await sb.from('profiles').select(cols).eq('id', u.id).maybeSingle();
  // Before supabase/accounts.sql (or contact.sql) has run some columns don't exist yet.
  if (error) ({ data } = await sb.from('profiles').select('name, is_admin, avatar').eq('id', u.id).maybeSingle());
  // The site mailbox is an admin even before its profile row says so (see is_admin() in accounts.sql).
  const { data: adminFlag } = await sb.rpc('is_admin');
  return {
    id: u.id, email: u.email, phone: data?.phone || '',
    name: data?.name || u.user_metadata?.full_name || u.email,
    avatar: data?.avatar || u.user_metadata?.avatar_url || null,
    birthDate: data?.birth_date || '', area: data?.area || '',
    profileDone: data ? data.profile_done !== false : true,
    whatsappOptin: !!data?.whatsapp_optin,
    isAdmin: !!(data?.is_admin || adminFlag),
  };
}

// Profile loads can finish out of order (e.g. accepting the terms fires an auth event while the welcome form is being saved).
// Only the newest load may set the user, and a save cancels loads that started before it, so a stale read can't bring
// back "profile not done" and reopen the welcome form. Setting up the account is one-way (the database enforces it too).
let loadSeq = 0;
async function refreshUser(session) {
  const seq = ++loadSeq;
  const next = await loadProfile(session);
  if (seq !== loadSeq) return;
  if (next && user && next.id === user.id && user.profileDone) next.profileDone = true;
  user = next;
  listeners.forEach((cb) => cb(user));
}
// Back from Google on iPhone/iPad (see supabase/functions/google-login): the address ends in #gis=<token>. The token is
// taken off the address at once, then exchanged for a session with the nonce this tab saved before leaving.
// Any failure shows a message on the site (event 'naflaasimon:auth-error') instead of leaving the person stuck.
export const GIS_NONCE_KEY = 'naflaasimon-gis-nonce';
let authErr = null; // kept until the site is up to show it (it can fail before React has started)
const authFail = (text) => { authErr = text; window.dispatchEvent(new Event('naflaasimon:auth-error')); };
async function finishGoogleRedirect() {
  const h = window.location.hash || '';
  if (!h.startsWith('#gis')) return;
  const token = new URLSearchParams(h.slice(1)).get('gis');
  history.replaceState(null, '', window.location.pathname + window.location.search);
  let nonce = null;
  try { nonce = sessionStorage.getItem(GIS_NONCE_KEY); sessionStorage.removeItem(GIS_NONCE_KEY); } catch { /* private mode */ }
  if (!token || !nonce) { authFail('הכניסה עם Google לא הושלמה. נסו שוב, ואם זה חוזר אפשר להיכנס עם מייל וסיסמה.'); return; }
  const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token, nonce });
  if (error) authFail('הכניסה עם Google לא הצליחה. נסו שוב בעוד רגע, ואם זה חוזר אפשר להיכנס עם מייל וסיסמה.');
}
const ready = finishGoogleRedirect().catch(() => authFail('הכניסה עם Google נכשלה. נסו שוב.'))
  .then(() => sb.auth.getSession()).then(({ data }) => refreshUser(data.session));
// "שכחתי סיסמה": the link in the mail signs the person in with a recovery session. The site then asks for a new password
// (NewPasswordDialog in components/ui.jsx); without this the person was just signed in and never chose a password.
let recovering = false;
sb.auth.onAuthStateChange((e, session) => {
  if (e === 'PASSWORD_RECOVERY') { recovering = true; window.dispatchEvent(new Event('naflaasimon:recovery')); }
  setTimeout(() => refreshUser(session), 0);
});

function authError(e) {
  const m = (e.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'המייל או הסיסמה לא נכונים';
  if (m.includes('not confirmed')) return 'NOT_CONFIRMED';
  if (m.includes('already registered')) return 'המייל הזה כבר רשום. נסו להיכנס, או לחצו על "שכחתי סיסמה"';
  if (m.includes('pwned') || m.includes('leaked')) return 'הסיסמה הזאת הופיעה בדליפות מידע. בחרו סיסמה אחרת';
  if (m.includes('password')) return 'הסיסמה צריכה לפחות 8 תווים, עם אות באנגלית ומספר';
  if (m.includes('rate limit') || m.includes('too many')) return 'נשלחו הרבה בקשות. נסו שוב בעוד כמה דקות';
  return e.message || 'משהו השתבש, נסו שוב';
}

export const auth = {
  current: () => user,
  /** A sign-in failure to show once (see finishGoogleRedirect). */
  takeError() { const t = authErr; authErr = null; return t; },
  ready,
  onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
  // Google's own button signs in on the page itself (no trip through the Supabase address); see GoogleButton in components/ui.jsx.
  google: { clientId: GOOGLE_CLIENT_ID, hosts: GOOGLE_BUTTON_HOSTS, loginUri: GOOGLE_LOGIN_URI, nonceKey: GIS_NONCE_KEY },
  async signInWithGoogleIdToken(token, nonce) {
    const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token, nonce });
    if (error) throw new Error(authError(error));
  },
  async signInWithGoogle() {
    // Google always returns to the site's home address (the one allowed in Supabase); the page you were on is restored after sign-in.
    try { sessionStorage.setItem('naflaasimon-oauth-return', window.location.pathname); } catch { /* private mode */ }
    const redirectTo = window.location.origin + import.meta.env.BASE_URL;
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) throw error;
  },
  /** Sign-up with email + password. Supabase mails a confirmation link; the account works once it is clicked. */
  async signUpEmail({ email, password, name, phone, birthDate, area }) {
    const emailRedirectTo = window.location.origin + import.meta.env.BASE_URL;
    const data = { full_name: name || '', signup_form: 'true', terms_accepted: TERMS_VERSION, terms_accepted_at: new Date().toISOString(), ...(phone ? { phone: cleanPhone(phone) } : {}), ...(birthDate ? { birth_date: birthDate } : {}), ...(area ? { area } : {}) };
    const { data: res, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo, data } });
    if (error) throw new Error(authError(error));
    return { needsConfirm: !res.session };
  },
  /** Records agreement to the terms in the account's metadata (no table change needed). */
  async acceptTerms() {
    const { error } = await sb.auth.updateUser({ data: { terms_accepted: TERMS_VERSION, terms_accepted_at: new Date().toISOString() } });
    if (error) throw new Error(authError(error));
  },
  async signInEmail({ email, password }) {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      const msg = authError(error);
      const err = new Error(msg === 'NOT_CONFIRMED' ? 'צריך לאשר את המייל קודם. חפשו את מייל האימות שלנו (גם בספאם), או בקשו מייל חדש' : msg);
      if (msg === 'NOT_CONFIRMED') err.code = 'not_confirmed';
      throw err;
    }
  },
  /** Sends the confirmation email again (for an account that was never confirmed). */
  async resendConfirm(email) {
    const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL } });
    if (error) throw new Error(authError(error));
  },
  async resetPassword(email) {
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + import.meta.env.BASE_URL });
    if (error) throw new Error(authError(error));
  },
  isRecovering: () => recovering,
  /** Sets a new password for the signed-in account (after a recovery link). */
  async updatePassword(password) {
    const { error } = await sb.auth.updateUser({ password });
    if (error) {
      if ((error.message || '').toLowerCase().includes('different from the old')) throw new Error('הסיסמה החדשה צריכה להיות שונה מהקודמת');
      throw new Error(authError(error));
    }
    recovering = false;
  },
  async signOut() { await sb.auth.signOut(); user = null; listeners.forEach((cb) => cb(null)); },
};

function need() { if (!user) throw new Error('צריך להתחבר כדי לעשות את זה'); return user; }
function check({ data, error }) {
  if (error) {
    const m = error.message || '';
    const mod = m.match(/moderation: (\w+)/);
    if (mod) { const err = new Error(MESSAGES[mod[1]] || MESSAGES.profanity); err.field = error.details || ''; throw err; }
    if (m.includes('rate limit')) throw new Error('שלחתם הרבה הודעות בזמן קצר. נסו שוב מאוחר יותר');
    if (m.includes('group full')) throw new Error('הקבוצה מלאה');
    if (m.includes('duplicate')) throw new Error('כבר נרשמתם');
    if (m.includes('login required')) throw new Error('צריך להתחבר כדי לעשות את זה');
    if (m.includes('cannot join your own group')) throw new Error('אי אפשר להצטרף לקבוצה של עצמכם');
    if (m.includes('tutor details required')) throw new Error('חסרים פרטי חובה למורה: ' + (m.split('required:')[1] || 'שם, טלפון, כתובת, תאריך לידה ותמונה').trim());
    if (m.includes('cannot contact yourself')) throw new Error('אי אפשר לשלוח פנייה לעצמכם');
    if (m.includes('example tutor')) throw new Error('זה פרופיל לדוגמה, ואי אפשר לפנות אליו או להירשם לקבוצה שלו');
    if (m.includes('not allowed')) throw new Error('אין הרשאה');
    if (m.includes('active group seats')) throw new Error('יש תלמידים שרשומים לקבוצה שלכם שעוד לא הסתיימה. כדי למחוק את החשבון, קודם בטלו את הקבוצה או הוציאו את הנרשמים ב"הקבוצות שלי", כדי שהם יקבלו הודעה.');
    if (m.includes('profiles_name_len')) throw new Error('השם צריך להיות בין 2 ל־60 תווים');
    if (m.includes('profiles_phone_chars')) throw new Error('מספר הטלפון יכול להכיל רק ספרות, רווחים ומקפים');
    if (m.includes('profile: birth_date')) throw new Error('תאריך הלידה לא נראה נכון');
    if (m.includes('row-level security') && m.includes('reviews')) throw new Error('רק תלמידים יכולים לכתוב ביקורת: המורה צריך לסמן שנקבע איתכם שיעור, או לאשר אתכם לקבוצה שלו');
    if (m.includes('tutors_experience_range')) throw new Error('שנות ניסיון: מספר בין 0 ל־60');
    if (m.includes('mime type')) throw new Error('אפשר להעלות רק תמונה (JPG, PNG או WebP)');
    throw new Error(m || 'משהו השתבש, נסו שוב');
  }
  return data;
}

const LESSON_PLACE_KEYS = ['tutor', 'student', 'both'];
const tutorFromRow = (r, stats = {}) => ({
  ...coursesFromLegacy(r.subjects || [], r.levels || [], r.topics || []),
  id: r.id, ownerId: r.owner_id, name: r.name, photo: r.photo, headline: r.headline, about: r.about, education: r.education || '', workplace: r.workplace || '', lessonPlace: r.lesson_place || '',
  availability: r.availability || [], city: r.city, area: r.area, lat: r.lat, lng: r.lng,
  teachesOnline: r.teaches_online, teachesFrontal: r.teaches_frontal, priceOnline: r.price_online, priceFrontal: r.price_frontal,
  experienceYears: r.experience_years, verified: r.verified, contactCount: r.contact_count, createdAt: r.created_at,
  ratingCount: stats.rating_count || 0, ratingAvg: stats.rating_avg || 0, studentCount: stats.students || 0,
  approval: r.approval || 'approved', rejectReason: r.reject_reason || '', isExample: !!r.is_example,
  // Photo/headline/about an approved tutor changed, waiting for the admin (supabase/round6.sql).
  pending: r.pending && Object.keys(r.pending).length ? r.pending : null,
});
const tutorToRow = (t) => {
  const c = cityByName(t.city);
  return {
    name: t.name, photo: t.photo || null, headline: t.headline || null, about: t.about || null,
    // columns from supabase/tutor-badges.sql
    education: (t.education || '').trim().slice(0, 100) || null,
    workplace: (t.workplace || '').trim().slice(0, 60) || null,
    lesson_place: t.teachesFrontal && LESSON_PLACE_KEYS.includes(t.lessonPlace) ? t.lessonPlace : null,
    subjects: t.subjects || [], levels: [], city: t.city || null, area: t.area || null,
    topics: t.topics || [], availability: t.availability || [], // columns from supabase/contact.sql
    lat: c?.lat ?? null, lng: c?.lng ?? null,
    teaches_online: !!t.teachesOnline, teaches_frontal: !!t.teachesFrontal,
    price_online: t.teachesOnline && t.priceOnline !== '' ? Number(t.priceOnline) || null : null,
    price_frontal: t.teachesFrontal && t.priceFrontal !== '' ? Number(t.priceFrontal) || null : null,
    experience_years: t.experienceYears === '' || t.experienceYears == null ? null : Number(t.experienceYears),
    verified: !!t.verified,
  };
};

async function statsMap() {
  const [rows, students] = await Promise.all([
    sb.from('tutor_stats').select('*').then(check),
    // Students per tutor (supabase/verified-reviews.sql). Before that file runs the list is just empty.
    sb.rpc('tutor_student_counts').then(({ data }) => data || []),
  ]);
  const map = Object.fromEntries(rows.map((r) => [r.tutor_id, { ...r }]));
  students.forEach((s) => { (map[s.tutor_id] ||= {}).students = s.students; });
  return map;
}

export async function listTutors() {
  const [rows, stats] = await Promise.all([sb.from('tutors').select('*').then(check), statsMap()]);
  // Tutors waiting for approval are visible to their owner and to admins by row level security; the public lists show approved ones only.
  return rows.filter((r) => (r.approval || 'approved') === 'approved').map((r) => tutorFromRow(r, stats[r.id]));
}
/** Admin: every tutor with its approval state. */
export async function listAllTutors() {
  const [rows, stats] = await Promise.all([sb.from('tutors').select('*').then(check), statsMap()]);
  return rows.map((r) => tutorFromRow(r, stats[r.id]));
}
export async function reviewTutor(id, approve, reason) {
  need();
  check(await sb.rpc('review_tutor', { t: id, p_approve: !!approve, p_reason: reason || '' }));
  return true;
}
export async function getTutor(id) {
  const [r, s] = await Promise.all([
    sb.from('tutors').select('*').eq('id', id).maybeSingle().then(check),
    sb.from('tutor_stats').select('*').eq('tutor_id', id).maybeSingle().then(check),
  ]);
  return r ? tutorFromRow(r, s || {}) : null;
}
async function withPhone(t) {
  const { data: c } = await sb.from('tutor_contacts').select('phone, birth_date, address').eq('tutor_id', t.id).maybeSingle();
  return { ...t, phone: c?.phone || '', birthDate: c?.birth_date || '', address: c?.address || '' };
}
export async function getMyTutor() {
  if (!user) return null;
  const r = check(await sb.from('tutors').select('*').eq('owner_id', user.id).maybeSingle());
  // The owner edits their latest version, including changes still waiting for review.
  return r ? withPhone(tutorFromRow({ ...r, ...(r.pending || {}) })) : null;
}
export async function getTutorForEdit(id) {
  const r = check(await sb.from('tutors').select('*').eq('id', id).single());
  const t = await withPhone(tutorFromRow(r));
  // Admins also see the account email of the tutor (profiles are readable by the owner and admins only).
  if (user?.isAdmin && r.owner_id) {
    const { data: p } = await sb.from('profiles').select('email').eq('id', r.owner_id).maybeSingle();
    t.email = p?.email || '';
  }
  return t;
}
const inquiryFromRow = (q) => ({
  id: q.id, tutorId: q.tutor_id, userId: q.user_id, name: q.name, phone: q.phone || '', email: q.email || '',
  contactVia: q.contact_via || (q.phone ? ['phone'] : ['site']), lessons: q.lessons || '', goal: q.goal || '', slots: q.slots || [],
  subject: q.subject, level: q.level,
  mode: q.mode, message: q.message, status: q.status, reply: q.reply || '', createdAt: q.created_at, repliedAt: q.replied_at,
  declineSeen: !!q.decline_seen_at, openedAt: q.tutor_opened_at || null, bookedAt: q.booked_at || null,
});
async function attachTutors(list) {
  const ids = [...new Set(list.map((q) => q.tutorId))];
  if (!ids.length) return list;
  const rows = check(await sb.from('tutors').select('*').in('id', ids));
  const map = Object.fromEntries(rows.map((r) => [r.id, tutorFromRow(r)]));
  const { data: msgs } = await sb.from('inquiry_messages').select('inquiry_id, from_tutor, created_at').in('inquiry_id', list.map((q) => q.id)).order('created_at');
  const byQ = {};
  (msgs || []).forEach((m) => { (byQ[m.inquiry_id] ||= []).push(m); });
  return list.map((q) => {
    const ms = byQ[q.id] || []; const last = ms[ms.length - 1];
    return { ...q, tutor: map[q.tutorId] || null, messageCount: ms.length, lastFromTutor: last ? last.from_tutor : !!q.reply, lastAt: last?.created_at || q.repliedAt || q.createdAt };
  });
}
export async function sendInquiry({ tutorId, name, phone, email, contactVia, subject, level, mode, lessons, goal, slots, message }) {
  const u = need();
  const row = check(await sb.from('inquiries').insert({
    tutor_id: tutorId, user_id: u.id, name, phone: cleanPhone(phone) || null, email: email || null, contact_via: contactVia || ['site'],
    subject: subject || null, level: level || null, mode: mode ?? null, message,
    ...(lessons ? { lessons } : {}), ...(goal ? { goal } : {}), ...((slots || []).length ? { slots } : {}),
  }).select().single());
  return inquiryFromRow(row);
}

/** Only the home area ("אזור מגורים"), which the search also uses as the saved location. */
export async function saveMyArea(area) {
  const u = need();
  const v = (area || '').trim() || null;
  check(await sb.from('profiles').update({ area: v }).eq('id', u.id));
  user = { ...u, area: v || '' };
  listeners.forEach((cb) => cb(user));
  return user;
}

/** The signed-in person's saved contact details (private: only they and admins can read their profile row). */
export async function saveMyContact({ name, phone, birthDate, area, whatsappOptin }) {
  const u = need();
  // Once an account is set up the name is fixed (the database enforces it); the phone can still change.
  const patch = { profile_done: true, phone: cleanPhone(phone) || null };
  if (!u.profileDone) patch.name = (name || u.name).trim();
  if (whatsappOptin !== undefined) patch.whatsapp_optin = !!whatsappOptin;
  if (area !== undefined) patch.area = (area || '').trim() || null;
  // A birth date can be set once; after that the database keeps the first value.
  if (birthDate && !u.birthDate) patch.birth_date = birthDate;
  const saved = check(await sb.from('profiles').update(patch).eq('id', u.id).select('id'));
  if (!saved?.length) throw new Error('לא הצלחנו לשמור את הפרטים. רעננו את הדף ונסו שוב');
  loadSeq++;
  user = { ...u, name: patch.name ?? u.name, phone: patch.phone !== undefined ? patch.phone || '' : u.phone, area: patch.area ?? u.area, whatsappOptin: patch.whatsapp_optin ?? u.whatsappOptin, birthDate: u.birthDate || birthDate || '', profileDone: true };
  listeners.forEach((cb) => cb(user));
  return user;
}

// Chat on an inquiry: row level security lets only the student and the tutor read or write it.
const chatFromRow = (m) => ({ id: m.id, inquiryId: m.inquiry_id, senderId: m.sender_id, fromTutor: m.from_tutor, text: m.text, createdAt: m.created_at });
export async function listInquiryMessages(inquiryId) {
  return check(await sb.from('inquiry_messages').select('*').eq('inquiry_id', inquiryId).order('created_at')).map(chatFromRow);
}
export async function sendInquiryMessage(inquiryId, text, asTutor) {
  const u = need();
  return chatFromRow(check(await sb.from('inquiry_messages').insert({ inquiry_id: inquiryId, sender_id: u.id, from_tutor: !!asTutor, text }).select().single()));
}
export async function myInquiries() {
  if (!user) return [];
  return attachTutors(check(await sb.from('inquiries').select('*').eq('user_id', user.id).order('created_at', { ascending: false })).map(inquiryFromRow));
}
/** The student has read the "לא מתאים" notice (stored on the server, so other devices know too). */
/** Deletes the signed-in account and everything that belongs to it (supabase/round7.sql). */
export async function deleteMyAccount() {
  need();
  check(await sb.rpc('delete_my_account'));
  await sb.auth.signOut(); user = null; listeners.forEach((cb) => cb(null));
}
export async function markDeclineSeen(id) {
  if (!user) return;
  check(await sb.rpc('mark_decline_seen', { q: id }));
}
export async function tutorInquiries() {
  const u = need();
  let q = sb.from('tutors').select('id');
  q = u.isAdmin ? q.or(`owner_id.eq.${u.id},owner_id.is.null`) : q.eq('owner_id', u.id);
  const ids = check(await q).map((r) => r.id);
  if (!ids.length) return [];
  return attachTutors(check(await sb.from('inquiries').select('*').in('tutor_id', ids).order('created_at', { ascending: false })).map(inquiryFromRow));
}
/** How many chat messages (and, for a tutor, new inquiries) arrived after `since` from the other side. */
export async function unreadChatCount(since, asTutor) {
  if (!user) return 0;
  const list = asTutor ? await tutorInquiries() : await myInquiries();
  if (!list.length) return 0;
  const fresh = asTutor ? list.filter((q) => q.status === 'new' && (q.createdAt || '') > since).length : 0;
  const { count, error } = await sb.from('inquiry_messages').select('id', { count: 'exact', head: true })
    .in('inquiry_id', list.map((q) => q.id)).eq('from_tutor', !asTutor).gt('created_at', since);
  return fresh + (error ? 0 : count || 0);
}
export async function answerInquiry(id, { status, reply }) {
  need();
  check(await sb.rpc('answer_inquiry', { q: id, p_status: status ?? null, p_reply: reply ?? null }));
  return true;
}
export async function saveTutor(input) {
  const u = need();
  const row = tutorToRow(input);
  let saved;
  const isNew = !input.id;
  if (!isNew) {
    saved = check(await sb.from('tutors').update(row).eq('id', input.id).select().single());
  } else {
    row.owner_id = input.forSelf || !u.isAdmin ? u.id : null;
    saved = check(await sb.from('tutors').insert(row).select().single());
  }
  const { error } = await sb.from('tutor_contacts').upsert({ tutor_id: saved.id, phone: cleanPhone(input.phone), birth_date: input.birthDate || null, address: input.address || null });
  if (error) {
    if (isNew) await sb.from('tutors').delete().eq('id', saved.id); // don't leave a half-filled application behind
    check({ error });
  }
  if (saved.owner_id === u.id && !u.isAdmin) cleanPhotos(u.id, [saved.photo, saved.pending?.photo]);
  return tutorFromRow({ ...saved, ...(saved.pending || {}) });
}
/** Removes the owner's uploaded photos that the profile no longer uses (live or waiting), so storage does not fill up. */
async function cleanPhotos(uid, keep) {
  try {
    const names = new Set(keep.filter(Boolean).map((u) => decodeURIComponent(String(u).split('/').pop().split('?')[0])));
    const { data } = await sb.storage.from('tutor-photos').list(uid, { limit: 100 });
    const old = (data || []).map((f) => f.name).filter((n) => !names.has(n));
    if (old.length && names.size) await sb.storage.from('tutor-photos').remove(old.map((n) => `${uid}/${n}`));
  } catch { /* best effort */ }
}
export async function deleteTutor(id) { need(); check(await sb.from('tutors').delete().eq('id', id)); return true; }

/** Tutor sign-up with email + password: has this session confirmed the address with a code (or come from Google)? */
export async function emailCodeNeeded() {
  const { data } = await sb.auth.getSession();
  const s = data?.session; if (!s) return false;
  if ((s.user?.app_metadata?.provider || 'email') !== 'email') return false;
  try {
    const p = JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return !(p.amr || []).some((m) => ['otp', 'magiclink', 'oauth'].includes(m.method));
  } catch { return true; }
}
/** Sends a 6-digit code to the signed-in person's email (the "magic link" email, shown as a code). */
export async function sendEmailCode() {
  const u = need();
  const { error } = await sb.auth.signInWithOtp({ email: u.email, options: { shouldCreateUser: false } });
  if (error) throw new Error(/rate|seconds/i.test(error.message) ? 'שלחנו קוד ממש עכשיו. חכו דקה ונסו שוב' : 'לא הצלחנו לשלוח קוד. נסו שוב בעוד רגע');
  return true;
}
export async function verifyEmailCode(code) {
  const u = need();
  const { error } = await sb.auth.verifyOtp({ email: u.email, token: String(code || '').replace(/\D/g, ''), type: 'email' });
  if (error) throw new Error(/expired/i.test(error.message) ? 'הקוד פג תוקף. שלחו קוד חדש' : 'הקוד לא נכון. בדקו את המייל ונסו שוב');
  return true;
}

export async function uploadPhoto(file) {
  const u = need();
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type || '')) throw new Error('אפשר להעלות רק תמונה (JPG, PNG או WebP)');
  if (file.size > 8 * 1024 * 1024) throw new Error('התמונה גדולה מדי (עד 8MB)');
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const path = `${u.id}/${Date.now()}.${ext}`;
  check(await sb.storage.from('tutor-photos').upload(path, file, { upsert: true, contentType: file.type }));
  return sb.storage.from('tutor-photos').getPublicUrl(path).data.publicUrl;
}

const reviewFromRow = (r) => ({ id: r.id, tutorId: r.tutor_id, userId: r.user_id, userName: r.user_name, rating: r.rating, text: r.text, createdAt: r.created_at, updatedAt: r.updated_at || null });
/** The signed-in student's tutors ("מורה שלי"): the tutor marked a lesson or approved a group seat, so they may review them (supabase/verified-reviews.sql). */
export async function myTutors() {
  if (!user) return [];
  const { data, error } = await sb.rpc('my_tutors');
  if (error) return [];
  return data.map((r) => ({ tutorId: r.tutor_id, since: r.since, reviewed: !!r.reviewed }));
}
/** The tutor opened an inquiry: a few days later the site asks them by email whether a lesson happened. */
export async function markInquiryOpened(id) {
  if (!user) return;
  try { await sb.rpc('mark_inquiry_opened', { q: id }); } catch { /* never blocks opening the chat */ }
}
/** Only the tutor's students can review them: the tutor marked "נקבע שיעור" or approved a group seat. */
export async function canReview(tutorId) {
  if (!user) return false;
  const { data, error } = await sb.rpc('can_review', { t: tutorId });
  return error ? true : !!data; // if the check itself fails, the database policy still decides on save
}
/** Admin: publish or drop the photo/texts an approved tutor changed. */
export async function reviewTutorChanges(id, approve) {
  need();
  check(await sb.rpc('review_tutor_changes', { t: id, p_approve: !!approve }));
  return true;
}
export async function listReviews(tutorId) {
  return check(await sb.from('reviews').select('*').eq('tutor_id', tutorId).order('created_at', { ascending: false })).map(reviewFromRow);
}
export async function addReview({ tutorId, rating, text }) {
  const u = need();
  check(await sb.from('reviews').upsert({ tutor_id: tutorId, user_id: u.id, user_name: u.name, rating, text, created_at: new Date().toISOString() }, { onConflict: 'tutor_id,user_id' }));
  return true;
}
export async function deleteReview(id) { need(); check(await sb.from('reviews').delete().eq('id', id)); return true; }

const groupFromRow = (g, counts = {}, tutors = {}) => ({
  id: g.id, tutorId: g.tutor_id, title: g.title, subject: g.subject, level: g.level, description: g.description,
  startDate: g.start_date, time: g.time, sessions: g.sessions, mode: g.mode, city: g.city, location: g.location,
  pricePerPerson: g.price_per_person, maxSeats: g.max_seats, joinMode: g.join_mode || 'open', createdAt: g.created_at,
  seatsTaken: counts[g.id]?.seats_taken || 0, pendingCount: counts[g.id]?.pending_count || 0, tutor: tutors[g.tutor_id] || null,
});
async function countsMap() {
  const rows = check(await sb.from('group_seat_counts').select('*'));
  return Object.fromEntries(rows.map((r) => [r.group_id, r]));
}
export async function listGroups() {
  const [rows, counts, tutors] = await Promise.all([sb.from('groups').select('*').then(check), countsMap(), listTutors()]);
  const tmap = Object.fromEntries(tutors.map((t) => [t.id, t]));
  return rows.map((g) => groupFromRow(g, counts, tmap));
}
export async function getGroup(id) {
  const g = check(await sb.from('groups').select('*').eq('id', id).maybeSingle());
  if (!g) return null;
  const [counts, tutor] = await Promise.all([countsMap(), getTutor(g.tutor_id)]);
  return groupFromRow(g, counts, { [g.tutor_id]: tutor });
}
export async function saveGroup(input) {
  need();
  const row = {
    tutor_id: input.tutorId, title: input.title, subject: input.subject || null, level: input.level || null,
    description: input.description || null, start_date: input.startDate, time: input.time || null,
    sessions: Number(input.sessions) || 1, mode: input.mode, city: input.mode === 'frontal' ? input.city || null : null,
    location: input.mode === 'frontal' ? input.location || null : null,
    price_per_person: Number(input.pricePerPerson) || 0, max_seats: Number(input.maxSeats) || 1,
    join_mode: input.joinMode === 'approval' ? 'approval' : 'open',
  };
  const q = input.id ? sb.from('groups').update(row).eq('id', input.id) : sb.from('groups').insert(row);
  const saved = check(await q.select().single());
  if (input.joinMessage !== undefined) check(await sb.from('group_secrets').upsert({ group_id: saved.id, join_message: (input.joinMessage || '').trim() }));
  return groupFromRow(saved);
}
export async function deleteGroup(id) { need(); check(await sb.from('groups').delete().eq('id', id)); return true; }
export async function joinGroup(groupId, { name, phone, note }) {
  need();
  return check(await sb.rpc('join_group', { g: groupId, p_name: name, p_phone: cleanPhone(phone), p_note: note || '' }));
}
export async function setSeatStatus(seatId, status) {
  need();
  check(await sb.rpc('set_seat_status', { s: seatId, p_status: status }));
  return true;
}
export async function leaveGroup(groupId) { const u = need(); check(await sb.from('group_seats').delete().eq('group_id', groupId).eq('user_id', u.id)); return true; }
const seatFromRow = (s) => ({ id: s.id, groupId: s.group_id, userId: s.user_id, name: s.name, phone: s.phone, note: s.note, status: s.status || 'approved', createdAt: s.created_at });
export async function mySeats() {
  if (!user) return [];
  return check(await sb.from('group_seats').select('*').eq('user_id', user.id)).map(seatFromRow);
}
export async function listGroupSeats(groupId) {
  need();
  return check(await sb.from('group_seats').select('*').eq('group_id', groupId).order('created_at')).map(seatFromRow);
}
export async function listGroupMessages(groupId) {
  return check(await sb.from('group_messages').select('*').eq('group_id', groupId).order('created_at'))
    .map((m) => ({ id: m.id, groupId: m.group_id, parentId: m.parent_id || null, userId: m.user_id, userName: m.user_name, isTutor: m.is_tutor, text: m.text, createdAt: m.created_at }));
}
export async function addGroupMessage(groupId, text, parentId) {
  const u = need();
  const g = check(await sb.from('groups').select('tutor_id').eq('id', groupId).single());
  const t = check(await sb.from('tutors').select('name, owner_id').eq('id', g.tutor_id).single());
  const isTutor = t.owner_id === u.id;
  check(await sb.from('group_messages').insert({ group_id: groupId, user_id: u.id, user_name: isTutor ? t.name : u.name, is_tutor: isTutor, text, ...(parentId ? { parent_id: parentId } : {}) }));
  return true;
}
/** The message the tutor wrote for people who join (e.g. a WhatsApp link). Only the tutor and members can read it. */
export async function getGroupJoinMessage(groupId) {
  if (!user) return '';
  const { data } = await sb.from('group_secrets').select('join_message').eq('group_id', groupId).maybeSingle();
  return data?.join_message || '';
}

/** A request from someone without an account: stored by the guest-request function (it checks spam and mails the tutor). */
export async function sendGuestRequest({ tutorId, groupId, name, phone, email, message, hp }) {
  let r;
  try {
    r = await fetch(`${SUPABASE_URL}/functions/v1/guest-request`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify({ tutor_id: tutorId, group_id: groupId || null, name, phone, email, message, hp }),
    });
  } catch { throw new Error('אין חיבור לאינטרנט. נסו שוב'); }
  if (r.ok) return true;
  const e = await r.json().catch(() => ({}));
  const msgs = { name: 'כתבו שם', phone: 'בדקו את מספר הטלפון: מספר ישראלי או מספר מחו״ל עם +', email: 'בדקו את כתובת המייל', message: 'כתבו הודעה קצרה למורה', rate: 'נשלחו הרבה פניות. נסו שוב מאוחר יותר', moderation: 'ההודעה לא עברה את בדיקת התוכן. הסירו קישורים ומילים לא ראויות' };
  throw new Error(msgs[e.error] || 'משהו השתבש, נסו שוב');
}
export async function tutorGuestRequests() {
  const rows = check(await sb.from('guest_requests').select('*, groups(title)').order('created_at', { ascending: false }));
  return rows.map((g) => ({ id: g.id, tutorId: g.tutor_id, name: g.name, phone: g.phone, email: g.email || '', message: g.message, status: g.status, groupTitle: g.groups?.title || '', createdAt: g.created_at }));
}
export async function setGuestStatus(id, status) { need(); check(await sb.from('guest_requests').update({ status }).eq('id', id)); return true; }

// Reports about a tutor: row level security lets any signed-in user add one and only admins read them.
const REPORT_ERR = 'הדיווח לא נשלח. נסו שוב בעוד רגע.';
export async function reportTutor({ tutorId, reason, details }) {
  const u = need();
  const { error } = await sb.from('reports').insert({ tutor_id: tutorId, user_id: u.id, reason, details: details || null });
  if (error) throw new Error(/דיווחים היום/.test(error.message) ? error.message : REPORT_ERR);
  return true;
}
export async function listReports() {
  if (!user?.isAdmin) return [];
  const rows = check(await sb.from('reports').select('*').order('created_at', { ascending: false }));
  const list = rows.map((r) => ({ id: r.id, tutorId: r.tutor_id, userId: r.user_id, reason: r.reason, details: r.details || '', status: r.status, createdAt: r.created_at }));
  const ids = [...new Set(list.map((r) => r.tutorId))];
  const tutors = ids.length ? check(await sb.from('tutors').select('id,name').in('id', ids)) : [];
  const uids = [...new Set(list.map((r) => r.userId).filter(Boolean))];
  const people = uids.length ? ((await sb.from('profiles').select('id,name,email').in('id', uids)).data || []) : [];
  return list.map((r) => {
    const p = people.find((x) => x.id === r.userId);
    return { ...r, tutor: tutors.find((t) => t.id === r.tutorId) || null, userName: p ? [p.name, p.email].filter(Boolean).join(', ') : '' };
  });
}
export async function setReportStatus(id, status) { need(); check(await sb.from('reports').update({ status }).eq('id', id)); return true; }

export function resetDemo() {}

// Live updates: any change anyone makes (new group, seat, inquiry, review…) reaches every open page.
const LIVE_TABLES = ['tutors', 'groups', 'group_seats', 'group_messages', 'reviews', 'inquiries', 'inquiry_messages'];
export function subscribe(onChange) {
  const ch = sb.channel('site-changes');
  LIVE_TABLES.forEach((table) => ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => onChange(table)));
  ch.subscribe();
  return () => { sb.removeChannel(ch); };
}

// Search statistics (supabase/stats.sql). A search row holds only what was searched, never who searched
// (some visitors are minors). Anyone can add one, only the admin can read them. Logging never breaks the page.
export async function logSearch(row) {
  try { await sb.from('search_log').insert({ ...row, signed_in: !!user }); } catch { /* not important */ }
}
export async function adminStats(days) {
  if (!user?.isAdmin) throw new Error('רק לניהול האתר');
  const { data, error } = await sb.rpc('admin_stats', { p_days: days || 0 });
  if (error) throw new Error(/admin_stats|function/.test(error.message) ? 'טבלת הסטטיסטיקות עוד לא הותקנה במסד הנתונים (supabase/stats.sql).' : 'לא הצלחנו לטעון את הסטטיסטיקות. נסו שוב.');
  return data;
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApp, useMyTutor, useLoad, go, to, currentName, setPendingInquiry, pendingInquiry } from '../state.jsx';
import { money, rating1, reviewsLabel, initials, avatarColor, km, relDays, dateLong, dateTime, isPhone, PHONE_HINT, isEmail, waLink, isInAppBrowser, passwordProblem } from '../lib/format.js';
import { CITIES, NEIGHBORHOODS, WEEK_DAYS, WEEK_DAY_NAMES, DAY_SLOTS, LESSON_COUNTS, GOALS, slotLabel, labelOf } from '../data/constants.js';
import { searchOptions, optionLabel, schoolCoursesOf, subtopicsOf } from '../data/topics.js';

export function Coin({ size = 30 }) {
  return (
    <svg className="coin" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="#DFC166" stroke="#3A3130" strokeWidth="1.5" />
      <circle cx="16" cy="16" r="10.5" fill="none" stroke="#1A1406" strokeOpacity=".25" strokeWidth="1.2" />
      <rect x="7" y="14.6" width="18" height="2.8" rx="1.4" fill="#1A1406" fillOpacity=".55" />
    </svg>
  );
}

export function Avatar({ tutor, className = 'avatar', size, eager, alt }) {
  // A photo that fails to load falls back to the default silhouette; while it loads the silhouette shows behind it.
  const [broken, setBroken] = useState(false);
  if (tutor?.photo && !broken) {
    return <img className={className + ' photo-bg'} src={tutor.photo} alt={alt || tutor.name} width={size || 520} height={size || 520} loading={eager ? 'eager' : 'lazy'} fetchpriority={eager ? 'high' : undefined} decoding="async" onError={() => setBroken(true)} />;
  }
  return <TutorPhoto tutor={tutor} className={className + ' avatar-initials'} />;
}

export function Stars({ avg, count, compact }) {
  if (!count) return <span className="stars muted-text">{compact ? 'חדש באתר' : 'אין עדיין ביקורות'}</span>;
  return (
    <span className="stars">
      <span className="s" aria-hidden="true">★</span> <bdi>{rating1(avg)}</bdi> <span>({reviewsLabel(count)})</span>
    </span>
  );
}

export function StarRow({ value, size = 18 }) {
  return (
    <span className="star-row" role="img" aria-label={`${value} מתוך 5 כוכבים`} style={{ fontSize: size }}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= value ? 'on' : ''} aria-hidden="true">★</span>)}
    </span>
  );
}

export function Verified({ tutor }) {
  if (!tutor?.verified) return null;
  return <span className="verified" title="המורה נבדק על ידי צוות האתר">✓ מאומת</span>;
}

/** "מורה שלי": the tutor marked a lesson with the signed-in student (or approved a group seat), so they may review them. */
export function useMyTutorEntry(tutorId) {
  const { myTutors } = useApp();
  return (myTutors || []).find((m) => m.tutorId === tutorId) || null;
}
export function MyTutorBadge({ tutor, line }) {
  const mine = useMyTutorEntry(tutor?.id);
  if (!mine) return null;
  const badge = <span className="my-tutor" title="המורה סימן/ה שלמדתם יחד">✓ מורה שלי</span>;
  return line ? <div className="my-tutor-line">{badge}</div> : badge;
}
/** "12 תלמידים דרך נפל האסימון": lessons the tutor marked and approved group seats. */
export const studentsLabel = (n) => (n === 1 ? 'תלמיד/ה אחד/ת' : `${n} תלמידים`);

export function PriceLines({ tutor }) {
  return (
    <div className="price-lines">
      {tutor.teachesFrontal && tutor.priceFrontal ? <span><small>פרונטלי</small> <bdi className="price">{money(tutor.priceFrontal)}</bdi></span> : null}
      {tutor.teachesOnline && tutor.priceOnline ? <span><small>אונליין</small> <bdi className="price">{money(tutor.priceOnline)}</bdi></span> : null}
    </div>
  );
}

export function placeLabel(t) {
  const parts = [];
  if (t.teachesFrontal && t.city) parts.push(t.city + (t.area ? `, ${t.area}` : ''));
  if (t.teachesOnline) parts.push(t.teachesFrontal ? 'וגם אונליין' : 'אונליין בלבד');
  return parts.join(' ');
}

/** First sentence of the tutor's own bio, cut at a word near 140 characters; falls back to the headline. */
export function tutorQuote(t) {
  const src = (t.about || '').replace(/\s+/g, ' ').trim();
  if (!src) return '';
  const first = (src.match(/^.+?[.!?](\s|$)/) || [src])[0].trim();
  if (first.length <= 140) return first.replace(/[.]$/, '');
  const cut = first.slice(0, 140);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 100)).replace(/[,;:\s]+$/, '') + '…';
}

export const LESSON_PLACES = { tutor: 'בבית המורה', student: 'בבית התלמיד', both: 'בבית המורה או התלמיד' };
/** 'פרונטלי בבית התלמיד' etc.; plain 'שיעור פרונטלי' until the tutor picks a place. */
export const frontalLabel = (t) => LESSON_PLACES[t.lessonPlace] ? 'פרונטלי ' + LESSON_PLACES[t.lessonPlace] : 'שיעור פרונטלי';
const BADGE_ICONS = {
  home: <><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>,
  laptop: <><rect x="4" y="5" width="16" height="11" rx="1.5" /><path d="M2 19h20" /></>,
  cap: <><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c3 2.5 9 2.5 12 0v-5" /><path d="M22 9v6" /></>,
  work: <><circle cx="12" cy="7" r="3.2" /><path d="M5 21c0-4 3.1-7 7-7s7 3 7 7" /><path d="M9.5 14.5l2.5 3 2.5-3" /><rect x="15.5" y="15" width="6" height="5" rx="1" /><path d="M17.5 15v-1.2h2V15" /></>,
};
function Badge({ icon, kind, children, title }) {
  return <li className={'tb tb-' + kind} title={title}><svg className="tb-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{BADGE_ICONS[icon]}</svg><span>{children}</span></li>;
}
/** Small tags on the tutor card and profile: where lessons happen, online, where they studied, where they worked. */
export function TutorBadges({ tutor: t, className = '' }) {
  const items = [];
  if (t.teachesFrontal) items.push(<Badge key="p" icon="home" kind="place">{frontalLabel(t)}</Badge>);
  if (t.teachesOnline) items.push(<Badge key="o" icon="laptop" kind="online">אונליין</Badge>);
  if (t.education) items.push(<Badge key="e" icon="cap" kind="edu" title="מוסד לימודים">{t.education}</Badge>);
  if (t.workplace) items.push(<Badge key="w" icon="work" kind="work" title="עבד/ה ב">{t.workplace}</Badge>);
  return items.length ? <ul className={'tbadges ' + className}>{items}</ul> : null;
}

/** Graduation cap, next to the tutor's place of study. */
export function EduIcon() {
  return (
    <svg className="edu-ic" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c3 2.5 9 2.5 12 0v-5" /><path d="M22 9v6" />
    </svg>
  );
}

/** Photo, or a soft silhouette when the tutor has none (never initials). */
const HEB_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
/** Birth date as day / month / year selects (Israeli order), not the browser date field that shows mm/dd/yyyy in English browsers. */
export function BirthDateInput({ id, value, onChange, disabled }) {
  const [y0, m0, d0] = (value || '').split('-');
  const [parts, setParts] = useState({ d: d0 ? String(+d0) : '', m: m0 ? String(+m0) : '', y: y0 || '' });
  useEffect(() => { const [y, m, d] = (value || '').split('-'); if (value) setParts({ d: String(+d), m: String(+m), y }); }, [value]);
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 90 }, (_, i) => thisYear - 5 - i);
  const days = parts.y && parts.m ? new Date(+parts.y, +parts.m, 0).getDate() : 31;
  const set = (patch) => {
    const n = { ...parts, ...patch };
    if (n.d && +n.d > (n.y && n.m ? new Date(+n.y, +n.m, 0).getDate() : 31)) n.d = '';
    setParts(n);
    onChange(n.d && n.m && n.y ? `${n.y}-${String(n.m).padStart(2, '0')}-${String(n.d).padStart(2, '0')}` : '');
  };
  return (
    <div className="date-3" role="group" aria-label="תאריך לידה">
      <select id={id} className="input" aria-label="יום הלידה" title="יום" disabled={disabled} value={parts.d} onChange={(e) => set({ d: e.target.value })}>
        <option value="">יום</option>
        {Array.from({ length: days }, (_, i) => <option key={i} value={String(i + 1)}>{i + 1}</option>)}
      </select>
      <select id={id && `${id}-m`} className="input" aria-label="חודש הלידה" title="חודש" disabled={disabled} value={parts.m} onChange={(e) => set({ m: e.target.value })}>
        <option value="">חודש</option>
        {HEB_MONTHS.map((name, i) => <option key={name} value={String(i + 1)}>{name}</option>)}
      </select>
      <select id={id && `${id}-y`} className="input" aria-label="שנת הלידה" title="שנה" disabled={disabled} value={parts.y} onChange={(e) => set({ y: e.target.value })}>
        <option value="">שנה</option>
        {years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
      </select>
    </div>
  );
}

export function TutorPhoto({ tutor, className = 'tc-img' }) {
  const [broken, setBroken] = useState(false);
  if (tutor?.photo && !broken) return <img className={className + ' photo-bg'} src={tutor.photo} alt="" width="520" height="520" loading="lazy" decoding="async" onError={() => setBroken(true)} />;
  return (
    <svg className={className + ' tc-ph'} viewBox="0 0 120 120" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
      <rect width="120" height="120" fill="#F4E29C" />
      <circle cx="96" cy="22" r="34" fill="#DFC166" opacity=".45" />
      <circle cx="60" cy="48" r="21" fill="#3A3130" opacity=".82" />
      <path d="M18 120c2-27 19-44 42-44s40 17 42 44z" fill="#3A3130" opacity=".82" />
    </svg>
  );
}

function priceRange(t) {
  const list = [t.teachesFrontal && t.priceFrontal, t.teachesOnline && t.priceOnline].filter(Boolean).map(Number);
  if (!list.length) return null;
  const lo = Math.min(...list), hi = Math.max(...list);
  return lo === hi ? money(lo) : `${lo}–${money(hi)}`;
}

/** Tutor card on the search page: separate card, clean photo, big rating + price, a quote from the bio. */
export function TutorRow({ tutor, sort, topic }) {
  const href = to(`tutor-${tutor.id}`);
  const quote = tutorQuote(tutor);
  const price = priceRange(tutor);
  const subjects = (tutor.subjects || []).slice(0, 4);
  return (
    <article className="tc">
      <a href={href} className="tc-photo" tabIndex={-1} aria-hidden="true"><TutorPhoto tutor={tutor} /></a>
      <div className="tc-head">
        <MyTutorBadge tutor={tutor} line />
        <h3 className="tc-name"><a className="t-name" href={href}>{tutor.name}</a>{tutor.isExample ? <> <ExampleTag /></> : null}</h3>
        <Verified tutor={tutor} />
        {tutor.headline ? <p className="tc-headline">{tutor.headline}</p> : null}
        <TutorBadges tutor={tutor} />
      </div>
      {quote ? <blockquote className="tc-quote"><p>{quote.replace(/\S+$/, '')}<span className="q-end">{quote.match(/\S+$/)?.[0]}</span></p></blockquote> : null}
      <ul className="tc-tags">
        {subjects.map((s) => <li key={s}>{s}</li>)}
        {tutor.teachesFrontal && tutor.city ? <li className="tc-place">{tutor.city + (tutor.area ? `, ${tutor.area}` : '')}</li> : null}
        {tutor.distance != null && tutor.teachesFrontal ? <li className={'tc-place' + (sort === 'near' ? ' hot' : '')}>{km(tutor.distance)}</li> : null}
        {tutor.studentCount ? <li className="tc-place">{studentsLabel(tutor.studentCount)} דרך האתר</li> : null}
        {tutor.contactCount && sort ? <li className={'tc-place' + (sort === 'popular' ? ' hot' : '')}><bdi>{tutor.contactCount}</bdi> פניות</li> : null}
      </ul>
      <div className="tc-side">
        <div className="tc-stat tc-rate">
          {tutor.ratingCount
            ? <><b><span aria-hidden="true">★</span> <bdi>{rating1(tutor.ratingAvg)}</bdi></b><small>{reviewsLabel(tutor.ratingCount)}</small></>
            : <><b className="tc-new">חדש</b><small>עוד אין ביקורות</small></>}
        </div>
        {price ? <div className="tc-stat tc-price"><b><bdi>{price}</bdi></b><small>לשעה</small></div> : null}
        <a className="btn btn-brand tc-cta" href={href}>לפרופיל</a>
      </div>
    </article>
  );
}

/** Sample profiles (is_example) stay on the site to show how it looks; they are marked and can't be contacted. */
export function ExampleTag({ className = '' }) {
  return <span className={'tag example-tag ' + className} title="פרופיל לדוגמה שמראה איך האתר נראה. אי אפשר לפנות אליו.">לדוגמה</span>;
}
export const EXAMPLE_NOTE = 'זה פרופיל לדוגמה, שמראה איך נראה פרופיל באתר. אי אפשר לשלוח אליו פנייה. חפשו מורה אמיתי ברשימת המורים.';

export function SeatDots({ taken, max }) {
  const n = Math.min(max, 10);
  const on = Math.round((taken / max) * n);
  const left = Math.max(0, max - taken);
  return (
    <div className="seats">
      <span className="dots" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className={i < on ? 'on' : ''} />)}</span>
      {left === 0 ? 'הקבוצה מלאה' : left === 1 ? 'מקום אחרון' : `נשארו ${left} מתוך ${max}`}
    </div>
  );
}

export function GroupCard({ group }) {
  const t = group.tutor;
  return (
    <article className="group">
      <div className="g-top"><span className="units">{group.level || group.subject}</span><span className="g-when">{relDays(group.startDate) === 'כבר התחילה' ? 'פעילה' : `מתחילה ${relDays(group.startDate)}`}</span></div>
      {t?.isExample ? <div className="g-ex"><ExampleTag /></div> : null}
      <a className="g-title" href={to(`group-${group.id}`)}>{group.title}</a>
      <p className="t-meta">{dateLong(group.startDate)} · {group.time} · {group.sessions > 1 ? `${group.sessions} מפגשים` : 'מפגש אחד'} · {group.mode === 'online' ? 'אונליין' : group.city || 'פרונטלי'}</p>
      {t ? <p className="t-meta host"><Avatar tutor={t} className="host-img" size={40} />עם {t.name} <Verified tutor={t} /></p> : null}
      <SeatDots taken={group.seatsTaken} max={group.maxSeats} />
      <p className="join-mode">{group.joinMode === 'approval' ? 'הצטרפות באישור המורה' : 'הרשמה פתוחה, נכנסים מיד'}</p>
      <div className="t-foot"><span className="price"><bdi>{money(group.pricePerPerson)}</bdi> <small>{group.sessions > 1 ? 'לתלמיד למפגש' : 'לתלמיד, מפגש אחד'}</small></span><a className="btn btn-brand t-cta" href={to(`group-${group.id}`)}>לפרטים</a></div>
    </article>
  );
}

export function Chips({ options, value, onChange, multi, label, id }) {
  const isOn = (o) => (multi ? (value || []).includes(o) : value === o);
  const toggle = (o) => {
    if (multi) onChange(isOn(o) ? value.filter((x) => x !== o) : [...(value || []), o]);
    else onChange(isOn(o) ? '' : o);
  };
  return (
    <div className={'chips' + (multi ? ' wrap-chips' : '')} role="group" aria-labelledby={label} id={id}>
      {options.map((o) => (
        <button key={o} type="button" className="chip" aria-pressed={isOn(o)} onClick={() => toggle(o)}>{o}</button>
      ))}
    </div>
  );
}

export function Seg({ options, value, onChange, label }) {
  return (
    <div className="seg" role="group" aria-labelledby={label} style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

export function ConfirmButton({ children, confirmText = 'בטוח? לחצו שוב', onConfirm, className = 'btn btn-line btn-sm' }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return undefined; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return (
    <button type="button" className={className + (armed ? ' danger' : '')} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      {armed ? confirmText : children}
    </button>
  );
}

export function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn btn-line btn-sm" onClick={() => {
      navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1800); }, () => {});
    }}>{done ? 'הועתק ✓' : 'העתקה'}</button>
  );
}

/** Opens a WhatsApp chat with a student in one tap (wa.me), with a short greeting already typed. Not the WhatsApp bot. */
export function WaButton({ phone, text, label = 'צ׳אט בוואטסאפ', className = 'btn btn-wa btn-sm' }) {
  const href = waLink(phone, text);
  if (!href) return null;
  return (
    <a className={className + ' wa-btn'} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label} (נפתח בוואטסאפ)`}>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>
      {label}
    </a>
  );
}

export const INQ_STATUS = {
  new: ['חדשה', 'st-new'],
  replied: ['נענתה', 'st-replied'],
  booked: ['נקבע שיעור', 'st-booked'],
  declined: ['לא מתאים', 'st-declined'],
};
export function StatusTag({ status, map = INQ_STATUS }) {
  const [label, cls] = map[status] || [status, ''];
  return <span className={'status ' + cls}>{label}</span>;
}

export const VIA = [['site', 'צ׳אט באתר'], ['phone', 'טלפון / וואטסאפ'], ['email', 'מייל']];
export const viaOf = (q) => (q.contactVia && q.contactVia.length ? q.contactVia : q.phone ? ['phone'] : ['site']);

/** Two-way chat on one inquiry. The first bubble is the inquiry itself. */
/** Declined inquiries the student has already opened: they move to "שיחות שנסגרו". Kept per browser. */
const DECLINED_KEY = 'naflaasimon-declined-seen';
export function declinedSeen() { try { return new Set(JSON.parse(localStorage.getItem(DECLINED_KEY) || '[]')); } catch { return new Set(); } }
/** Seen = on the server (any device) or in this browser. */
export const isDeclineSeen = (q, local) => !!q.declineSeen || local.has(q.id);
export function markDeclinedSeen(id, api) { api?.markDeclineSeen?.(id).catch(() => {}); try { const s = declinedSeen(); s.add(id); localStorage.setItem(DECLINED_KEY, JSON.stringify([...s].slice(-300))); } catch { /* private mode */ } window.dispatchEvent(new Event('naflaasimon:seen')); }

/** Keeps a chat list scrolled to the newest message (see InquiryChat); `force` is set by the sender for one update. */
export function useStickToBottom(listRef, items, seen, force) {
  const wasNear = useRef(true);
  useEffect(() => {
    const el = listRef.current; if (!el) return undefined;
    const on = () => { wasNear.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; };
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, [listRef, items == null]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = listRef.current; if (!el || items == null) return;
    const count = items.length;
    if (seen.current === -1 || force.current || (count > seen.current && wasNear.current)) {
      el.scrollTop = el.scrollHeight;
      // Photos, fonts or the window settling can still change the height right after: once more on the next frame.
      requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; wasNear.current = true; });
    }
    force.current = false;
    seen.current = count;
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function InquiryChat({ q, asTutor }) {
  const { api, notify, version, reload } = useApp();
  const [msgs, setMsgs] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);
  useEffect(() => {
    let live = true;
    api.listInquiryMessages(q.id).then((m) => live && setMsgs(m), () => live && setMsgs([]));
    return () => { live = false; };
  }, [api, q.id, version]);
  // Newest message in view: on opening, after you send, and when a message arrives while you're at the bottom.
  // If you scrolled up to read older messages, a new message from the other side doesn't pull you down.
  const seen = useRef(-1);
  const toBottom = useRef(false);
  useStickToBottom(listRef, msgs, seen, toBottom);

  const tutorName = q.tutor?.name || 'המורה';
  const items = [
    { id: 'first', fromTutor: false, text: q.message, createdAt: q.createdAt },
    ...(q.reply ? [{ id: 'reply', fromTutor: true, text: q.reply, createdAt: q.repliedAt || q.createdAt }] : []),
    ...(msgs || []),
  ];
  const send = async (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      const m = await api.sendInquiryMessage(q.id, t, asTutor);
      toBottom.current = true;
      setMsgs((list) => [...(list || []), m]); setText('');
      reload(); // status (new → answered) and the inbox badge update everywhere
    } catch (err) { notify(err.message, true); }
    setBusy(false);
  };
  const other = asTutor ? q.name.split(' ')[0] : tutorName.split(' ')[0];
  return (
    <div className="chat">
      <ol className="chat-list" ref={listRef}>
        {items.map((m) => {
          const mine = m.fromTutor === !!asTutor;
          return (
            <li key={m.id} className={'msg ' + (mine ? 'mine' : 'theirs')}>
              <span className="msg-who">{mine ? 'אתם' : m.fromTutor ? tutorName : q.name}</span>
              <p>{m.text}</p>
              <time dateTime={m.createdAt}>{dateTime(m.createdAt)}</time>
            </li>
          );
        })}
      </ol>
      {q.status === 'declined' ? (
        // "לא מתאים" closes this conversation; the student can still send the tutor a new inquiry.
        <p className="chat-closed" role="status">
          {asTutor
            ? 'סימנתם את הפנייה כ״לא מתאים״, והשיחה נסגרה. כדי לפתוח אותה שוב, שנו את הסטטוס של הפנייה.'
            : <>התשובה של {tutorName.split(' ')[0]}: הפנייה הזו לא מתאימה כרגע, והשיחה נסגרה. אפשר לשלוח פנייה חדשה בכל זמן{q.tutorId ? <> מ<a href={to(`tutor-${q.tutorId}`)}>עמוד המורה</a></> : null}.</>}
        </p>
      ) : (
      <form className="chat-form" onSubmit={send}>
        <label className="sr-only" htmlFor={'chat-' + q.id}>הודעה ל{other}</label>
        <textarea id={'chat-' + q.id} className="input" rows={1} maxLength={1000} value={text} placeholder={`הודעה ל${other}…`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e); }} />
        <button type="submit" className="btn btn-brand btn-sm" disabled={busy || !text.trim()}>שליחה</button>
      </form>
      )}
    </div>
  );
}

/** The inquiry text the tutor reads, built from the template answers. */
/** Picked courses are stored as "subject|course"; with several subjects the text says which subject each belongs to. */
function levelTexts(f) {
  if (!f.levels) return f.level ? [f.level] : [];
  const many = new Set(f.levels.map((k) => k.split('|')[0])).size > 1;
  return f.levels.map((k) => { const [subj, l] = k.split('|'); return many ? `${l} ב${subj}` : l; });
}

export function buildInquiryText(tutor, f) {
  // Several subjects and courses can be picked: "במתמטיקה ובפיזיקה (5 יח״ל, מכניקה)".
  const subs = f.subjects || (f.subject ? [f.subject] : []);
  const levels = levelTexts(f);
  const subText = subs.map((x, i) => (i === 0 ? `ב${x}` : i === subs.length - 1 ? ` וב${x}` : `, ב${x}`)).join('');
  const lines = [`היי ${tutor.name.split(' ')[0]}, אשמח לשיעורים${subText ? ` ${subText}` : ''}${levels.length ? ` (${levels.join(', ')})` : ''}.`];
  if (f.lessons) lines.push(`כמה שיעורים: ${labelOf(LESSON_COUNTS, f.lessons)}`);
  if (f.goal) lines.push(`מטרה: ${labelOf(GOALS, f.goal)}`);
  if (f.mode) lines.push(`איך: ${f.mode === 'online' ? 'אונליין' : 'פרונטלי'}`);
  if (f.slots?.length) lines.push(`זמנים נוחים: ${[...f.slots].sort(slotSort).map(slotLabel).join(', ')}`);
  if (f.note?.trim()) lines.push('', f.note.trim());
  return lines.join('\n').slice(0, 1000);
}
const slotSort = (a, b) => { const [d1, h1] = a.split('-').map(Number); const [d2, h2] = b.split('-').map(Number); return d1 - d2 || h1 - h2; };

/** Contact a tutor through the site. The tutor's phone is never shown; the request lands in their panel. */
/** Link under a CTA: "just leave a phone number". Opens the shared dialog (GuestDialog). */
/** Mails from us often land in spam while the sender is new: ask people to rescue them. */
export function SpamNote({ who = 'student' }) {
  return (
    <p className="spam-note" role="note">
      <b>טיפ חשוב:</b> {who === 'tutor' ? 'הודעות על פניות חדשות' : 'המיילים שלנו'} {who === 'tutor' ? 'עלולות' : 'עלולים'} להגיע לתיקיית הספאם. אם מצאתם מייל מנפל האסימון שם, סמנו אותו <b>״לא ספאם״</b> והוסיפו את <bdi dir="ltr">nafalaasimon@gmail.com</bdi> לאנשי הקשר, כדי שלא תפספסו עדכונים.
    </p>
  );
}

export function GuestRequest({ tutor, group }) {
  const { user, api, openGuest } = useApp();
  // User decision 2026-11-25: contacting a tutor needs an account (no phone-only requests). Kept for old links.
  if (true || user || api.mode === 'demo' || !api.sendGuestRequest || !tutor) return null;
  return <button type="button" className="linkish small guest-link" onClick={() => openGuest({ tutor, group })}>או להשאיר מספר טלפון בלבד (בלי צ׳אט)</button>;
}

/** "No account" route: leave a name, phone and message. After sending, the site offers sign-in. */
/**
 * Phone "back" closes an open dialog instead of leaving the page: opening adds a history entry,
 * back closes the top dialog; closing with × or Esc steps back over that entry again
 * (that step is skipped here, so it never closes the next dialog that opened meanwhile).
 */
const modalStack = [];
let skipPops = 0;
let spare = 0; // entries of dialogs that just closed: the next dialog takes one over, otherwise we step back over it
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (skipPops > 0) { skipPops -= 1; return; }
    const top = modalStack.pop();
    if (top) { top.popped = true; top.close(); }
  });
}
export function useBackToClose(open, close) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return undefined;
    const entry = { close: () => closeRef.current(), popped: false };
    if (spare > 0 && history.state?.naflaasimonModal) spare -= 1;
    else history.pushState({ ...(history.state || {}), naflaasimonModal: true }, '');
    modalStack.push(entry);
    return () => {
      const k = modalStack.indexOf(entry);
      if (k >= 0) modalStack.splice(k, 1);
      if (entry.popped || !history.state?.naflaasimonModal) return;
      // Not at once: when one dialog leads to another (inquiry sent → chat), stepping back here ran after the new
      // dialog added its entry and removed that one, so the phone's back button left the page instead of closing the chat.
      spare += 1;
      setTimeout(() => {
        if (!spare) return;
        spare -= 1;
        if (history.state?.naflaasimonModal) { skipPops += 1; history.back(); }
      }, 0);
    };
  }, [open]);
}

export function GuestDialog() {
  const { api, user, notify, guestTarget, closeGuest } = useApp();
  const [f, setF] = useState({ name: '', phone: '', email: '', message: '', hp: '', agree: false });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [signin, setSignin] = useState(false);
  // Errors show next to the fields: a toast would sit behind the open dialog and look like nothing happened.
  const [errs, setErrs] = useState({});
  const ref = useRef(null);
  const open = !!guestTarget && !user;
  useBackToClose(open, closeGuest);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) { setSent(false); setSignin(false); setErrs({}); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);
  const tutor = guestTarget?.tutor; const group = guestTarget?.group;
  const submit = async (e) => {
    e.preventDefault();
    const e2 = {};
    if (f.name.trim().length < 2) e2.name = 'כתבו את השם שלכם';
    if (!f.phone.trim()) e2.phone = 'כתבו מספר טלפון, למשל \u2066050-1234567\u2069';
    else if (!isPhone(f.phone)) e2.phone = 'המספר לא נראה תקין. כתבו ' + PHONE_HINT;
    if (f.email.trim() && !isEmail(f.email)) e2.email = 'כתובת המייל לא נראית תקינה';
    if (!f.message.trim()) e2.message = 'כתבו הודעה קצרה למורה';
    if (!f.agree) e2.agree = TERMS_ERROR;
    setErrs(e2);
    if (Object.keys(e2).length) { document.getElementById({ name: 'gr-name', phone: 'gr-phone', email: 'gr-email', message: 'gr-msg', agree: 'gr-terms' }[Object.keys(e2)[0]])?.focus(); return; }
    setBusy(true);
    try { await api.sendGuestRequest({ tutorId: tutor.id, groupId: group?.id, ...f, name: f.name.trim(), message: f.message.trim() }); setSent(true); setF((x) => ({ ...x, message: '', hp: '' })); } catch (err) { setErrs({ form: err.message }); notify(err.message, true); }
    setBusy(false);
  };
  return (
    <dialog ref={ref} className="modal" onClose={closeGuest} onClick={(e) => { if (e.target === ref.current) closeGuest(); }}>
      <div className="modal-body guest-form">
        <button type="button" className="modal-x" onClick={closeGuest} aria-label="סגירה">×</button>
        {open && sent ? (
          <>
            <Coin size={44} />
            <h2>הפנייה נשלחה</h2>
            <p>הטלפון שלכם יעבור אל {tutor.name.split(' ')[0]}, והתשובה תגיע אליכם בטלפון.</p>
            <SpamNote />
            {signin ? <AuthFlow api={api} onBack={() => setSignin(false)} /> : (
              <>
                <p className="note">בלי חשבון נשלח למורה רק מספר טלפון: אין צ׳אט באתר ואין מעקב אחרי התשובה. עם חשבון אפשר לדבר בצ׳אט בלי למסור טלפון.</p>
                <div className="form-actions"><button type="button" className="btn btn-brand" onClick={() => setSignin(true)}>כניסה או הרשמה</button><button type="button" className="btn btn-ghost" onClick={closeGuest}>סגירה</button></div>
              </>
            )}
          </>
        ) : open ? (
          <form onSubmit={submit} noValidate>
            <h2>{group ? 'השארת פרטים לקבוצה' : 'השארת פרטים למורה'}</h2>
            <p className="note">עדיף להיכנס או לפתוח חשבון: אז אפשר לדבר עם המורה בצ׳אט באתר, בלי למסור טלפון.</p>
            <label className="field-label" htmlFor="gr-name">שם</label>
            <input id="gr-name" className="input" autoComplete="name" required aria-invalid={!!errs.name} aria-describedby={errs.name ? 'gr-name-err' : undefined} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            {errs.name ? <p className="err" id="gr-name-err">{errs.name}</p> : null}
            <label className="field-label" htmlFor="gr-phone">טלפון (המורה יחזור אליכם אליו)</label>
            <input id="gr-phone" className="input" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" required aria-invalid={!!errs.phone} aria-describedby={errs.phone ? 'gr-phone-err' : undefined} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            {errs.phone ? <p className="err" id="gr-phone-err">{errs.phone}</p> : null}
            <label className="field-label" htmlFor="gr-email">מייל (לא חובה)</label>
            <input id="gr-email" className="input" type="email" dir="ltr" autoComplete="email" aria-invalid={!!errs.email} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            {errs.email ? <p className="err">{errs.email}</p> : null}
            <label className="field-label" htmlFor="gr-msg">מה אתם צריכים?</label>
            <textarea id="gr-msg" className="input" rows={4} maxLength={1000} placeholder={group ? `למשל: רוצה להצטרף ל"${group.title}"` : 'מקצוע, רמה, מתי נוח לכם…'} required aria-invalid={!!errs.message} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
            {errs.message ? <p className="err">{errs.message}</p> : null}
            {errs.form ? <p className="err" role="alert">{errs.form}</p> : null}
            <input className="sr-only" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={f.hp} onChange={(e) => setF({ ...f, hp: e.target.value })} />
            <p className="fine">הפרטים יישלחו רק למורה.</p>
            <TermsCheck id="gr-terms" checked={f.agree} onChange={(v) => { setF((x) => ({ ...x, agree: v })); if (v) setErrs((x) => ({ ...x, agree: '' })); }} error={errs.agree} />
            <div className="form-actions"><button type="submit" className="btn btn-brand" disabled={busy}>{busy ? 'שולחים…' : 'שליחה'}</button><button type="button" className="btn btn-ghost" onClick={closeGuest}>ביטול</button></div>
          </form>
        ) : null}
      </div>
    </dialog>
  );
}

export function InquiryBox({ tutor }) {
  const { user, api, requireLogin, notify, version } = useApp();
  const [mine, setMine] = useState([]);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [sent, setSent] = useState(false);
  const [editDetails, setEditDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [chat, setChat] = useState(false); // the floating chat window over the tutor's page
  const dlg = useRef(null);
  useBackToClose(open, () => { setOpen(false); setSent(false); });
  const both = tutor.teachesFrontal && tutor.teachesOnline;
  const blank = () => ({
    name: user?.name || '', phone: user?.phone || '', email: user?.email || '', save: true,
    via: user?.phone ? ['site', 'phone'] : ['site'],
    subjects: (tutor.subjects || []).slice(0, 1), levels: [], lessons: '', goal: '', slots: [],
    mode: both ? '' : tutor.teachesOnline ? 'online' : 'frontal', note: '',
  });
  const [f, setF] = useState(blank);
  // A tutor who ticked no course in this subject still gets the subject's school tracks, so the student can say which one.
  // Everything the tutor ticked under this subject: tracks (5 יח״ל), courses (חדו״א 1) and topics (מכניקה).
  // Courses for each chosen subject (several subjects and several courses can be picked).
  // The school chapter "חדו״א" next to the university courses "חדו״א 1/2" looked like the same course twice: show one.
  const dedupe = (list) => (list.some((x) => /^חדו״א \d/.test(x)) ? list.filter((x) => x !== 'חדו״א') : list);
  const coursesOf = (subj) => { const st = subtopicsOf(subj); const mine = (tutor.topics || []).filter((x) => st.includes(x)); return dedupe(mine.length ? mine : schoolCoursesOf(subj)); };
  const inqGroups = f.subjects.map((subj) => [subj, coursesOf(subj)]).filter(([, list]) => list.length);
  const toggleSubject = (x) => setF((v) => {
    const subjects = v.subjects.includes(x) ? v.subjects.filter((y) => y !== x) : [...v.subjects, x];
    const keep = new Set(subjects.flatMap((s2) => coursesOf(s2).map((l) => `${s2}|${l}`)));
    return { ...v, subjects, levels: v.levels.filter((l) => keep.has(l)) };
  });
  const toggleLevel = (l) => setF((v) => ({ ...v, levels: v.levels.includes(l) ? v.levels.filter((y) => y !== l) : [...v.levels, l] }));
  useEffect(() => {
    let live = true;
    if (!user) { setMine([]); return undefined; }
    api.myInquiries().then((list) => live && setMine(list.filter((q) => q.tutorId === tutor.id)), () => {});
    return () => { live = false; };
  }, [user?.id, tutor.id, version, api]);
  useEffect(() => { setOpen(false); }, [tutor.id]); // leaving for another tutor's page closes the form
  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const openForm = () => { setF(blank()); setEditDetails(!user?.name); setStep(0); setSent(false); setOpen(true); };
  // Back from signing in (and from the welcome window of a new account): open the form they asked for.
  const ready = !!user && (user.profileDone || api.mode === 'demo');
  useEffect(() => {
    if (!ready || pendingInquiry() !== tutor.id) return;
    setPendingInquiry(null);
    if (!tutor.isExample && user.id !== tutor.ownerId) openForm();
  }, [ready, tutor.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (tutor.isExample) return <p className="note example-note">{EXAMPLE_NOTE}</p>;
  if (user && user.id === tutor.ownerId) return <p className="hint">זה הפרופיל שלכם. פניות מתלמידים מגיעות ל<a href={to('panel-inbox')}>תיבת הפניות בפאנל</a>.</p>;

  const start = () => {
    if (!requireLogin('כדי לשלוח פנייה למורה צריך להתחבר. ככה המורה יודע שמדובר באדם אמיתי, ואתם רואים את התשובה באזור האישי.', { tutor, inquiry: true })) return;
    openForm();
  };
  const toggleVia = (v) => setF((x) => ({ ...x, via: x.via.includes(v) ? x.via.filter((y) => y !== v) : [...x.via, v] }));
  const submit = async (e) => {
    e.preventDefault();
    if (!f.via.length) { notify('בחרו לפחות דרך אחת שבה המורה יחזור אליכם', true); return; }
    if (f.via.includes('phone') && !f.phone.trim()) { notify('בחרתם "טלפון / וואטסאפ": כתבו מספר טלפון', true); setEditDetails(true); return; }
    if (f.via.includes('phone') && !isPhone(f.phone)) { notify('בדקו את מספר הטלפון: ' + PHONE_HINT, true); setEditDetails(true); return; }
    if (f.via.includes('email') && !isEmail(f.email)) { notify('בדקו את כתובת המייל', true); setEditDetails(true); return; }
    // The phone is required only when the tutor should call / WhatsApp back (chat and email work without it); if given, it must be valid.
    if (f.phone.trim() && !isPhone(f.phone)) { notify('בדקו את מספר הטלפון: ' + PHONE_HINT, true); setEditDetails(true); return; }
    if (f.email.trim() && !isEmail(f.email)) { notify('בדקו את כתובת המייל', true); setEditDetails(true); return; }
    if (!f.lessons || !f.goal) { setStep(0); notify('בחרו כמה שיעורים ומה המטרה', true); return; }
    setBusy(true);
    try {
      const q = await api.sendInquiry({
        tutorId: tutor.id, name: f.name.trim(), subject: f.subjects.join(', '), level: levelTexts(f).join(', '), mode: f.mode, contactVia: f.via,
        lessons: f.lessons, goal: f.goal, slots: f.slots,
        phone: f.phone.trim(), email: f.email.trim() || user?.email || '', // the tutor always gets both
        message: buildInquiryText(tutor, f),
      });
      if (f.save && (f.name.trim() !== user.name || f.phone.trim() !== (user.phone || ''))) {
        await api.saveMyContact({ name: f.name.trim(), phone: f.phone.trim() }).catch(() => {});
      }
      setMine((m) => [{ ...q, tutor, messageCount: 0 }, ...m]); setSent(true);
    } catch (err) { notify(err.message, true); }
    setBusy(false);
  };
  const last = mine[0];

  const STEPS = ['מה צריך', 'מתי ואיך', 'הודעה ושליחה'];
  const canNext = step === 0 ? !!(f.lessons && f.goal) : true;
  const next = () => {
    if (step === 0 && !f.lessons) { notify('בחרו בערך כמה שיעורים', true); return; }
    if (step === 0 && !f.goal) { notify('בחרו מה המטרה', true); return; }
    setStep(step + 1);
  };
  const close = () => { setOpen(false); setSent(false); };
  const wizard = (
    <dialog ref={dlg} className="modal inq-modal" onClose={close} onClick={(e) => { if (e.target === dlg.current) close(); }} aria-labelledby="iq-title">
      <form className="modal-body inq-wiz" onSubmit={step < 2 ? (e) => { e.preventDefault(); next(); } : submit}>
        <button type="button" className="modal-x" onClick={close} aria-label="סגירה">×</button>
        {sent ? (
          <div className="inq-done">
            <Coin size={48} />
            <h2 id="iq-title">הפנייה נשלחה ל{tutor.name.split(' ')[0]}</h2>
            <p className="muted-text">המורה קיבל/ה אותה בפאנל{f.via.includes('phone') || f.via.includes('email') ? ' יחד עם פרטי הקשר שבחרתם' : ''}. התשובה והשיחה איתו/ה יופיעו באזור האישי.</p>
            <SpamNote />
            <button type="button" className="btn btn-brand go" onClick={() => { close(); if (last) setChat(true); }}>פתיחת הצ׳אט עם {tutor.name.split(' ')[0]}</button>
            <button type="button" className="btn btn-ghost" onClick={close}>סגירה</button>
          </div>
        ) : (
          <>
            <div className="wiz-head">
              <h2 id="iq-title">פנייה ל{tutor.name}</h2>
              <ol className="wiz-steps" aria-label="שלבים">
                {STEPS.map((x, i) => <li key={x} className={i === step ? 'on' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}><span>{i + 1}</span>{x}</li>)}
              </ol>
            </div>
            <div className="wiz-body">
              {step === 0 ? (
                <>
                  {(tutor.subjects || []).length > 1 ? (
                    <>
                      <span className="field-label" id="iq-subj">מקצוע <small className="muted-text">(אפשר לבחור כמה)</small></span>
                      <div className="chips wrap-chips" role="group" aria-labelledby="iq-subj">
                        {tutor.subjects.map((x) => <button key={x} type="button" className="chip" aria-pressed={f.subjects.includes(x)} onClick={() => toggleSubject(x)}>{x}</button>)}
                      </div>
                    </>
                  ) : null}
                  {inqGroups.map(([subj, list]) => (
                    <div key={subj} className="iq-courses">
                      <span className="field-label" id={`iq-level-${subj}`}>{inqGroups.length > 1 ? `קורסים או רמה ב${subj}` : 'איזה קורס או רמה?'} <small className="muted-text">(אפשר לבחור כמה)</small></span>
                      <div className="chips wrap-chips" role="group" aria-labelledby={`iq-level-${subj}`}>
                        {list.map((l) => <button key={l} type="button" className="chip" aria-pressed={f.levels.includes(`${subj}|${l}`)} onClick={() => toggleLevel(`${subj}|${l}`)}>{l}</button>)}
                      </div>
                    </div>
                  ))}
                  <span className="field-label" id="iq-lessons">כמה שיעורים בערך?</span>
                  <div className="chips wrap-chips" role="group" aria-labelledby="iq-lessons">
                    {LESSON_COUNTS.map(([v, l]) => <button key={v} type="button" className="chip" aria-pressed={f.lessons === v} onClick={() => setF({ ...f, lessons: v })}>{l}</button>)}
                  </div>
                  <span className="field-label" id="iq-goal">מה המטרה?</span>
                  <div className="chips wrap-chips" role="group" aria-labelledby="iq-goal">
                    {GOALS.map(([v, l]) => <button key={v} type="button" className="chip" aria-pressed={f.goal === v} onClick={() => setF({ ...f, goal: v })}>{l}</button>)}
                  </div>
                </>
              ) : null}
              {step === 1 ? (
                <>
                  {both ? (
                    <>
                      <span className="field-label" id="iq-mode">איך תרצו ללמוד?</span>
                      <Seg label="iq-mode" value={f.mode} onChange={(mode) => setF({ ...f, mode })} options={[['frontal', 'פרונטלי'], ['online', 'אונליין'], ['', 'לא משנה']]} />
                    </>
                  ) : null}
                  <span className="field-label">מתי נוח לכם? <small className="muted-text">(לא חובה)</small></span>
                  <p className="hint wg-skip-hint">אפשר לסמן כמה זמנים, או לא לסמן כלום ולהמשיך. את השעות המדויקות אפשר לתאם עם המורה בצ׳אט.</p>
                  <WeekGrid mode="pick" value={f.slots} allowed={tutor.availability} onChange={(slots) => setF({ ...f, slots })} label="בחירת זמנים נוחים" />
                  {(tutor.availability || []).length ? <p className="wg-legend"><span><i className="free" />זמן פנוי אצל המורה</span><span><i />בחרתם</span></p> : null}
                  <div className="wg-actions">
                    <span className="hint">{f.slots.length ? (f.slots.length === 1 ? 'נבחר זמן אחד' : `נבחרו ${f.slots.length} זמנים`) : 'לא נבחרו זמנים, זה בסדר גמור'}</span>
                    {f.slots.length ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setF({ ...f, slots: [] })}>ניקוי הבחירה</button> : null}
                  </div>
                </>
              ) : null}
              {step === 2 ? (
                <>
                  <label className="field-label" htmlFor="iq-note">הודעה אישית למורה <small className="muted-text">(לא חובה)</small></label>
                  <textarea id="iq-note" className="input inq-note" rows={4} maxLength={600} value={f.note}
                    placeholder="ספרו למורה במילים שלכם: מה קשה לכם, מתי המבחן, שאלות על השיעורים…"
                    onChange={(e) => setF({ ...f, note: e.target.value })} />
                  <p className="hint inq-count"><bdi dir="ltr">{f.note.length}/600</bdi></p>
                  <span className="field-label" id="iq-via">איך המורה יחזור אליכם?</span>
                  <div className="chips wrap-chips" role="group" aria-labelledby="iq-via">
                    {VIA.map(([v, label]) => <button key={v} type="button" className="chip" aria-pressed={f.via.includes(v)} onClick={() => toggleVia(v)}>{label}</button>)}
                  </div>
                  {!editDetails ? (
                    <div className="my-details">
                      <div><b>{f.name}</b><span className="muted-text"><bdi>{[f.phone, f.email].filter(Boolean).join(' · ') || (f.via.includes('phone') ? 'חסר מספר טלפון' : '')}</bdi></span></div>
                      <button type="button" className="linkish small" onClick={() => setEditDetails(true)}>שינוי</button>
                    </div>
                  ) : (
                    <>
                      <label className="field-label" htmlFor="iq-name">שם <span className="req" aria-hidden="true">*</span></label>
                      <input id="iq-name" className="input" required autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
                      <label className="field-label" htmlFor="iq-phone">טלפון{f.via.includes('phone') ? <> <span className="req" aria-hidden="true">*</span></> : null}</label>
                      <input id="iq-phone" className="input" type="tel" required={f.via.includes('phone')} autoComplete="tel" inputMode="tel" dir="ltr" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
                      <label className="field-label" htmlFor="iq-email">מייל{f.via.includes('email') ? <> <span className="req" aria-hidden="true">*</span></> : null}</label>
                      <input id="iq-email" className="input" type="email" required={f.via.includes('email')} autoComplete="email" dir="ltr" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
                      <label className="check-line"><input type="checkbox" checked={f.save} onChange={(e) => setF({ ...f, save: e.target.checked })} /> לשמור את הפרטים לפעם הבאה</label>
                    </>
                  )}
                  <p className="hint share-note">{f.phone.trim() ? 'הטלפון והמייל יופיעו למורה בפנייה, כדי שיוכל לחזור אליכם.' : 'המייל יופיע למורה בפנייה, כדי שיוכל לחזור אליכם.'}</p>
                  <span className="field-label">כך המורה יקבל את הפנייה</span>
                  <pre className="inq-preview">{buildInquiryText(tutor, f)}</pre>
                </>
              ) : null}
            </div>
            <div className="wiz-actions">
              {step < 2
                ? <button type="submit" className="btn btn-brand" disabled={!canNext} aria-describedby={!canNext ? 'iq-missing' : undefined}>{step === 1 && !f.slots.length ? 'דילוג והמשך' : 'המשך'}</button>
                : <button type="submit" className="btn btn-brand" disabled={busy}>{busy ? 'שולחים…' : 'שליחת הפנייה'}</button>}
              {step > 0 ? <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)}>חזרה</button> : null}
              {!canNext ? <p className="hint wiz-missing" id="iq-missing">כדי להמשיך, בחרו {[!f.lessons && 'כמה שיעורים', !f.goal && 'מה המטרה'].filter(Boolean).join(' ו')}.</p> : null}
            </div>
          </>
        )}
      </form>
    </dialog>
  );

  return (
    <div className="inq-box">
      {last ? (
        // The conversation itself lives in the personal area; here only a short status and a way there.
        <div className="inq-sent">
          <div className="inq-sent-top"><b>כבר פניתם ל{tutor.name.split(' ')[0]}</b><StatusTag status={last.status} /></div>
          <p className="hint">{last.status === 'declined' ? `התשובה של ${tutor.name.split(' ')[0]}: הפנייה לא מתאימה כרגע, והשיחה נסגרה. אפשר לשלוח פנייה חדשה, למשל בזמנים או בנושא אחר.` : last.status === 'new' && !last.messageCount ? 'המורה עוד לא ענה. בדרך כלל עונים תוך יום.' : 'אפשר להמשיך את השיחה כאן.'}</p>
          <button type="button" className={'btn go ' + (last.status === 'declined' ? 'btn-ghost btn-sm' : 'btn-brand')} onClick={() => setChat(true)} aria-expanded={chat}>{last.status === 'declined' ? 'לשיחה שנסגרה' : `לשיחה עם ${tutor.name.split(' ')[0]}`}</button>
        </div>
      ) : null}
      {last && chat ? <ChatWindow q={{ ...last, tutor }} onClose={() => setChat(false)} /> : null}
      <button type="button" className={'btn go ' + (last && last.status !== 'declined' ? 'btn-ghost btn-sm' : 'btn-brand')} onClick={start}>{last ? 'פנייה חדשה' : 'שליחת פנייה למורה'}</button>
      {!user ? <p className="hint">כדי לפנות למורה צריך חשבון. הכניסה מהירה, עם Google או עם מייל, ואחריה אפשר לדבר עם המורה בצ׳אט באתר.</p> : null}
      <GuestRequest tutor={tutor} />
      {wizard}
    </div>
  );
}

/** Every chat opens in a window of its own that covers the site: photo and name on top, the conversation below. */
export function ChatOverlay({ who, avatar, status, onClose, children, label }) {
  useBackToClose(true, onClose);
  const win = useRef(null);
  // Accessibility: like the site's other windows, focus moves into the chat when it opens, Tab stays inside it,
  // and when it closes focus goes back to the button that opened it.
  useEffect(() => {
    const opener = document.activeElement;
    const el = win.current;
    const t = setTimeout(() => (el?.querySelector('textarea, input:not([type="hidden"])') || el?.querySelector('button'))?.focus({ preventScroll: true }), 30);
    const trap = (e) => {
      if (e.key !== 'Tab' || !el) return;
      const items = [...el.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (!el.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', trap);
    return () => { clearTimeout(t); document.removeEventListener('keydown', trap); if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="chat-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section ref={win} className="chat-win" role="dialog" aria-modal="true" aria-label={label || `שיחה עם ${who}`}>
        <header className="chat-win-head">
          <Avatar tutor={avatar || { name: who }} className="chat-win-av" size={56} />
          <div className="chat-win-who"><b>{who}</b>{status ? <StatusTag status={status} /> : null}</div>
          <button type="button" className="chat-win-x" onClick={onClose} aria-label="סגירת הצ׳אט">×</button>
        </header>
        {children}
      </section>
    </div>
  );
}

function ChatWindow({ q, onClose }) {
  const t = q.tutor;
  return (
    <ChatOverlay who={t.name} avatar={t} status={q.status} onClose={onClose}>
      {q.status === 'new' && !q.messageCount ? <p className="hint chat-win-hint">המורה עוד לא ענה. בינתיים אפשר להוסיף הודעה.</p> : null}
      <InquiryChat q={q} />
    </ChatOverlay>
  );
}

/** Marks the typed text inside a suggestion. */
function Hl({ text, q }) {
  const t = (q || '').trim();
  const i = t ? text.indexOf(t) : -1;
  if (i < 0) return text;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + t.length)}</mark>{text.slice(i + t.length)}</>;
}

/** "מה רוצים ללמוד?": one free-text field over subjects and their courses (bagrut tracks with exam codes, university courses), e.g. "מתמטיקה - אינפי 1". */
export function TopicPicker({ id, value, onPick, onFree, placeholder = 'מקצוע לימוד', subjects, autoFocus, adder }) {
  const [text, setText] = useState(value || '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const ref = useRef(null);
  useEffect(() => { setText(value || ''); }, [value]);
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) { setOpen(false); setText(value || ''); } };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, [value]);
  const picked = text === value && !!value;
  // adder: pick topics one after another (tutor profile), so only topic rows and the field empties after each pick.
  const opts = (picked ? [] : searchOptions(text, adder ? 40 : 14)).filter((o) => (!subjects || subjects.includes(o.subject)) && (!adder || o.topic)).slice(0, 14);
  const pick = (o) => { onPick(o); setText(o && !adder ? optionLabel(o) : ''); setOpen(false); setActive(-1); };
  // onFree: text that matches no subject or course searches tutor names and profiles instead of being ignored.
  const free = onFree && !picked && text.trim() && !opts.length ? text.trim() : '';
  const runFree = () => { onFree(free); setOpen(false); setActive(-1); };
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(opts.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && open && opts.length) { e.preventDefault(); pick(opts[Math.max(0, active)]); }
    else if (e.key === 'Enter' && free) { e.preventDefault(); runFree(); }
    else if (e.key === 'Escape') { setOpen(false); setText(value || ''); }
  };
  return (
    <div className="combo topic-combo" ref={ref}>
      <input id={id} className="input combo-input" role="combobox" aria-expanded={open && opts.length > 0} aria-controls={id + '-list'} aria-autocomplete="list"
        aria-activedescendant={open && opts.length && active >= 0 ? `${id}-opt-${active}` : undefined}
        autoComplete="off" enterKeyHint="search" placeholder={value && !text ? value : placeholder} value={text} autoFocus={autoFocus}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }}
        // Tapping a chosen value empties the field so you can type right away; leaving without a pick brings it back.
        onFocus={() => { setOpen(true); if (picked) setText(''); }} onBlur={() => { if (!text.trim()) setText(value || ''); }}
        onClick={() => setOpen(true)} onKeyDown={key} />
      {text ? <button type="button" className="combo-btn" aria-label="ניקוי" onClick={() => { setText(''); if (value) onPick(null); }}>×</button> : null}
      {open && opts.length ? (
        <ul className="combo-list" id={id + '-list'} role="listbox" tabIndex={-1}>
          {opts.map((o, i) => (
            <li key={o.key} id={`${id}-opt-${i}`} role="option" aria-selected={i === active} className={i === active ? 'on' : ''}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }}><Hl text={o.label} q={text} /></li>
          ))}
        </ul>
      ) : open && free ? (
        <ul className="combo-list" id={id + '-list'} role="listbox" tabIndex={-1}>
          <li role="option" aria-selected="true" className="on" onMouseDown={(e) => { e.preventDefault(); runFree(); }}>
            אין מקצוע או קורס בשם הזה. לחפש "<bdi>{free}</bdi>" בשמות המורים ובפרופילים
          </li>
        </ul>
      ) : null}
    </div>
  );
}

/**
 * Weekly grid of two-hour blocks. mode "edit": tutor toggles free cells. mode "pick": student picks among
 * `allowed` cells (all cells when allowed is empty). mode "view": read only.
 */
export function WeekGrid({ value = [], onChange, mode = 'view', allowed, label = 'שעות פנויות' }) {
  const on = new Set(value);
  const ok = (k) => mode === 'edit' || !allowed || !allowed.length || allowed.includes(k);
  const toggle = (k) => onChange(on.has(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <div className={'week-grid wg-' + mode} role="table" aria-label={label}>
      <div className="wg-row wg-head" role="row">
        <span role="columnheader"><span className="sr-only">שעה</span></span>
        {WEEK_DAYS.map((d, i) => <span key={d} role="columnheader" title={WEEK_DAY_NAMES[i]}>{d}</span>)}
      </div>
      {DAY_SLOTS.map((h) => (
        <div key={h} className="wg-row" role="row">
          <span className="wg-hour" role="rowheader">{String(h).padStart(2, '0')}–{String(h + 2).padStart(2, '0')}</span>
          {WEEK_DAYS.map((d, day) => {
            const k = `${day}-${h}`;
            const cls = 'wg-cell' + (on.has(k) ? ' on' : '') + (ok(k) ? '' : ' off') + (mode === 'pick' && allowed?.includes(k) ? ' free' : '');
            const name = `${WEEK_DAY_NAMES[day]} ${h}:00`;
            if (mode === 'view') return <span key={k} role="cell" className={cls} aria-label={`${name}: ${on.has(k) ? 'פנוי' : 'לא פנוי'}`} />;
            return (
              <button key={k} type="button" role="cell" className={cls} disabled={!ok(k)} aria-pressed={on.has(k)} aria-label={name}
                onClick={() => toggle(k)} />
            );
          })}
        </div>
      ))}
    </div>
  );
}

const WHERE_FIXED = [['', 'כל הארץ'], ['online', 'אונליין']];
/** Turns what was typed in "איפה?" into search filters. Free text that isn't a city searches city and area. */
export function resolveWhere(text) {
  const v = (text || '').trim();
  if (!v || v === 'כל הארץ') return { mode: 'any', city: '', origin: null, place: '' };
  if (v === 'online' || v === 'אונליין') return { mode: 'online', city: '', origin: null, place: '' };
  // A neighbourhood ("המשתלה", "שכונת המשתלה", "המשתלה, תל אביב") searches around its centre and city.
  const bare = v.replace(/^שכונת\s+|^שכונה\s+/, '');
  const cityIn = CITIES.find((x) => bare.includes(x.name));
  const nb = NEIGHBORHOODS.find((n) => bare.split(/[,\s]+/).join(' ').includes(n.name) && (!cityIn || cityIn.name === n.city));
  if (nb) return { mode: 'any', city: nb.city, origin: { lat: nb.lat, lng: nb.lng }, place: '' };
  const c = CITIES.find((x) => x.name === v) || cityIn;
  if (c) return { mode: 'any', city: c.name, origin: { lat: c.lat, lng: c.lng }, place: '' };
  return { mode: 'any', city: '', origin: null, place: v };
}

// The saved search location: the account's "אזור מגורים" when signed in, otherwise this browser.
const WHERE_KEY = 'naflaasimon-where';
const readWhere = () => { try { return localStorage.getItem(WHERE_KEY) || ''; } catch { return ''; } };
export function useSavedWhere() {
  const { api, user } = useApp();
  const [local, setLocal] = useState(readWhere);
  // Signed in: the area given when the account was opened (editable in "פרטים אישיים"). Guests: this browser.
  const saved = (user ? user.area || '' : local).trim();
  const save = async (v) => {
    const t = (v || '').trim();
    try { if (t) localStorage.setItem(WHERE_KEY, t); else localStorage.removeItem(WHERE_KEY); } catch { /* private mode */ }
    setLocal(t);
    if (user && api.saveMyArea) { try { await api.saveMyArea(t); } catch { /* the browser copy still works */ } }
  };
  return [saved, save, !!user];
}

/** Under the "איפה?" field: use the saved place or another one, or offer to save the one typed now. */
export function SavedWhereNote({ value, onChange, inputId }) {
  const [saved, save, inAccount] = useSavedWhere();
  const [justSaved, setJustSaved] = useState(false);
  const v = (value || '').trim();
  const pin = <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
  const other = () => { onChange(''); setTimeout(() => document.getElementById(inputId)?.focus(), 0); };
  const keep = async () => { await save(v); setJustSaved(true); };
  if (justSaved && v && v === saved) return <p className="where-note">{pin}<span>נשמר. בפעם הבאה {v} כבר יחכה כאן</span></p>;
  const mine = inAccount ? 'האזור מהחשבון שלכם' : 'המיקום השמור שלכם';
  if (saved && v === saved) return <p className="where-note">{pin}<span>{mine}</span><button type="button" className="linkish" onClick={other}>מיקום אחר</button></p>;
  // Searching somewhere else once doesn't change the account's area; that is edited in the personal details.
  if (saved && v) return <p className="where-note">{pin}<button type="button" className="linkish" onClick={() => onChange(saved)}>חזרה ל{saved}</button>{inAccount ? null : <><span aria-hidden="true">·</span><button type="button" className="linkish" onClick={keep}>לשמור את {v} כמיקום קבוע</button></>}</p>;
  if (saved) return <p className="where-note">{pin}<button type="button" className="linkish" onClick={() => onChange(saved)}>להשתמש ב{inAccount ? 'אזור מהחשבון' : 'מיקום השמור'}: {saved}</button></p>;
  if (v) return <p className="where-note">{pin}<button type="button" className="linkish" onClick={keep}>{inAccount ? `לשמור את ${v} כאזור המגורים בחשבון` : `לשמור את ${v} לחיפוש הבא`}</button></p>;
  return <p className="where-note muted">{pin}<span>{inAccount ? 'עוד לא מילאתם אזור מגורים בחשבון. בחרו מקום ונשמור אותו' : 'איפה אתם גרים? נשמור את זה לחיפוש הבא'}</span></p>;
}

/** "איפה?" field: type anything, or pick from the list (cities, online, everywhere). */
export function WherePicker({ id, value, onChange, placeholder = 'עיר או שכונה' }) {
  const [saved, , user] = useSavedWhere();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const ref = useRef(null);
  const shown = value === 'online' ? '' : value;
  const typed = (shown || '').trim();
  // A value that was picked from the list (e.g. "חיפה") must not hide the other cities: show them all.
  const nbLabel = (n) => `${n.name}, ${n.city}`;
  const picked = WHERE_FIXED.some(([, l]) => l === typed) || CITIES.some((c) => c.name === typed) || NEIGHBORHOODS.some((n) => nbLabel(n) === typed);
  const q = picked ? '' : typed;
  const opts = [
    // The saved place comes first, so going back to it is one tap.
    ...(saved && saved !== typed && !q ? [[saved, '📍 ' + (user ? 'האזור מהחשבון: ' : 'המיקום השמור: ') + saved]] : []),
    // "אונליין" is chosen in "איך לומדים?", so the place list offers places only.
    ...WHERE_FIXED.filter(([v, l]) => v !== 'online' && (!q || l.includes(q))),
    ...CITIES.filter((c) => !q || c.name.includes(q)).map((c) => [c.name, c.name]),
    // Neighbourhoods only show once something is typed, so the empty list stays short.
    ...(q ? NEIGHBORHOODS.filter((n) => nbLabel(n).includes(q.replace(/^שכונת\s+|^שכונה\s+/, ''))).map((n) => [nbLabel(n), 'שכונת ' + nbLabel(n)]) : []),
  ];
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, []);
  const pick = (v) => { onChange(v); setOpen(false); setActive(-1); };
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(opts.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && open && active >= 0 && opts[active]) { e.preventDefault(); pick(opts[active][0]); }
    else if (e.key === 'Escape') setOpen(false);
  };
  return (
    <div className="combo" ref={ref}>
      <input id={id} className="input combo-input" role="combobox" aria-expanded={open} aria-controls={id + '-list'} aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 && opts[active] ? `${id}-opt-${active}` : undefined}
        autoComplete="off" placeholder={placeholder} value={shown}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={(e) => { setOpen(true); if (picked) e.target.select(); }} onClick={() => setOpen(true)} onKeyDown={key} />
      <button type="button" className="combo-btn" tabIndex={-1} aria-label="הצגת האפשרויות" onClick={() => setOpen((o) => !o)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && opts.length ? (
        <ul className="combo-list" id={id + '-list'} role="listbox" tabIndex={-1}>
          {opts.map(([v, l], i) => (
            <li key={l} id={`${id}-opt-${i}`} role="option" aria-selected={i === active} className={i === active ? 'on' : ''}
              onMouseDown={(e) => { e.preventDefault(); pick(v); }}>{l}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export const GOOGLE_ICON = (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
);

// Google's own sign-in button (Google Identity Services). With it Google's window says "נפל האסימון" / the site's address,
// instead of "chdzyvyvdypmjgupyrvg.supabase.co" as in the redirect sign-in, which looked like a scam to people.
// Until the button is ready, or where it can't work (other addresses, in-app browsers, the script blocked),
// the site's own button with the redirect sign-in is shown, so signing in always works.
let gisLoad = null;
function loadGis() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (!gisLoad) {
    gisLoad = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => (window.google?.accounts?.id ? ok(window.google) : fail(new Error('gis')));
      s.onerror = () => fail(new Error('gis'));
      document.head.appendChild(s);
      setTimeout(() => fail(new Error('gis timeout')), 8000);
    }).catch((e) => { gisLoad = null; throw e; });
  }
  return gisLoad;
}
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// Google keeps one setup per page (the last initialize wins), and the login window and the login page can both show the
// button, so it is set up once and every button listens. The nonce: Google puts its hash in the token, Supabase checks the raw value.
let gisReady = null;
const gisListeners = new Set();
function setupGis(api) {
  if (!gisReady) {
    gisReady = (async () => {
      const google = await loadGis();
      const raw = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
      google.accounts.id.initialize({
        client_id: api.auth.google.clientId, nonce: await sha256Hex(raw), ux_mode: 'popup', context: 'signin', itp_support: true, use_fedcm_for_button: true,
        callback: async ({ credential }) => {
          gisListeners.forEach((l) => l.busy(true));
          try { await api.auth.signInWithGoogleIdToken(credential, raw); gisReady = null; } catch (e) { gisListeners.forEach((l) => l.error(e.message)); }
          gisListeners.forEach((l) => l.busy(false));
        },
      });
      return google;
    })().catch((e) => { gisReady = null; throw e; });
  }
  return gisReady;
}
export function GoogleButton({ api, onError }) {
  const box = useRef(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const g = api.auth.google;
  const canGis = !!(g?.clientId && api.auth.signInWithGoogleIdToken && g.hosts.includes(window.location.hostname)
    && !isInAppBrowser() && window.crypto?.subtle);
  const errRef = useRef(onError); errRef.current = onError;
  useEffect(() => {
    if (!canGis) return undefined;
    let live = true;
    const l = { busy: (v) => live && setBusy(v), error: (m) => live && errRef.current?.(m) };
    gisListeners.add(l);
    let ro = null;
    setupGis(api).then((google) => {
      if (!live || !box.current) return;
      // Drawn at the space's real width; inside a closed login window that is 0, so wait until it opens.
      const draw = () => {
        const w = box.current?.clientWidth || 0; // not getBoundingClientRect: the opening animation scales the window
        if (!live || w < 50) return;
        ro?.disconnect();
        google.accounts.id.renderButton(box.current, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'he', width: Math.max(200, Math.min(400, w)) });
        setReady(true);
      };
      ro = new ResizeObserver(draw); ro.observe(box.current); draw();
    }, () => { /* the site's own button below keeps working */ });
    return () => { live = false; ro?.disconnect(); gisListeners.delete(l); };
  }, [canGis]); // eslint-disable-line react-hooks/exhaustive-deps
  const redirect = async () => { rememberReturn(); try { await api.auth.signInWithGoogle(); } catch (e) { onError?.(e.message); } };
  return (
    <div className="google-signin">
      {canGis ? <div ref={box} className={'gis-box' + (ready ? '' : ' gis-wait')} aria-busy={busy} /> : null}
      {ready ? (busy ? <p className="hint" role="status">מתחברים…</p> : null) : (
        <button type="button" className="btn btn-google" onClick={redirect}>{GOOGLE_ICON} המשך עם Google</button>
      )}
    </div>
  );
}

/** Where to come back to after signing in on the full-page forms. */
export function rememberReturn() {
  try { const h = currentName(); if (!/^(login|signup)$/.test(h)) sessionStorage.setItem('naflaasimon-return', h); } catch { /* private mode */ }
}

/** Choice screen: Google, email sign-in and sign-up open their own full pages; "phone only" opens the short form. */
/** Google blocks sign-in inside Instagram/Facebook/TikTok browsers: say so, and offer to copy the link for Chrome or Safari. */
export function InAppNote() {
  const [copied, setCopied] = useState(false);
  if (!isInAppBrowser()) return null;
  const copy = () => navigator.clipboard?.writeText(window.location.href).then(() => setCopied(true), () => {});
  return (
    <div className="note inapp-note" role="note">
      <b>נראה שפתחתם את האתר מתוך אפליקציה (אינסטגרם, פייסבוק או טיקטוק).</b> שם Google לא מאפשר להתחבר. אפשר להירשם עם מייל וסיסמה, או לפתוח את האתר ב־Chrome או ב־Safari.
      <button type="button" className="btn btn-line btn-sm" onClick={copy}>{copied ? 'הקישור הועתק ✓' : 'העתקת הקישור'}</button>
    </div>
  );
}

function AuthFlow({ api, guest, onBack }) {
  const { openGuest, setLoginOpen, closeGuest } = useApp();
  const [err, setErr] = useState('');
  // The sign-in page takes the place of this dialog's history entry, and remembers which page is right behind it.
  const page = (name) => {
    rememberReturn();
    const modal = !!history.state?.naflaasimonModal;
    const from = currentName();
    setLoginOpen(false); closeGuest();
    go(name, '', { replace: modal, state: modal ? { naflaasimonFrom: from } : null });
  };
  return (
    <div className="auth-flow">
      {onBack ? <button type="button" className="back-btn" onClick={onBack}>→ חזרה</button> : null}
      <InAppNote />
      <GoogleButton api={api} onError={setErr} />
      <button type="button" className="btn btn-brand" onClick={() => page('login')}>כניסה עם מייל וסיסמה</button>
      <button type="button" className="btn btn-line" onClick={() => page('signup')}>פתיחת חשבון חדש</button>
      {false && guest ? (
        <>
          <div className="login-or"><span>או</span></div>
          <button type="button" className="btn btn-ghost" onClick={() => { setLoginOpen(false); openGuest(guest); }}>להשאיר מספר טלפון בלבד (בלי צ׳אט)</button>
        </>
      ) : null}
      {err ? <p className="err">{err}</p> : null}
    </div>
  );
}

export function LoginModal() {
  const { loginOpen, setLoginOpen, loginReason, loginGuest, api, route } = useApp();
  // Closed without signing in: forget the inquiry they were about to send.
  const dismiss = () => { setPendingInquiry(null); setLoginOpen(false); };
  useBackToClose(loginOpen, dismiss);
  const [picking, setPicking] = useState(false);
  const [round, setRound] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (loginOpen && !d.open) {
      if (currentName() !== `tutor-${pendingInquiry()}`) setPendingInquiry(null); // signing in for something else
      d.showModal(); setPicking(false); setRound((r) => r + 1); }
    if (!loginOpen && d.open) d.close();
  }, [loginOpen]);
  const demo = api.mode === 'demo';
  return (
    <dialog ref={ref} className="modal" onCancel={dismiss} onClose={() => setLoginOpen(false)} onClick={(e) => { if (e.target === ref.current) dismiss(); }}>
      <div className="modal-body">
        <button type="button" className="modal-x" onClick={dismiss} aria-label="סגירה">×</button>
        <Coin size={44} />
        <h2>כניסה לנפל האסימון</h2>
        <p className="muted-text">{loginReason || (route.name === 'panel-new' ? 'נכנסים או פותחים חשבון, ומשם ממשיכים ישר לטופס המורה.' : 'מתחברים כדי לפנות למורים, לכתוב ביקורות ולהצטרף לקבוצות.')}</p>
        {demo && !picking ? (
          <button type="button" className="btn btn-google" onClick={() => setPicking(true)}>{GOOGLE_ICON} המשך עם Google</button>
        ) : demo ? (
          <div className="demo-accounts">
            <p className="demo-note">גרסת תצוגה: בחרו חשבון לדוגמה. באתר האמיתי כאן נפתח חלון ההתחברות של Google.</p>
            {api.demoUsers.map((u) => (
              <button key={u.id} type="button" className="acct" onClick={() => api.auth.signInWithGoogle(u)}>
                <span className="acct-av" style={{ background: avatarColor(u.id) }}>{initials(u.name)}</span>
                <span><b>{u.name}</b><small>{u.note}</small></span>
              </button>
            ))}
          </div>
        ) : <AuthFlow key={round} api={api} guest={loginGuest} />}
        <p className="fine">בכניסה או בהרשמה אתם מסכימים ל<a href={to('terms')} onClick={() => setLoginOpen(false)}>תנאי השימוש</a> ול<a href={to('privacy')} onClick={() => setLoginOpen(false)}>מדיניות הפרטיות</a>. לא נפרסם דבר בשמכם.</p>
      </div>
    </dialog>
  );
}

/** Required agreement to the terms and privacy policy, at sign-up. Minors confirm a parent agrees. */
export function TermsCheck({ id, checked, onChange, error }) {
  return (
    <>
      <label className="check-row terms-check" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} />
        <span>קראתי ואני מסכים/ה ל<a href={to('terms')} target="_blank" rel="noopener">תנאי השימוש</a> ול<a href={to('privacy')} target="_blank" rel="noopener">מדיניות הפרטיות</a>. אם אני מתחת לגיל 18, הוריי מסכימים לכך.</span>
      </label>
      {error ? <span className="err" id={`${id}-err`}>{error}</span> : null}
    </>
  );
}
export const TERMS_ERROR = 'כדי להמשיך צריך לאשר את תנאי השימוש ומדיניות הפרטיות';

/** Shown once after a new person signs up: name is needed, the rest is optional. */
/** After a "שכחתי סיסמה" link: choose a new password (the link alone only signs the person in). */
export function NewPasswordDialog() {
  const { api, notify } = useApp();
  const [open, setOpen] = useState(() => !!api.auth.isRecovering?.());
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener('naflaasimon:recovery', on);
    return () => window.removeEventListener('naflaasimon:recovery', on);
  }, []);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    const problem = passwordProblem(pw);
    if (problem) { setErr(problem); return; }
    if (pw !== pw2) { setErr('שתי הסיסמאות לא זהות'); return; }
    setBusy(true);
    try { await api.auth.updatePassword(pw); setOpen(false); setPw(''); setPw2(''); notify('הסיסמה החדשה נשמרה. אתם מחוברים'); } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  return (
    <dialog ref={ref} className="modal" onClose={() => setOpen(false)} aria-labelledby="np-title">
      {open ? (
        <form className="modal-body auth-form" onSubmit={submit} noValidate>
          <button type="button" className="modal-x" onClick={() => setOpen(false)} aria-label="סגירה">×</button>
          <h2 id="np-title">בחירת סיסמה חדשה</h2>
          <p className="muted-text">נכנסתם דרך הקישור ששלחנו. בחרו עכשיו סיסמה חדשה לפעם הבאה.</p>
          <label className="field-label" htmlFor="np-1">סיסמה חדשה (לפחות 8 תווים, עם אות באנגלית ומספר)</label>
          <input id="np-1" className="input" type="password" dir="ltr" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <label className="field-label" htmlFor="np-2">שוב את הסיסמה החדשה</label>
          <input id="np-2" className="input" type="password" dir="ltr" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {err ? <p className="err" role="alert">{err}</p> : null}
          <div className="form-actions"><button type="submit" className="btn btn-brand" disabled={busy}>{busy ? 'שומרים…' : 'שמירת הסיסמה'}</button></div>
        </form>
      ) : null}
    </dialog>
  );
}

export function ProfileSetup() {
  const { user, api, notify, route } = useApp();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  const [agreeErr, setAgreeErr] = useState('');
  const ref = useRef(null);
  // Every new account gets this window once, on whatever page it lands (also "הצטרפות כמורה") and however it signed up.
  // Coming back from Google sign-in lands on the home page: continue to the page the sign-in started from
  // (e.g. "פתיחת פרופיל מורה"), so a new tutor reaches the tutor form instead of the basic window.
  useEffect(() => {
    if (!user) return;
    let back = '';
    try { back = sessionStorage.getItem('naflaasimon-return') || ''; } catch { /* private mode */ }
    // Only on the home page (where Google and the confirmation mail bring people back); the sign-in pages handle their own return.
    if (/^(login|signup)$/.test(route?.name || '')) return;
    // Cleared on every page: one left from an earlier sign-in used to send the next one to the wrong place.
    try { sessionStorage.removeItem('naflaasimon-return'); } catch { /* private mode */ }
    if (route?.name && route.name !== 'home') return;
    const tutorId = api.auth.isRecovering?.() ? null : pendingInquiry();
    if (tutorId) go(`tutor-${tutorId}`);
    else if (back && back !== 'home') go(back);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = !!user && api.mode !== 'demo' && user.profileDone === false;
  const emailName = (user?.email || '').split('@')[0];
  const askTerms = !user?.termsAccepted; // the mail sign-up form asked already
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (show && !d.open) { setF({ name: !user.nameGiven && user.name === emailName ? '' : user.name || '', phone: user.phone || '', birthDate: '', area: user.area || '' }); d.showModal(); }
    if (!show && d.open) d.close();
  }, [show, user]);
  // Changed your mind while signing up? Closing the window (×, "לא עכשיו", Esc or the phone's back button) signs you out
  // again, so you're back where you were, as a guest. Using the site signed in still needs the name and terms first.
  const leave = () => { if (!busy) setPendingInquiry(null); if (!busy) api.auth.signOut().catch(() => {}); };
  // Armed a moment later: the login window closes at the same time and steps back in history, which would eat this entry.
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!show) { setArmed(false); return undefined; } const t = setTimeout(() => setArmed(true), 400); return () => clearTimeout(t); }, [show]);
  useBackToClose(show && armed, leave);
  // Chrome on Android lets a second "back" close a dialog without asking: while it is still needed, it opens again.
  const showRef = useRef(show); showRef.current = show;
  const reopen = () => setTimeout(() => { const d = ref.current; if (showRef.current && d && !d.open) d.showModal(); }, 0);
  const needAgree = () => { if (agree || !askTerms) return false; setAgreeErr(TERMS_ERROR); return true; };
  const save = async (e) => {
    e.preventDefault();
    if (needAgree()) return;
    if (!f.name.trim()) { notify('כתבו שם', true); return; }
    if (f.name.trim().length < 2 || f.name.trim().length > 60) { notify('השם צריך להיות בין 2 ל־60 תווים', true); return; }
    if (f.phone.trim() && !isPhone(f.phone)) { notify('בדקו את מספר הטלפון: ' + PHONE_HINT, true); return; }
    setBusy(true);
    try { await api.saveMyContact({ name: f.name.trim(), phone: f.phone.trim(), birthDate: f.birthDate, area: f.area }); notify('נשמר. ברוכים הבאים!'); if (askTerms) api.auth.acceptTerms?.().catch(() => {}); } catch (err) { notify(err.message, true); }
    setBusy(false);
  };
  return (
    <dialog ref={ref} className="modal modal-wide setup-modal" onClose={reopen} onCancel={(e) => { e.preventDefault(); leave(); }}>
      {f && user ? (
        <form className="modal-body setup-form" onSubmit={save} noValidate>
          <button type="button" className="modal-x" onClick={leave} aria-label="ביטול ההרשמה ויציאה">×</button>
          <Coin size={44} />
          <h2>ברוכים הבאים</h2>
          <p className="muted-text">שם נדרש כדי שמורים ידעו מי פונה. הפרטים נשמרים אצלנו ולא מוצגים באתר.</p>
          <label className="field-label" htmlFor="su-name">שם <span className="req" aria-hidden="true">*</span></label>
          <input id="su-name" className="input" aria-required="true" autoComplete="name" maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <p className="fine">המייל שלכם: <bdi>{user.email}</bdi></p>
          <details className="setup-more">
          <summary>טלפון ועוד פרטים (לא חובה)</summary>
          <label className="field-label" htmlFor="su-phone">טלפון</label>
          <input id="su-phone" className="input" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          <label className="field-label" htmlFor="su-birth">תאריך לידה <small className="muted-text">(אי אפשר לשנות אחר כך)</small></label>
          <BirthDateInput id="su-birth" value={f.birthDate} onChange={(v) => setF((x) => ({ ...x, birthDate: v }))} />
          <label className="field-label" htmlFor="su-area">אזור מגורים</label>
          <input id="su-area" className="input" list="su-cities" autoComplete="off" placeholder="עיר או שכונה" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} />
          <datalist id="su-cities">{CITIES.map((c) => <option key={c.name} value={c.name} />)}</datalist>
          </details>
          {/* Terms and the save button stay in view at the bottom, also when the window has to scroll on a small screen. */}
          <div className="setup-foot">
            {askTerms ? <TermsCheck id="su-terms" checked={agree} onChange={(v) => { setAgree(v); if (v) setAgreeErr(''); }} error={agreeErr} /> : null}
            <div className="form-actions"><button type="submit" className="btn btn-brand" disabled={busy}>{busy ? 'שומרים…' : 'שמירה והמשך'}</button></div>
            <button type="button" className="linkish small setup-leave" onClick={leave}>לא עכשיו, לצאת מהחשבון</button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}

function Icon({ d }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
}
const ICONS = {
  home: <Icon d={<><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /></>} />,
  search: <Icon d={<><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>} />,
  groups: <Icon d={<><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M15 14.5c3 0 6 1.8 6 5.5" /></>} />,
  panel: <Icon d={<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M9 9v11" /></>} />,
  chats: <Icon d={<><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></>} />,
};

/** "צ'אטים": where a person's conversations live (tutor view → inquiries from students, otherwise their own chats),
 *  and how many messages arrived since they last opened it on this device. */
const CHATS_SEEN = 'naflaasimon-chats-seen';
export function useChats() {
  const { user, api, route, version } = useApp();
  const [mine] = useMyTutor();
  const [studentView] = useStudentView();
  const asTutor = !!(user && mine && !studentView);
  const target = asTutor ? 'panel-inbox' : 'panel-seats';
  const here = route.name === target || route.name === 'chat';
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!user) { setCount(0); return; }
    const now = new Date().toISOString();
    if (here) { try { localStorage.setItem(CHATS_SEEN, now); } catch { /* private mode */ } setCount(0); return; }
    let since = ''; try { since = localStorage.getItem(CHATS_SEEN) || ''; } catch { /* private mode */ }
    if (!since) { since = new Date(Date.now() - 7 * 864e5).toISOString(); }
    let live = true;
    (api.unreadChatCount ? api.unreadChatCount(since, asTutor) : Promise.resolve(0)).then((n) => { if (live) setCount(n || 0); }).catch(() => {});
    return () => { live = false; };
  }, [user?.id, asTutor, here, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return { target, count, show: !!user };
}
const ChatBadge = ({ n }) => (n ? <span className="chat-badge" aria-label={`${n} הודעות חדשות`}>{n > 9 ? '9+' : n}</span> : null);

const POP_ICONS = {
  tutor: <Icon d={<><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M7 20h10M12 16v4M7 9l3 3 5-5" /></>} />,
  student: <Icon d={<><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c3 2.5 9 2.5 12 0v-5" /></>} />,
  admin: <Icon d={<><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></>} />,
};

// A tutor sees the site as a tutor by default; "היכנס בתור תלמיד" switches this browser to the student view.
const VIEW_KEY = 'naflaasimon-student-view';
export function useStudentView() {
  const read = () => { try { return localStorage.getItem(VIEW_KEY) === '1'; } catch { return false; } };
  const [on, setOn] = useState(read);
  useEffect(() => { const f = () => setOn(read()); window.addEventListener('naflaasimon:view', f); return () => window.removeEventListener('naflaasimon:view', f); }, []);
  const set = (v) => {
    try { if (v) localStorage.setItem(VIEW_KEY, '1'); else localStorage.removeItem(VIEW_KEY); } catch { /* private mode */ }
    setOn(v); window.dispatchEvent(new Event('naflaasimon:view'));
  };
  return [on, set];
}

export function UserMenu() {
  const { user, api, version } = useApp();
  // A red dot tells the student a tutor answered "לא מתאים" (until they open that conversation).
  const [myInq] = useLoad(() => api.myInquiries().catch(() => []), [user.id, version]);
  const [, bump] = useState(0);
  useEffect(() => { const on = () => bump((n) => n + 1); window.addEventListener('naflaasimon:seen', on); return () => window.removeEventListener('naflaasimon:seen', on); }, []);
  const seenDeclined = declinedSeen();
  const declinedNew = (myInq || []).filter((q) => q.status === 'declined' && !isDeclineSeen(q, seenDeclined)).length;
  const [mine] = useMyTutor();
  const isTutor = !!mine;
  const [studentView, setStudentView] = useStudentView();
  const tutorMode = isTutor && !studentView;
  const switchView = (toStudent) => { setOpen(false); setStudentView(toStudent); go(toStudent ? 'panel-seats' : 'panel'); };
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('click', close); return () => document.removeEventListener('click', close);
  }, []);
  // On a phone the menu covers the whole screen, so the page behind must not scroll; Escape closes it.
  useEffect(() => {
    if (!open) return undefined;
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', key);
    document.documentElement.classList.add('menu-open');
    return () => { document.removeEventListener('keydown', key); document.documentElement.classList.remove('menu-open'); };
  }, [open]);
  return (
    <div className="user-menu" ref={ref}>
      <button type="button" className={'user-btn' + (tutorMode ? ' is-tutor' : '')} onClick={() => setOpen(!open)} aria-expanded={open}>
        {(tutorMode && mine?.photo) || user.avatar ? <img src={(tutorMode && mine?.photo) || user.avatar} alt="" /> : <span className="acct-av" style={{ background: avatarColor(user.id) }}>{initials(user.name)}</span>}
        <span className="user-name">{user.name.split(' ')[0]}</span>
        {tutorMode ? <span className="role-seg">מורה</span> : null}
        {declinedNew ? <span className="dot-new" aria-label="יש עדכון בשיחות שלך" /> : null}
      </button>
      {open ? (
        <div className="user-pop" role="dialog" aria-label="התפריט שלי">
          <div className="pop-head">
            <b>{user.name}</b>{tutorMode ? <span className="role-tag">מורה</span> : null}{user.isAdmin ? <span className="tag brass">מנהל</span> : null}
            <button type="button" className="pop-close" onClick={() => setOpen(false)} aria-label="סגירת התפריט">×</button>
          </div>
          {/* Each area is its own coloured box with an icon, so "פאנל מורה" and "פאנל תלמיד" are easy to tell apart. */}
          {/* A tutor sees only the tutor panel; "היכנס בתור תלמיד" at the bottom switches to the student view. */}
          {tutorMode ? (
            <section className="pop-sec pop-tutor" aria-label="פאנל מורה">
              <span className="pop-title">{POP_ICONS.tutor}פאנל מורה</span>
              <a href={to('panel')} onClick={() => setOpen(false)}>פרופיל המורה שלי</a>
              <a href={to('panel-inbox')} onClick={() => setOpen(false)}>פניות מתלמידים</a>
              <a href={to('panel-groups')} onClick={() => setOpen(false)}>הקבוצות שלי</a>
              <a href={to('panel-me')} onClick={() => setOpen(false)}>הפרטים האישיים שלי</a>
            </section>
          ) : (
            <section className="pop-sec pop-student" aria-label="החשבון שלי">
              <span className="pop-title">{POP_ICONS.student}החשבון שלי</span>
              <a href={to('panel-seats')} onClick={() => setOpen(false)}>השיחות וההרשמות שלי{declinedNew ? <span className="badge"><bdi>{declinedNew}</bdi></span> : null}</a>
              <a href={to('panel-me')} onClick={() => setOpen(false)}>הפרטים האישיים שלי</a>
            </section>
          )}
          {user.isAdmin ? (
            <section className="pop-sec pop-admin" aria-label="ניהול האתר">
              <span className="pop-title">{POP_ICONS.admin}ניהול האתר</span>
              <a href={to('panel-admin')} onClick={() => setOpen(false)}>אישור וניהול מורים</a>
              <a href={to('panel-stats')} onClick={() => setOpen(false)}>סטטיסטיקות</a>
            </section>
          ) : null}
          <button type="button" className="pop-out" onClick={() => { setOpen(false); api.auth.signOut(); }}>התנתקות</button>
          {isTutor ? <button type="button" className="pop-switch" onClick={() => switchView(tutorMode)}>{tutorMode ? 'היכנס בתור תלמיד' : 'חזרה לתצוגת מורה'}</button> : null}
        </div>
      ) : null}
    </div>
  );
}

/** Shown while there is no internet connection. */
export function OfflineBar() {
  const { online } = useApp();
  if (online) return null;
  return <div className="offline-bar" role="status">אין חיבור לאינטרנט. מוצג המידע האחרון שנטען, ונעדכן כשהחיבור יחזור.</div>;
}

export function Header() {
  const { user, setLoginOpen, route, api } = useApp();
  const [mine] = useMyTutor();
  const isTutor = !!(user && mine);
  const chats = useChats();
  const cur = (n) => (route.name === n || route.name.startsWith(n + '-') ? 'page' : undefined);
  return (
    <>
      <header className="top">
        <div className="wrap">
          <a className="logo" href={to('')} onClick={(e) => { e.preventDefault(); go(''); }}>
            <Coin />
            <span className="logo-text"><b>נפל האסימון</b><small>מורים פרטיים למתמטיקה ועוד</small><span className="sr-only">, לדף הבית</span></span>
          </a>
          <nav className="links" aria-label="ראשי">
            <a href={to('search')} aria-current={cur('search')}>חיפוש מורים</a>
            <a href={to('groups')} aria-current={cur('groups')}>קבוצות למידה</a>
            {chats.show ? <a href={to(chats.target)} aria-current={route.name === chats.target || route.name === 'chat' ? 'page' : undefined}>אזור אישי<ChatBadge n={chats.count} /></a> : null}
          </nav>
          <div className="top-actions">
            {user ? <UserMenu /> : route.name === 'login' || route.name === 'signup' ? null : <button type="button" className="btn btn-line" onClick={() => setLoginOpen(true)}>כניסה<span className="hide-sm-text"> / הרשמה</span></button>}
            {isTutor ? null : <a className="btn btn-brass hide-sm" href={to('panel-new')}>פתיחת פרופיל מורה</a>}
            {isTutor || route.name === 'panel-new' ? null : <a className="btn btn-brass join-tutor-sm" href={to('panel-new')}>הצטרפות כמורה</a>}
          </div>
        </div>
      </header>
      {api.mode === 'demo' ? <div className="demo-strip"><div className="wrap">גרסת תצוגה: כל הנתונים לדוגמה, והכניסה עם Google מדומה.</div></div> : null}
    </>
  );
}

export function BottomNav() {
  const { route, user } = useApp();
  const [mine] = useMyTutor();
  const chats = useChats();
  // One "אזור אישי" item: it opens the conversations (as in the top menu) and carries the red count of new messages.
  const me = chats.show ? chats.target : user && !mine ? 'panel-seats' : 'panel';
  const items = [['', 'home', 'בית'], ['search', 'search', 'חיפוש'], ['groups', 'groups', 'קבוצות'], [me, 'panel', 'אזור אישי']];
  const active = (n) => (n === '' ? route.name === 'home' : route.name === n || route.name.startsWith(n + '-') || (n === 'search' && route.name === 'tutor') || (n === 'groups' && route.name === 'group') || (n.startsWith('panel') && (route.name === 'chat' || route.name.startsWith('panel'))));
  return (
    <nav className="bottom-nav" aria-label="ניווט מהיר">
      {items.map(([h, icon, label]) => (
        <a key={icon} href={to(h)} onClick={(e) => { if (!h) { e.preventDefault(); go(''); } }} aria-current={active(h) ? 'page' : undefined}>
          <span className="bn-ic">{ICONS[icon]}{icon === 'panel' ? <ChatBadge n={chats.count} /> : null}</span><span>{label}</span>
        </a>
      ))}
    </nav>
  );
}

export function Footer() {
  const { api, reload, notify } = useApp();
  return (
    <footer>
      <div className="wrap">
        <nav aria-label="קישורים">
          <a href={to('search')}>חיפוש מורים</a><a href={to('groups')}>קבוצות למידה</a><a href={to('groups-marathons')}>מרתונים</a><a href={to('panel-new')}>למורים</a><a href={to('about')}>אודות</a><a href={to('terms')}>תנאי שימוש</a><a href={to('privacy')}>מדיניות פרטיות</a><a href={to('cookies')}>עוגיות</a><a href={to('accessibility')}>הצהרת נגישות</a><a href={to('contact')}>צור קשר</a>
        </nav>
        <p>© 2026 נפל האסימון · מורים פרטיים למתמטיקה ועוד
          {api.mode === 'demo' ? <> · <button type="button" className="linkish" onClick={() => { api.resetDemo(); reload(); notify('נתוני ההדגמה אופסו'); }}>איפוס נתוני ההדגמה</button></> : null}
        </p>
      </div>
    </footer>
  );
}

export function Toast() {
  const { toast } = useApp();
  const ref = useRef(null);
  // A popover sits in the browser's top layer, so the message shows above an open dialog too.
  useEffect(() => { const el = ref.current; if (el?.showPopover) { try { el.showPopover(); } catch { /* already shown */ } } }, [toast]);
  if (!toast) return null;
  return <div ref={ref} popover="manual" className={'toast' + (toast.bad ? ' bad' : '')} role="status">{toast.text}</div>;
}

export function Empty({ title, children }) {
  return <div className="empty"><Coin size={40} /><h3>{title}</h3>{children}</div>;
}

/** Grey placeholder cards the size of the search results, so the footer stays put while the list loads. */
export function SkeletonRows({ n = 4 }) {
  return <div className="skel-list" aria-busy="true"><span className="sr-only">טוען…</span>{Array.from({ length: n }, (_, i) => <div key={i} className="skel-card" />)}</div>;
}

export function Loading() {
  return <div className="loading" role="status"><Coin size={34} /><span>טוען…</span></div>;
}

/**
 * Shows the spinning coin while `busy`, then the content. The content stays mounted (hidden) underneath, so its
 * own data loads start right away and the pause never adds time to a real load. The area keeps its last height,
 * so the footer does not jump while the coin spins.
 */
export function Pending({ busy, children }) {
  const ref = useRef(null);
  const height = useRef(0);
  useLayoutEffect(() => { if (!busy && ref.current) height.current = ref.current.offsetHeight; });
  return (
    <div ref={ref} className="pending" aria-busy={busy || undefined} style={busy && height.current ? { minHeight: height.current } : undefined}>
      {busy ? <Loading /> : null}
      <div hidden={busy}>{children}</div>
    </div>
  );
}

/**
 * Page change: a short coin-drop, like an asimon falling into the payphone slot (≈0.5s, small and quiet).
 * Only on the important moves: opening the site, a tutor profile, a group page, and entering
 * the personal area. Moving between lists stays instant.
 */
const IMPORTANT = (name) => name === 'tutor' || name === 'group' || name.startsWith('panel');
export function CoinTransition() {
  const { route } = useApp();
  const [n, setN] = useState(0);
  const prev = useRef(null);
  useEffect(() => {
    const key = route.name.startsWith('panel') ? 'panel' : route.name + (route.id || '');
    const first = prev.current === null;
    const changed = prev.current !== key;
    prev.current = key;
    if (changed && (first || IMPORTANT(route.name))) setN((x) => Math.abs(x) + 1);
  }, [route]);
  useEffect(() => {
    if (n <= 0) return undefined;
    const t = setTimeout(() => setN((x) => (x === n ? -x : x)), 520);
    return () => clearTimeout(t);
  }, [n]);
  if (n <= 0) return null;
  return (
    <div className="coin-veil" key={n} aria-hidden="true">
      <svg className="cv-svg" viewBox="0 0 120 150" width="64" height="80">
        <defs><clipPath id="cv-clip"><rect x="0" y="0" width="120" height="118" /></clipPath></defs>
        <g clipPath="url(#cv-clip)"><g className="cv-coin">
          <circle cx="60" cy="40" r="26" fill="#DFC166" stroke="#3A3130" strokeWidth="3" />
          <circle cx="60" cy="40" r="19" fill="none" stroke="#1A1406" strokeOpacity=".25" strokeWidth="2.4" />
          <rect x="44" y="37" width="32" height="6" rx="3" fill="#1A1406" fillOpacity=".55" />
        </g></g>
        <rect className="cv-slot" x="22" y="112" width="76" height="12" rx="6" fill="#3A3130" />
        <g className="cv-spark" stroke="#DFC166" strokeWidth="4" strokeLinecap="round">
          <path d="M14 100l-8-8M106 100l8-8M60 92v-12" />
        </g>
      </svg>
    </div>
  );
}

export const REPORT_REASONS = [
  ['behavior', 'התנהגות לא הולמת בשיעור או בשיחה'],
  ['harassment', 'הטרדה, איומים או תוכן פוגעני'],
  ['fake', 'פרופיל מזויף או פרטים לא נכונים'],
  ['payment', 'בעיה בתשלום או ניסיון הונאה'],
  ['other', 'משהו אחר'],
];

/** "דיווח על המורה": a quiet link that opens a short form. Reports reach the site admins only, never the tutor. */
export function ReportTutor({ tutor }) {
  const { api, user, requireLogin, notify } = useApp();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const ref = useRef(null);
  useBackToClose(open, () => setOpen(false));
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  if (user && user.id === tutor.ownerId) return null;
  const start = () => {
    if (!requireLogin('כדי לדווח על מורה צריך להתחבר. הדיווח מגיע רק לצוות האתר, ושם המדווח לא נחשף למורה.')) return;
    setReason(''); setDetails(''); setSent(false); setOpen(true);
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!reason) { notify('בחרו מה קרה', true); return; }
    setBusy(true);
    try { await api.reportTutor({ tutorId: tutor.id, reason, details: details.trim() }); setSent(true); } catch (err) { notify(err.message, true); }
    setBusy(false);
  };
  const first = tutor.name.split(' ')[0];
  return (
    <>
      <button type="button" className="report-link" onClick={start}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" /></svg>
        דיווח על המורה
      </button>
      <dialog ref={ref} className="modal" onClose={() => setOpen(false)} onClick={(e) => { if (e.target === ref.current) setOpen(false); }} aria-labelledby="rp-title">
        <div className="modal-body report-body">
          <button type="button" className="modal-x" onClick={() => setOpen(false)} aria-label="סגירה">×</button>
          {sent ? (
            <>
              <h2 id="rp-title">תודה, הדיווח התקבל</h2>
              <p className="muted-text">צוות נפל האסימון יבדוק אותו. לא תישלח על כך הודעה אל {first}, ושם המדווח לא נחשף.</p>
              <p className="muted-text">אם יש סכנה מיידית, פנו למשטרה בטלפון <bdi>100</bdi>.</p>
              <button type="button" className="btn btn-brand" onClick={() => setOpen(false)}>סגירה</button>
            </>
          ) : (
            <form className="report-form" onSubmit={submit}>
              <h2 id="rp-title">דיווח על {tutor.name}</h2>
              <p className="muted-text">הדיווח מגיע רק לצוות האתר. המורה לא רואה אותו, ושם המדווח לא נחשף.</p>
              <fieldset>
                <legend className="field-label">מה קרה?</legend>
                {REPORT_REASONS.map(([k, label]) => (
                  <label key={k} className="check-line"><input type="radio" name="rp-reason" value={k} checked={reason === k} onChange={() => setReason(k)} /> {label}</label>
                ))}
              </fieldset>
              <label className="field-label" htmlFor="rp-details">פרטים (לא חובה)</label>
              <textarea id="rp-details" className="input" rows={4} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="מה קרה ומתי. כמה שיותר פרטים יעזרו לנו לבדוק." />
              <div className="form-actions">
                <button type="submit" className="btn btn-brand" disabled={busy || !reason}>{busy ? 'שולחים…' : 'שליחת הדיווח'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>ביטול</button>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}

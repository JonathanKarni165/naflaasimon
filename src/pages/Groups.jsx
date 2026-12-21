import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useLoad, useMinLoad, to } from '../state.jsx';
import { optionLabel, norm } from '../data/topics.js';
import { money, dateLong, relDays, dateShort, isPhone, PHONE_HINT, groupEnded, sessionsLeft } from '../lib/format.js';
import { useSearchLog } from '../lib/searchlog.js';
import { GroupCard, GuestRequest, Seg, TopicPicker, SeatDots, Avatar, Verified, Stars, Loading, Empty, ChatOverlay, ExampleTag, Pending, useStickToBottom } from '../components/ui.jsx';

export const isMarathon = (g) => Number(g.sessions) <= 1 || /מרתון/.test(g.title || '');

export function Groups({ initialKind = 'any' }) {
  const { groups, filters } = useApp();
  // Filters live in the address (/groups-marathons/?subject=…&mode=online), so reload and shared links keep them.
  const [url] = useState(() => new URLSearchParams(window.location.search));
  const fromUrl = [...url.keys()].length > 0;
  const pickMode = (m) => (m === 'online' || m === 'frontal' ? m : 'any');
  // Same "מה רוצים ללמוד?" field as the tutor search: a subject or one of its courses.
  const [pick, setPick] = useState(fromUrl ? { subject: url.get('subject') || '', topic: url.get('topic') || '' } : { subject: filters.subject || '', topic: filters.topic || '' });
  const { subject, topic } = pick;
  const [mode, setMode] = useState(pickMode(fromUrl ? url.get('mode') : filters.mode));
  const [kind, setKind] = useState(initialKind === 'any' && url.get('kind') === 'course' ? 'course' : initialKind);
  const [q, setQ] = useState(url.get('q') || '');
  const [qFromTopic, setQFromTopic] = useState(false);
  const [onlyOpen, setOnlyOpen] = useState(url.get('full') !== '1');
  useEffect(() => {
    const p = new URLSearchParams();
    if (subject) p.set('subject', subject);
    if (topic) p.set('topic', topic);
    if (mode !== 'any') p.set('mode', mode);
    if (q.trim()) p.set('q', q.trim());
    if (kind === 'course') p.set('kind', 'course');
    if (!onlyOpen) p.set('full', '1');
    const qs = p.toString();
    const next = to(kind === 'marathon' ? 'groups-marathons' : 'groups') + (qs ? '?' + qs : '');
    if (next !== window.location.pathname + window.location.search) history.replaceState(history.state, '', next);
  }, [subject, topic, mode, q, kind, onlyOpen]);
  const list = useMemo(() => {
    const words = q.trim().split(/\s+/).filter(Boolean);
    const out = (groups || [])
      .filter((g) => !groupEnded(g))
      .filter((g) => (!subject || g.subject === subject) && (mode === 'any' || g.mode === mode) && (!onlyOpen || g.seatsTaken < g.maxSeats))
      .filter((g) => kind === 'any' || (kind === 'marathon') === isMarathon(g))
      .filter((g) => {
        if (!words.length) return true;
        const hay = [g.title, g.description, g.subject, g.level, g.city, g.location, g.tutor?.name].filter(Boolean).join(' ');
        return words.every((w) => hay.includes(w));
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    if (!topic) return out;
    // Groups that name the chosen course or exam come first; the rest of the subject follows.
    const hit = (g) => norm([g.title, g.description, g.level].filter(Boolean).join(' ')).includes(norm(topic).replace(/^שאלון /, ''));
    return [...out.filter(hit), ...out.filter((g) => !hit(g))];
  }, [groups, subject, topic, mode, onlyOpen, kind, q]);
  const busy = useMinLoad(JSON.stringify([subject, topic, mode, kind, q, onlyOpen]), !!groups);
  useSearchLog('groups', { subject, topic, q, mode }, groups ? list.length : null, groups ? list.filter((g) => !g.tutor?.isExample).length : null);
  // How many groups the "רק עם מקום פנוי" box hides from the current results.
  const hiddenFull = useMemo(() => (onlyOpen ? (groups || []).filter((g) => !groupEnded(g) && g.seatsTaken >= g.maxSeats
    && (!subject || g.subject === subject) && (mode === 'any' || g.mode === mode) && (kind === 'any' || (kind === 'marathon') === isMarathon(g))).length : 0), [groups, onlyOpen, subject, mode, kind]);

  return (
    <main id="main" tabIndex={-1} className="wrap page-pad">
      <div className="page-head">
        <h1>קבוצות למידה ומרתונים{subject ? ` ב${subject}` : ''}{topic ? `, ${topic}` : ''}</h1>
        <p className="muted-text">מורים מעלים קבוצה עם מטרה, תאריך ומחיר לתלמיד. שומרים מקום בלחיצה ושואלים את המורה ישירות.</p>
      </div>
      <div className="group-filters">
        <div className="gf-search">
          <div className="topic-search">
            <label className="field-label" htmlFor="g-topic">מה רוצים ללמוד?</label>
            {/* Free text that is not a subject searches titles, descriptions and tutor names (the same as the word field). */}
            <TopicPicker id="g-topic" value={optionLabel(pick) || (qFromTopic ? q : '')} onPick={(o) => { setPick(o
              ? { subject: o.subject, topic: o.topic }
              : { subject: '', topic: '' }); if (qFromTopic) { setQ(''); setQFromTopic(false); } }}
              onFree={(text) => { setPick({ subject: '', topic: '' }); setQ(text); setQFromTopic(true); }} />
          </div>
          <div className="topic-search">
            <label className="field-label" htmlFor="g-q">שם מורה, עיר או מילה</label>
            <input id="g-q" className="input" type="search" placeholder="למשל רמת גן" value={q} onChange={(e) => { setQ(e.target.value); setQFromTopic(false); }} />
          </div>
        </div>
        <div className="gf-row">
          <span className="sr-only" id="g-kind">סוג קבוצה</span>
          <Seg label="g-kind" value={kind} onChange={setKind} options={[['any', 'הכול'], ['marathon', 'מרתונים'], ['course', 'קבוצות קבועות']]} />
          <span className="sr-only" id="g-mode">איפה</span>
          <Seg label="g-mode" value={mode} onChange={setMode} options={[['any', 'לא משנה'], ['online', 'אונליין'], ['frontal', 'פרונטלי']]} />
          <label className="check"><input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} /> רק עם מקום פנוי</label>
        </div>
        <p className="sr-only" role="status">{groups && !busy ? `נמצאו ${list.length} ${list.length === 1 ? 'קבוצה' : 'קבוצות'}` : ''}</p>
        {groups && !busy ? <p className="muted-text gf-count"><bdi>{list.length}</bdi> {list.length === 1 ? 'קבוצה' : 'קבוצות'}{onlyOpen && hiddenFull ? ` (${hiddenFull === 1 ? 'מוסתרת קבוצה מלאה אחת' : `מוסתרות ${hiddenFull} קבוצות מלאות`})` : ''}</p> : null}
      </div>
      {!groups ? <Loading /> : (
      <Pending busy={busy}>
      {list.length === 0 ? (
        <Empty title={q.trim() ? `לא מצאנו קבוצות עם "${q.trim()}"` : subject ? `אין כרגע קבוצות ב${optionLabel(pick).replace(' - הכל', '')}` : 'אין כרגע קבוצות שמתאימות'}>
          <p>{kind === 'marathon' ? 'אין כרגע מרתון שמתאים. נסו מקצוע אחר, או בקשו מהמורה שלכם לפתוח מרתון.' : 'נסו מקצוע אחר, או בקשו מהמורה שלכם לפתוח קבוצה.'}</p>
        </Empty>
      ) : (
        <div className="groups groups-page">{list.map((g) => <GroupCard key={g.id} group={g} />)}</div>
      )}
      </Pending>
      )}
      <div className="band-inline">
        <div><h2>מלמדים? פתחו קבוצה או מרתון</h2><p className="muted-text">למשל ״מרתון לבגרות 472״ ביום שישי, 90 ₪ לתלמיד. אתם קובעים מטרה, תאריך, מחיר ומספר מקומות.</p></div>
        <a className="btn btn-brand" href={to('panel-groups')}>פתיחת קבוצה</a>
      </div>
    </main>
  );
}

/** Comments with replies. A reply goes under the comment it answers; deeper levels stay indented at most 3 steps. */
function Comments({ messages, isTutor, tutorPlaceholder, onSend }) {
  const [replyTo, setReplyTo] = useState(null);
  const [text, setText] = useState('');
  const [top, setTop] = useState('');
  const kids = useMemo(() => {
    const by = {};
    (messages || []).forEach((m) => { (by[m.parentId || 'root'] ||= []).push(m); });
    return by;
  }, [messages]);
  const sendReply = async (e, parentId) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (await onSend(text.trim(), parentId)) { setText(''); setReplyTo(null); }
  };
  const sendTop = async (e) => {
    e.preventDefault();
    if (!top.trim()) return;
    toBottom.current = true;
    if (await onSend(top.trim(), null)) setTop(''); else toBottom.current = false;
  };
  // New questions go at the end: keep the newest in view (on opening, after sending, or while already at the bottom).
  const listRef = useRef(null);
  const seen = useRef(-1);
  const toBottom = useRef(false);
  useStickToBottom(listRef, messages, seen, toBottom);
  const node = (m, depth) => (
    <li key={m.id} className={'cm' + (m.isTutor ? ' tutor' : '')}>
      <div className="cm-body">
        <b>{m.userName}</b>{m.isTutor ? <span className="tag brass">המורה</span> : null}
        <small>{dateShort(m.createdAt)}</small>
        <p>{m.text}</p>
        <button type="button" className="linkish small" onClick={() => { setReplyTo(replyTo === m.id ? null : m.id); setText(''); }}>{replyTo === m.id ? 'ביטול' : 'תגובה'}</button>
      </div>
      {replyTo === m.id ? (
        <form className="cm-reply" onSubmit={(e) => sendReply(e, m.id)}>
          <label className="sr-only" htmlFor={`r-${m.id}`}>תגובה ל{m.userName}</label>
          <input id={`r-${m.id}`} className="input" maxLength={1000} autoFocus placeholder={`תגובה ל${m.userName.split(' ')[0]}…`} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn btn-brand btn-sm">שליחה</button>
        </form>
      ) : null}
      {(kids[m.id] || []).length ? <ul className={'cm-list' + (depth >= 3 ? ' flat' : '')}>{kids[m.id].map((c) => node(c, depth + 1))}</ul> : null}
    </li>
  );
  const roots = kids.root || [];
  return (
    <div className="comments">
      {roots.length ? <ul className="cm-list root" ref={listRef}>{roots.map((m) => node(m, 1))}</ul> : <p className="muted-text">עוד אין שאלות. רוצים לדעת משהו לפני שנרשמים? שאלו כאן.</p>}
      <form className="msg-form" onSubmit={sendTop}>
        <label className="sr-only" htmlFor="msg">הודעה חדשה</label>
        <input id="msg" className="input" maxLength={1000} value={top} onChange={(e) => setTop(e.target.value)} placeholder={isTutor ? tutorPlaceholder : 'למשל: יש הקלטה למי שלא מגיע?'} />
        <button type="submit" className="btn btn-brand">שליחה</button>
      </form>
    </div>
  );
}

export function Group({ id }) {
  const { api, user, version, reload, requireLogin, notify } = useApp();
  const [group, loading] = useLoad(() => api.getGroup(id), [id, version]);
  const pausing = useMinLoad('group' + id);
  const [seats, , , refreshSeats] = useLoad(() => api.mySeats(), [user?.id, version]);
  const [messages, , , refreshMsgs] = useLoad(() => api.listGroupMessages(id), [id, version]);
  const [joinMsg] = useLoad(() => (api.getGroupJoinMessage ? api.getGroupJoinMessage(id) : ''), [id, user?.id, version]);
  const [chatOpen, setChatOpen] = useState(false);
  const [joining, setJoining] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', note: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  if (pausing || (loading && !group)) return <main id="main" tabIndex={-1} className="wrap page-pad" style={{ minHeight: '100vh' }}><Loading /></main>;
  if (!group) return <main id="main" tabIndex={-1} className="wrap page-pad"><Empty title="הקבוצה לא נמצאה"><a className="btn btn-brand" href={to('groups')}>לכל הקבוצות</a></Empty></main>;

  const t = group.tutor;
  const mine = (seats || []).find((s) => s.groupId === id);
  const ended = groupEnded(group);
  const full = group.seatsTaken >= group.maxSeats || ended;
  const approval = group.joinMode === 'approval';
  const activeSeat = mine && mine.status !== 'declined' ? mine : null;
  const isTutor = user && t && (user.id === t.ownerId || user.isAdmin);
  const sample = !!t?.isExample; // example groups show how a group looks; nobody can join them

  const startJoin = () => {
    if (!requireLogin('כדי לשמור מקום בקבוצה צריך להתחבר. ככה המורה יודע מי נרשם.', t ? { tutor: t, group } : undefined)) return;
    setForm({ name: user.name, phone: user.phone || '', note: '' }); setJoining(true);
  };
  const join = async (e) => {
    e.preventDefault();
    if (!isPhone(form.phone)) { notify('בדקו את מספר הטלפון: ' + PHONE_HINT, true); return; }
    setBusy(true);
    try {
      const st = await api.joinGroup(id, form);
      if (!user.phone && form.phone.trim()) api.saveMyContact({ name: user.name, phone: form.phone.trim() }).catch(() => {});
      notify(st === 'pending' ? 'הבקשה נשלחה למורה. נעדכן אתכם כשיאשר.' : 'שמרנו לכם מקום! המורה יצור קשר לפני המפגש.');
      setJoining(false); refreshSeats(); reload();
    } catch (err) { notify(err.message, true); }
    setBusy(false);
  };
  const leave = async () => {
    setBusy(true);
    try { await api.leaveGroup(id); notify('ביטלנו את ההרשמה'); refreshSeats(); reload(); } catch (err) { notify(err.message, true); }
    setBusy(false);
  };
  const sendComment = async (text, parentId) => {
    if (!requireLogin('כדי לכתוב בצ׳אט הקבוצה צריך להתחבר.')) return false;
    try { await api.addGroupMessage(id, text, parentId); refreshMsgs(); if (isTutor) notify('ההודעה נשלחה. נרשמים בקבוצה יקבלו אותה גם במייל'); return true; } catch (err) { notify(err.message, true); return false; }
  };

  return (
    <main id="main" tabIndex={-1} className="wrap page-pad">
      <a className="back" href={to('groups')}>→ לכל הקבוצות</a>
      <div className="profile">
        <div className="profile-main">
          <header className="g-head">
            <div className="g-top"><span className="units">{group.level || group.subject}</span><span className="g-when">{relDays(group.startDate) === 'כבר התחילה' ? 'פעילה' : `מתחילה ${relDays(group.startDate)}`}</span></div>
            <h1>{group.title}{sample ? <> <ExampleTag /></> : null}</h1>
            {sample ? <p className="note example-note">זו קבוצה לדוגמה, שמראה איך נראית קבוצה באתר. אי אפשר להירשם אליה.</p> : null}
            <p className="p-headline">{group.subject}{group.level && group.level !== group.subject ? ` · ${group.level}` : ''}</p>
          </header>
          {t ? (
            <a className="g-tutor" href={to(`tutor-${t.id}`)}>
              <Avatar tutor={t} className="g-tutor-photo" size={112} />
              <span className="g-tutor-info">
                <small>המורה בקבוצה</small>
                <b>{t.name} <Verified tutor={t} /></b>
                <span className="t-meta">{t.headline}</span>
                <Stars avg={t.ratingAvg} count={t.ratingCount} />
                <span className="g-tutor-cta">לפרופיל המלא ←</span>
              </span>
            </a>
          ) : null}
          <dl className="facts facts-grid">
            <div><dt>תאריך התחלה</dt><dd>{dateLong(group.startDate)}</dd></div>
            <div><dt>מתי</dt><dd>{group.time || 'יתואם עם המורה'}</dd></div>
            <div><dt>מפגשים</dt><dd>{group.sessions > 1 ? `${group.sessions} מפגשים` : 'מפגש אחד'}</dd></div>
            <div><dt>איפה</dt><dd>{group.mode === 'online' ? 'אונליין (קישור יישלח לנרשמים)' : group.location || group.city}</dd></div>
          </dl>
          {group.description ? <section className="p-sec"><h2>מה עושים בקבוצה</h2><p className="p-about">{group.description}</p></section> : null}

          {joinMsg && (isTutor || (activeSeat && activeSeat.status === 'approved')) ? (
            <section className="p-sec join-msg" aria-labelledby="jm-h">
              <h2 id="jm-h">הודעה מהמורה לנרשמים</h2>
              <p className="p-about">{joinMsg}</p>
            </section>
          ) : null}

          <section className="p-sec" aria-labelledby="qa-h">
            <h2 id="qa-h">צ׳אט הקבוצה</h2>
            <p className="muted-text">שאלות ותשובות גלויות לכל מי שמתעניין בקבוצה. כל הודעה של המורה נשלחת גם במייל לנרשמים.</p>
            <button type="button" className="btn btn-brand" onClick={() => setChatOpen(true)}>פתיחת צ׳אט הקבוצה{(messages || []).length ? ` (${messages.length})` : ''}</button>
            {chatOpen ? (
              <ChatOverlay who={t?.name || group.title} avatar={t || { name: group.title }} onClose={() => setChatOpen(false)} label={`צ׳אט הקבוצה ${group.title}`}>
                <p className="hint chat-win-info">צ׳אט הקבוצה: {group.title}. כל הודעה של המורה נשלחת גם במייל לנרשמים.</p>
                <Comments messages={messages} isTutor={isTutor} tutorPlaceholder="הודעה לנרשמים…" onSend={sendComment} />
              </ChatOverlay>
            ) : null}
          </section>
        </div>

        <aside className="profile-side">
          <div className="side-card">
            <div className="side-price"><b><bdi>{money(group.pricePerPerson)}</bdi></b><span>{group.sessions > 1 ? 'לתלמיד למפגש' : 'לתלמיד, מפגש אחד'}</span></div>
            {group.sessions > 1 ? (() => {
              // A group that already started: the total covers only the sessions still ahead.
              const left = sessionsLeft(group);
              return left < group.sessions && left > 0
                ? <p className="hint">הקבוצה כבר התחילה: נשארו {left === 1 ? 'מפגש אחד' : `${left} מפגשים`} מתוך {group.sessions}. סה״כ <bdi>{money(group.pricePerPerson * left)}</bdi> על המפגשים שנשארו.</p>
                : <p className="hint">סה״כ <bdi>{money(group.pricePerPerson * group.sessions)}</bdi> ל־{group.sessions} מפגשים</p>;
            })() : null}
            <SeatDots taken={group.seatsTaken} max={group.maxSeats} />
            <p className="join-mode">{approval ? 'הצטרפות באישור המורה: שולחים בקשה, והמורה מאשר.' : 'הרשמה פתוחה: נרשמים ונכנסים מיד.'}</p>
            {activeSeat ? (
              <div className={'joined' + (activeSeat.status === 'pending' ? ' pending' : '')}>
                <b>{activeSeat.status === 'pending' ? '⏳ הבקשה ממתינה לאישור המורה' : '✓ אתם בקבוצה'}</b>
                <p className="hint">{activeSeat.status === 'pending' ? `שלחתם בקשה ב־${dateShort(activeSeat.createdAt)}. ברגע שהמורה יאשר, תראו את זה כאן וב״השיחות וההרשמות שלי״.` : `נרשמתם ב־${dateShort(activeSeat.createdAt)}. המורה יקבל את הטלפון שלכם ויצור קשר לתיאום תשלום.`}</p>
                <button type="button" className="btn btn-line btn-sm" onClick={leave} disabled={busy}>{activeSeat.status === 'pending' ? 'ביטול הבקשה' : 'ביטול ההרשמה'}</button>
              </div>
            ) : joining ? (
              <form className="join-form" onSubmit={join}>
                <label className="field-label" htmlFor="j-name">שם התלמיד/ה</label>
                <input id="j-name" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                <label className="field-label" htmlFor="j-phone">טלפון לתיאום</label>
                <input id="j-phone" className="input" required type="tel" autoComplete="tel" inputMode="tel" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                <label className="field-label" htmlFor="j-note">הערה למורה (לא חובה)</label>
                <input id="j-note" className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="כיתה, נושא שקשה לכם…" />
                <button type="submit" className="btn btn-brand go" disabled={busy}>{busy ? 'שולחים…' : approval ? 'שליחת בקשה למורה' : 'שמירת מקום'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setJoining(false)}>ביטול</button>
              </form>
            ) : user && t && user.id === t.ownerId ? (
              <p className="hint">זו הקבוצה שלכם, ולכן אי אפשר להירשם אליה.</p>
            ) : (
              <>
                {mine?.status === 'declined' ? <p className="hint">המורה לא אישר/ה את הבקשה הקודמת שלכם. אפשר לשאול אותו/ה למטה למה, או לשלוח שוב.</p> : null}
                <button type="button" className="btn btn-brand go" onClick={startJoin} disabled={full || sample}>{sample ? 'קבוצה לדוגמה' : ended ? 'הקבוצה כבר הסתיימה' : full ? 'הקבוצה מלאה' : approval ? 'בקשת הצטרפות' : 'שמרו לי מקום'}</button>
                {t && !full ? <GuestRequest tutor={t} group={group} /> : null}
              </>
            )}
            {t && !isTutor && !sample ? <a className="btn btn-line btn-sm" href={to(`tutor-${t.id}`)}>פנייה פרטית למורה</a> : null}
            {isTutor ? <a className="btn btn-line btn-sm" href={to('panel-groups')}>{group.pendingCount ? `${group.pendingCount} ממתינים לאישור בפאנל` : 'לרשימת הנרשמים בפאנל'}</a> : null}
          </div>
        </aside>
      </div>
    </main>
  );
}

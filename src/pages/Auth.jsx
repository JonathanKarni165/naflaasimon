import { useEffect, useRef, useState } from 'react';
import { useApp, go } from '../state.jsx';
import { Coin, GoogleButton, SpamNote, rememberReturn, InAppNote, TermsCheck, TERMS_ERROR } from '../components/ui.jsx';
import { to } from '../state.jsx';
import { isEmail, emailTypo, passwordProblem } from '../lib/format.js';

function leave() {
  let to = '';
  try { to = sessionStorage.getItem('naflaasimon-return') || ''; sessionStorage.removeItem('naflaasimon-return'); } catch { /* private mode */ }
  // Straight from that page: step back to it, so the sign-in page doesn't stay in the history (pressing "back" on the
  // tutor's page used to reopen it, and from there jump to the home page).
  if (to && history.state?.naflaasimonFrom === to) history.back();
  else go(to, '', { replace: true });
}
// Between sign-in and sign-up: the same place in the history.
const swap = (name) => go(name, '', { replace: true, state: history.state });

export default function Auth({ mode }) {
  const { user, api, notify } = useApp();
  const signup = mode === 'signup';
  const [f, setF] = useState({ name: '', email: '', password: '', agree: false });
  const [err, setErr] = useState('');
  const [errs, setErrs] = useState({}); // per field, all shown at once
  const [info, setInfo] = useState(''); // lasting notice in the form (e.g. after "שכחתי סיסמה")
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [resent, setResent] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const typo = emailTypo(f.email);
  const FieldErr = ({ k }) => (errs[k] ? <span className="err" id={`a-${k}-err`}>{errs[k]}</span> : null);
  // Each field with a problem points to its message, so screen readers read the message on the field.
  const errOf = (k) => ({ 'aria-invalid': !!errs[k], 'aria-describedby': errs[k] ? `a-${k}-err` : undefined });
  const resend = async () => {
    setResent('');
    try { await api.auth.resendConfirm(f.email.trim()); setResent('שלחנו שוב. בדקו את המייל (גם בספאם).'); } catch (x) { setResent(x.message); }
  };

  const left = useRef(false); // once: the user object can arrive twice
  useEffect(() => { if (user && !left.current) { left.current = true; leave(); } }, [user]);
  useEffect(() => { window.scrollTo(0, 0); setErr(''); setErrs({}); setInfo(''); setUnconfirmed(false); setSent(false); }, [mode]);


  const submit = async (e) => {
    e.preventDefault(); setErr(''); setInfo(''); setUnconfirmed(false);
    const x = {};
    if (signup) {
      const n = f.name.trim();
      if (!n) x.name = 'כתבו שם';
      else if (n.length < 2 || n.length > 60) x.name = 'השם צריך להיות בין 2 ל־60 תווים';
    }
    if (!isEmail(f.email.trim())) x.email = 'כתבו כתובת מייל תקינה, למשל \u2066name@gmail.com\u2069';
    if (signup && passwordProblem(f.password)) x.password = passwordProblem(f.password);
    if (!signup && !f.password) x.password = 'כתבו סיסמה';
    if (signup && !f.agree) x.agree = TERMS_ERROR;
    setErrs(x);
    if (Object.keys(x).length) {
      const first = { name: 'a-name', email: 'a-email', password: 'a-pass', agree: 'a-terms' }[Object.keys(x)[0]];
      setTimeout(() => document.getElementById(first)?.focus(), 0);
      return;
    }
    setBusy(true);
    try {
      if (signup) {
        const r = await api.auth.signUpEmail({ email: f.email.trim(), password: f.password, name: f.name.trim() });
        if (r.needsConfirm) setSent(true);
      } else {
        await api.auth.signInEmail({ email: f.email.trim(), password: f.password });
      }
    } catch (x) { setErr(x.message); if (x.code === 'not_confirmed') setUnconfirmed(true); }
    setBusy(false);
  };

  const forgot = async () => {
    setErr(''); setInfo('');
    if (!isEmail(f.email.trim())) { setErrs({ email: 'כתבו קודם את המייל שלכם כאן, ואז לחצו שוב על "שכחתי סיסמה"' }); return; }
    setErrs({});
    try { await api.auth.resetPassword(f.email.trim()); setInfo(`אם יש חשבון עם המייל ${'\u2066'}${f.email.trim()}${'\u2069'}, שלחנו אליו קישור לבחירת סיסמה חדשה. בדקו גם בספאם.`); } catch (x) { setErr(x.message); }
  };

  if (sent) {
    return (
      <main id="main" tabIndex={-1} className="auth-page"><div className="auth-card">
        <Coin size={52} />
        <h1>בדקו את המייל</h1>
        <p className="muted-text">שלחנו קישור אישור אל <bdi>{f.email}</bdi>. לחצו עליו כדי להשלים את פתיחת החשבון. אם לא הגיע תוך דקה, בדקו בתיקיית הספאם.</p>
        <p className="hint">כבר יש לכם חשבון עם המייל הזה? אז לא יישלח מייל חדש. <button type="button" className="link-btn" onClick={() => swap('login')}>היכנסו</button>, או לחצו שם על "שכחתי סיסמה".</p>
        <button type="button" className="btn btn-ghost" onClick={resend}>לא הגיע? שליחה חוזרת של מייל האימות</button>
        {resent ? <p className="hint" role="status">{resent}</p> : null}
        <SpamNote />
        <button type="button" className="btn btn-line" onClick={() => swap('login')}>לדף הכניסה</button>
      </div></main>
    );
  }

  return (
    <main id="main" tabIndex={-1} className="auth-page"><div className="auth-card">
      <Coin size={52} />
      <h1>{signup ? 'פתיחת חשבון' : 'כניסה לחשבון'}</h1>
      <p className="muted-text">{signup ? 'חשבון מאפשר צ׳אט עם מורים, הצטרפות לקבוצות וקבלת עדכונים במייל. בחינם.' : 'ברוכים השבים.'}</p>
      <InAppNote />
      <GoogleButton api={api} onError={setErr} />
      {signup ? <p className="fine">בהמשך עם Google תתבקשו לאשר את <a href={to('terms')}>תנאי השימוש</a> ואת <a href={to('privacy')}>מדיניות הפרטיות</a>.</p> : null}
      <div className="login-or"><span>או עם מייל</span></div>
      <form className="auth-form" onSubmit={submit} noValidate>
        {signup ? (<>
          <label className="field-label" htmlFor="a-name">שם מלא <span className="req" aria-hidden="true">*</span></label>
          <input id="a-name" className="input" aria-required="true" autoComplete="name" maxLength={60} value={f.name} onChange={set('name')} {...errOf('name')} /><FieldErr k="name" />
        </>) : null}
        <label className="field-label" htmlFor="a-email">מייל{signup ? <span className="req" aria-hidden="true"> *</span> : null}</label>
        <input id="a-email" className="input" aria-required="true" type="email" dir="ltr" autoComplete="email" value={f.email} onChange={set('email')} {...errOf('email')} /><FieldErr k="email" />
        {typo ? <p className="hint">התכוונתם ל־<button type="button" className="link-btn" onClick={() => setF({ ...f, email: typo })}><bdi dir="ltr">{typo}</bdi></button>?</p> : null}
        <label className="field-label" htmlFor="a-pass">סיסמה{signup ? <><span className="req" aria-hidden="true"> *</span> <small className="muted-text">(לפחות 8 תווים, עם אות באנגלית ומספר)</small></> : null}</label>
        <input id="a-pass" className="input" aria-required="true" type="password" dir="ltr" autoComplete={signup ? 'new-password' : 'current-password'} value={f.password} onChange={set('password')} {...errOf('password')} /><FieldErr k="password" />
        {signup ? (<>
          <TermsCheck id="a-terms" checked={f.agree} onChange={(v) => setF((x) => ({ ...x, agree: v }))} error={errs.agree} />
        </>) : null}
        {err ? <p className="err" role="alert">{err}</p> : null}
        {unconfirmed ? <button type="button" className="btn btn-line" onClick={resend}>שליחה חוזרת של מייל האימות</button> : null}
        {resent && !sent ? <p className="hint" role="status">{resent}</p> : null}
        {info ? <p className="note" role="status">{info}</p> : null}
        <button type="submit" className="btn btn-brand" disabled={busy}>{busy ? 'רגע…' : signup ? 'פתיחת חשבון' : 'כניסה'}</button>
        {!signup ? <button type="button" className="btn btn-ghost" onClick={forgot}>שכחתי סיסמה</button> : null}
      </form>
      <p className="auth-switch">
        {signup ? 'כבר יש חשבון? ' : 'אין עדיין חשבון? '}
        <button type="button" className="link-btn" onClick={() => swap(signup ? 'login' : 'signup')}>{signup ? 'כניסה' : 'פתיחת חשבון'}</button>
      </p>
      <button type="button" className="link-btn" onClick={leave}>→ חזרה לאתר</button>
    </div></main>
  );
}

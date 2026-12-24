import { Component, useEffect, useRef, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { AppProvider, useApp } from './state.jsx';
import { Header, OfflineBar, BottomNav, Footer, LoginModal, GuestDialog, ProfileSetup, NewPasswordDialog, Toast, CoinTransition, Loading } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Search from './pages/Search.jsx';
import Tutor from './pages/Tutor.jsx';
import { Groups, Group } from './pages/Groups.jsx';
// After a new version goes live, the files of the old one are gone from the server. A tab that stayed open from before
// (e.g. coming back after a while and opening the personal area) then fails to load the part it needs, and the page went
// white. Now the page reloads itself once to get the new version; if that doesn't help, a message with a reload button shows.
const RELOAD_KEY = 'naflaasimon-reloaded-at';
const isLoadError = (e) => /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch|ChunkLoadError|Unable to preload CSS/i.test(String(e?.message || e || ''));
function reloadOnce() {
  let last = 0;
  try { last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0; } catch { /* private mode */ }
  if (Date.now() - last < 30000) return false; // just reloaded: don't loop
  try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch { /* private mode */ }
  window.location.reload();
  return true;
}
window.addEventListener('vite:preloadError', (e) => { if (reloadOnce()) e.preventDefault(); });
const lazyPage = (load) => lazy(() => load().catch((e) => {
  if (isLoadError(e) && reloadOnce()) return new Promise(() => {}); // the reload takes over; keep showing the loader
  throw e;
}));
// The personal area is big and only signed-in people open it, so it loads on demand and the public pages start faster.
const Panel = lazyPage(() => import('./pages/Panel.jsx'));

/** Any error while drawing a page shows a short message with a reload button instead of a white screen. */
class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) {
    console.error(error); // eslint-disable-line no-console
    if (isLoadError(error)) reloadOnce();
  }
  componentDidUpdate(prev) { if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main id="main" tabIndex={-1} className="wrap page-pad crash" role="alert" style={{ minHeight: '60vh', display: 'grid', placeContent: 'center', gap: 14, textAlign: 'center' }}>
        <h1>משהו השתבש בטעינת העמוד</h1>
        <p className="muted-text">לרוב טעינה מחדש של הדף מסדרת את זה (למשל אם עלתה גרסה חדשה של האתר בזמן שהדף היה פתוח).</p>
        <div><button type="button" className="btn btn-brand" onClick={() => window.location.reload()}>טעינה מחדש</button></div>
      </main>
    );
  }
}
import About from './pages/About.jsx';
import Auth from './pages/Auth.jsx';
import { Terms, Privacy, Cookies, Accessibility, Contact, NotFound } from './pages/Legal.jsx';
import './base.css';
import './app.css';

const SITE = 'נפל האסימון';
const TITLES = {
  search: 'חיפוש מורים פרטיים', terms: 'תנאי שימוש', privacy: 'מדיניות פרטיות', cookies: 'מדיניות עוגיות', accessibility: 'הצהרת נגישות', contact: 'צור קשר', groups: 'קבוצות למידה ומרתונים', 'groups-marathons': 'מרתונים לבגרות', about: 'אודות',
  login: 'כניסה', signup: 'פתיחת חשבון', panel: 'פאנל מורה', 'panel-new': 'פתיחת פרופיל מורה', 'panel-inbox': 'פניות מתלמידים', 'panel-groups': 'הקבוצות שלי',
  'panel-seats': 'השיחות וההרשמות שלי', 'panel-me': 'הפרטים האישיים שלי', 'panel-admin': 'ניהול מורים', 'panel-reports': 'דיווחים', 'panel-stats': 'סטטיסטיקות', chat: 'שיחה',
};

/** A tab title for each page, so tabs, history and search results tell pages apart. */
function useTitle() {
  const { route, tutors, groups } = useApp();
  useEffect(() => {
    let page = TITLES[route.name] || '';
    if (route.name === 'tutor') { const t = (tutors || []).find((x) => x.id === route.id); page = t ? `${t.name}, שיעורים פרטיים` : 'פרופיל מורה'; }
    if (route.name === 'group') { const g = (groups || []).find((x) => x.id === route.id); page = g ? g.title : 'קבוצת למידה'; }
    const known = route.name === 'home' || TITLES[route.name] || route.name === 'tutor' || route.name === 'group';
    if (!known) page = 'העמוד לא נמצא';
    document.title = page ? `${page} | ${SITE}` : `${SITE} | מורים פרטיים למתמטיקה ועוד`;
    // Private and sample pages are kept out of search engines (kept in sync with robots.txt).
    const sample = route.name === 'tutor' ? (tutors || []).find((x) => x.id === route.id)?.isExample
      : route.name === 'group' ? (() => { const g = (groups || []).find((x) => x.id === route.id); return !g || !!(tutors || []).find((x) => x.id === g.tutorId)?.isExample; })() : false;
    const hide = !known || sample || /^(panel|chat|login|signup)/.test(route.name);
    let meta = document.querySelector('meta[name="robots"]');
    if (hide) { if (!meta) { meta = document.createElement('meta'); meta.name = 'robots'; document.head.appendChild(meta); } meta.content = 'noindex'; }
    else if (meta) meta.remove();
  }, [route.name, route.id, tutors, groups]);
}

function Router() {
  const { route } = useApp();
  useTitle();
  switch (route.name) {
    case 'search': return <Search />;
    case 'tutor': return <Tutor id={route.id} />;
    case 'groups': return <Groups key="all" />;
    case 'groups-marathons': return <Groups key="marathons" initialKind="marathon" />;
    case 'group': return <Group id={route.id} />;
    case 'about': return <About />;
    case 'terms': return <Terms />;
    case 'privacy': return <Privacy />;
    case 'cookies': return <Cookies />;
    case 'accessibility': return <Accessibility />;
    case 'contact': return <Contact />;
    case 'login': return <Auth mode="login" />;
    case 'signup': return <Auth mode="signup" />;
    default:
      if (route.name.startsWith('panel') || route.name === 'chat') return <Suspense fallback={<main id="main" tabIndex={-1} className="wrap page-pad" style={{ minHeight: '70vh' }}><Loading /></main>}><Panel /></Suspense>;
      if (route.name !== 'home') return <NotFound />;
      return <Home />;
  }
}

// Moving to another page clears the error, so one broken page doesn't block the rest of the site.
function RouterGuard() {
  const { route } = useApp();
  return <ErrorBoundary resetKey={route.name + (route.id || '')}><Router /></ErrorBoundary>;
}

/** First Tab on every page: a link that jumps past the top bar straight to the page's content. */
function SkipLink() {
  const skip = (e) => {
    e.preventDefault();
    document.querySelector('main')?.focus();
  };
  return <nav aria-label="דילוג"><a className="skip-link" href="#main" onClick={skip}>דילוג לתוכן העמוד</a></nav>;
}

/**
 * The site changes pages without a reload, so screen readers would not hear that a new page opened and keyboard users
 * would stay on the link they pressed. After each page change, focus moves to the new page's main heading.
 */
function useFocusOnPageChange() {
  const { route } = useApp();
  const first = useRef(true);
  const key = route.name + (route.id || '');
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    let tries = 0;
    let timer;
    const place = () => {
      const main = document.querySelector('main');
      const target = main?.querySelector('h1') || main;
      // The page may still be loading (spinner): wait a little for its heading.
      if ((!target || (target === main && tries < 10)) && tries++ < 10) { timer = setTimeout(place, 150); return; }
      if (!target || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };
    timer = setTimeout(place, 60);
    return () => clearTimeout(timer);
  }, [key]);
}

function App() {
  useFocusOnPageChange();
  return (
    <div className="page" lang="he" dir="rtl">
      <SkipLink />
      <Header />
      <OfflineBar />
      <RouterGuard />
      <CoinTransition />
      <Footer />
      <BottomNav />
      <LoginModal />
      <GuestDialog />
      <ProfileSetup />
      <NewPasswordDialog />
      <Toast />
    </div>
  );
}

createRoot(document.getElementById('root')).render(<ErrorBoundary><AppProvider><App /></AppProvider></ErrorBoundary>);

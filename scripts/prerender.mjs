// Writes a real HTML page for every route after `vite build`, so search engines, AI tools and link
// previews (WhatsApp, Facebook) see each page's title, description and text without running JavaScript.
// The React app still starts on each page and replaces the static text.
// Also writes 404.html (any other path still opens the app), sitemap.xml and robots.txt.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { SUBJECTS } from '../src/data/constants.js';

const DIST = 'dist';
const SITE = (process.env.SITE_URL || 'https://nafalhaasimon.co.il/').replace(/\/?$/, '/');
const SB_URL = process.env.VITE_SUPABASE_URL || 'https://chdzyvyvdypmjgupyrvg.supabase.co';
const SB_KEY = process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_f4sdNst38X-mSxc3iB3jxA_Hv6bt7fY';
const NAME = 'נפל האסימון';
const OG = SITE + 'og-coin.jpg';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n = 160) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };

async function rest(path) {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

const template = readFileSync(join(DIST, 'index.html'), 'utf8');
// Any other path (a tutor added after this build, a chat link) still opens the app. Written first, so it exists even if the data fetch fails.
writeFileSync(join(DIST, '404.html'), template);

// Tells Google the site's name (shown above the result instead of the domain) and its logo.
const LD = JSON.stringify([
  { '@context': 'https://schema.org', '@type': 'WebSite', name: NAME, alternateName: ['Nafal Haasimon', 'nafalhaasimon.co.il'], url: SITE, inLanguage: 'he' },
  { '@context': 'https://schema.org', '@type': 'Organization', name: NAME, alternateName: 'Nafal Haasimon', url: SITE, logo: SITE + 'logo-512.png', email: 'nafalaasimon@gmail.com', description: 'מורים פרטיים למתמטיקה ועוד. חיפוש מורים וקבוצות למידה ופנייה ישירה, בלי עמלה.' },
]).replace(/</g, '\\u003c');

function page({ path, title, description, image = OG, body, type = 'website', noindex = false, ld = '', photo = null }) {
  const url = SITE + path + (path ? '/' : '');
  const full = title ? `${title} | ${NAME}` : `${NAME} | מורים פרטיים למתמטיקה ועוד`;
  let html = template
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(full)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(description)}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(full)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${esc(description)}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${esc(url)}`)
    .replace(/(<meta property="og:image" content=")[^"]*/, `$1${esc(image)}`)
    .replace(/(<meta property="og:image:secure_url" content=")[^"]*/, `$1${esc(image)}`)
    .replace(/(<meta name="twitter:image" content=")[^"]*/, `$1${esc(image)}`)
    .replace(/(<meta property="og:type" content=")[^"]*/, `$1${type}`)
    .replace('</head>', `<link rel="canonical" href="${esc(url)}">\n${noindex ? '<meta name="robots" content="noindex">\n' : ''}${ld ? `<script type="application/ld+json">${ld}</script>\n` : ''}</head>`)
    .replace('<div id="root"></div>', `<div id="root"><div class="prerender">${body}</div></div>`);
  if (image !== OG) html = html.replace(/<meta property="og:image:(width|height)"[^>]*>\n?/g, '');
  const file = join(DIST, path, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  return noindex ? null : { url, photo };
}

const link = (path, text) => `<a href="${esc('/' + path + (path ? '/' : ''))}">${esc(text)}</a>`;
const nav = `<nav>${link('', 'דף הבית')} · ${link('search', 'חיפוש מורים')} · ${link('groups', 'קבוצות למידה')} · ${link('about', 'אודות')} · ${link('contact', 'צור קשר')}</nav>`;

const [tutors, stats, groups] = await Promise.all([
  rest('tutors?select=id,name,headline,about,subjects,topics,city,area,teaches_online,teaches_frontal,price_online,price_frontal,experience_years,photo,approval,is_example&approval=eq.approved'),
  rest('tutor_stats?select=tutor_id,rating_count,rating_avg'),
  rest('groups?select=id,tutor_id,title,subject,level,description,start_date,time,sessions,mode,city,location,price_per_person'),
]);
const stat = Object.fromEntries(stats.map((s) => [s.tutor_id, s]));
const byId = Object.fromEntries(tutors.map((t) => [t.id, t]));
const prices = (t) => [t.teaches_frontal && t.price_frontal ? `פרונטלי ${t.price_frontal} ₪ לשעה` : '', t.teaches_online && t.price_online ? `אונליין ${t.price_online} ₪ לשעה` : ''].filter(Boolean).join(', ');
const where = (t) => [t.teaches_frontal && t.city ? [t.city, t.area].filter(Boolean).join(', ') : '', t.teaches_online ? 'אונליין' : ''].filter(Boolean).join(' וגם ');
const urls = [];
// Sample tutors (is_example) and their groups stay on the site for now, but are kept out of search engines.
const real = tutors.filter((t) => !t.is_example);
const sampleGroup = (g) => !byId[g.tutor_id] || byId[g.tutor_id].is_example;
const realGroups = groups.filter((g) => !sampleGroup(g));
const tutorItem = (t) => `<li>${link(`tutor/${t.id}`, t.name)}: ${esc(t.headline || '')} · ${esc((t.subjects || []).join(', '))} · ${esc(where(t))}</li>`;

// What the home page says, as plain text for search engines and AI tools that don't run JavaScript (same wording as Home.jsx).
const HOME_TEXT = `<h2>איך זה עובד</h2><ol><li><b>מחפשים:</b> מקצוע, רמה ועיר. ממיינים לפי המומלצים, הכי קרוב או הכי מבוקש.</li><li><b>משווים:</b> מחיר פרונטלי ואונליין, ניסיון וביקורות של תלמידים.</li><li><b>שולחים פנייה:</b> נכנסים לחשבון (Google או מייל) ושולחים למורה פנייה. התשובה מחכה לכם באזור האישי.</li></ol>`
  + `<h2>למה לסמוך עלינו</h2><ul><li><b>מורים מאומתים:</b> מורה עם סימן ✓ עבר בדיקה של תעודת זהות ותארים או תעודות הוראה.</li><li><b>דירוג שאי אפשר לנפח:</b> ביקורת אחת לכל חשבון, והדירוג מתחשב בכמות הביקורות.</li><li><b>ישר למורה, בלי עמלה:</b> שולחים פנייה מהפרופיל, המורה עונה באתר או בטלפון, ומשלמים לו ישירות. השימוש באתר חינם לתלמידים.</li></ul>`
  + `<h2>לומדים בקבוצה, משלמים פחות</h2><p>מרתונים לבגרות וקבוצות קטנות עם מורה מאומת, בערך חצי מחיר משיעור פרטי. ${link('groups', 'לקבוצות הלמידה')}</p>`
  + `<h2>מקצועות</h2><p>${esc(SUBJECTS.join(', '))}. פרונטלי או אונליין, מבגרות ועד קורסים באקדמיה.</p>`
  + `<h2>מלמדים?</h2><p>פותחים פרופיל בכמה דקות ומקבלים פניות ישירות מתלמידים ומהורים, בלי עמלה.</p>`;

urls.push(page({
  path: '', ld: LD, description: 'מורים פרטיים למתמטיקה ועוד. מחפשים לפי מקצוע, רמה ומיקום, משווים מחיר וביקורות ופונים ישירות למורה, בלי עמלה.',
  body: `${nav}<h1>${NAME}: מורים פרטיים למתמטיקה ועוד</h1><p>מחפשים מורה פרטי לפי מקצוע ומיקום, משווים מחיר וביקורות, ופונים ישירות. בלי עמלה. יש גם קבוצות למידה ומרתונים לבגרות.</p>${HOME_TEXT}${real.length ? `<h2>מורים באתר</h2><ul>${real.map(tutorItem).join('')}</ul>` : ''}`,
}));
urls.push(page({
  path: 'search', title: 'חיפוש מורים פרטיים', description: `מורים פרטיים למתמטיקה, אנגלית, פיזיקה ועוד, פרונטלי ואונליין. משווים מחיר וביקורות ופונים ישירות.`,
  body: `${nav}<h1>מורים פרטיים</h1><ul>${real.map(tutorItem).join('')}</ul>`,
}));
const groupItem = (g) => `<li>${link(`group/${g.id}`, g.title)}: ${esc(g.subject)}${g.level ? ` · ${esc(g.level)}` : ''} · ${esc(g.start_date)} · ${g.mode === 'online' ? 'אונליין' : esc(g.city || '')} · ${esc(g.price_per_person)} ₪ לתלמיד</li>`;
urls.push(page({
  path: 'groups', title: 'קבוצות למידה ומרתונים', description: 'קבוצות למידה קטנות ומרתונים לבגרות עם מורה מאומת, בערך חצי מחיר משיעור פרטי.',
  body: `${nav}<h1>קבוצות למידה ומרתונים</h1><ul>${realGroups.map(groupItem).join('')}</ul>`,
}));
urls.push(page({ path: 'groups-marathons', title: 'מרתונים לבגרות', description: 'מרתונים לבגרות במתמטיקה, אנגלית ועוד, אונליין ופרונטלי.', body: `${nav}<h1>מרתונים לבגרות</h1><ul>${realGroups.filter((g) => Number(g.sessions) <= 1).map(groupItem).join('')}</ul>` }));
for (const [path, title, description] of [
  ['about', 'אודות', 'איך נפל האסימון עובד: חיפוש מורים פרטיים ופנייה ישירה בלי עמלה.'],
  ['terms', 'תנאי שימוש', 'תנאי השימוש של נפל האסימון: פלטפורמה בלבד, חינם לתלמידים, בלי עמלה.'],
  ['privacy', 'מדיניות פרטיות', 'איזה מידע נפל האסימון שומר, למה, ואיך מבקשים למחוק אותו.'],
  ['cookies', 'מדיניות עוגיות', 'באילו עוגיות ואחסון בדפדפן נפל האסימון משתמש.'],
  ['accessibility', 'הצהרת נגישות', 'הצהרת הנגישות של נפל האסימון ודרכי פנייה בנושא נגישות.'],
  ['contact', 'צור קשר', 'יצירת קשר עם צוות נפל האסימון.'],
]) urls.push(page({ path, title, description, body: `${nav}<h1>${esc(title)}</h1><p>${esc(description)}</p>` }));
// The short link sent to tutors (the app moves it to /panel-new/). Own title for the WhatsApp/Facebook preview.
page({ path: 'join', title: 'הצטרפות כמורה', description: 'פותחים פרופיל מורה בחינם בנפל האסימון, ותלמידים פונים אליכם ישירות. בלי עמלות.', noindex: true,
  body: `${nav}<h1>הצטרפות כמורה</h1><p>פותחים פרופיל מורה בחינם, ותלמידים פונים אליכם ישירות. בלי עמלות.</p><p>${link('panel-new', 'להרשמה כמורה')}</p>` });

for (const t of tutors) {
  const s = stat[t.id] || {};
  const subj = (t.subjects || []).join(', ');
  const description = clip(`${t.name}, ${t.headline || 'מורה פרטי'}. ${subj}${where(t) ? ` · ${where(t)}` : ''}${prices(t) ? ` · ${prices(t)}` : ''}. ${t.about || ''}`);
  const rating = s.rating_count ? `<p>דירוג ${Number(s.rating_avg).toFixed(1)} מתוך 5 (${s.rating_count} ביקורות)</p>` : '';
  const photo = t.photo ? (/^https?:/.test(t.photo) ? t.photo : SITE + t.photo.replace(/^\.?\//, '')) : null;
  const first = (t.subjects || [])[0] || 'מתמטיקה';
  // The photo is a real <img> with a describing alt, and is listed in the sitemap and in ProfilePage data,
  // so Google Images can show it with the tutor's name and a link to this page (sample tutors stay out).
  const alt = `${t.name}, מורה פרטי ל${first}${t.city && t.teaches_frontal ? ` ב${t.city}` : ''}`;
  const url = `${SITE}tutor/${t.id}/`;
  const ld = t.is_example ? '' : JSON.stringify({
    '@context': 'https://schema.org', '@type': 'ProfilePage', url, inLanguage: 'he',
    mainEntity: {
      '@type': 'Person', name: t.name, url, jobTitle: `מורה פרטי ל${first}`, description: t.headline || undefined,
      ...(photo ? { image: { '@type': 'ImageObject', contentUrl: photo, caption: alt } } : {}),
      knowsAbout: t.subjects || [], ...(t.city ? { address: { '@type': 'PostalAddress', addressLocality: t.city, addressCountry: 'IL' } } : {}),
    },
  }).replace(/</g, '\\u003c');
  urls.push(page({
    path: `tutor/${t.id}`, noindex: !!t.is_example, title: `${t.name}, מורה פרטי ל${first}`, description, type: 'profile', ld,
    image: photo || OG, photo: photo && !t.is_example ? { loc: photo, title: alt } : null,
    body: `${nav}<article>${photo ? `<img src="${esc(photo)}" alt="${esc(alt)}" width="400" height="400" style="width:200px;height:200px;object-fit:cover;border-radius:12px">` : ''}<h1>${esc(t.name)}</h1><p>${esc(t.headline || '')}</p>${rating}<p>מקצועות: ${esc(subj)}</p>${(t.topics || []).length ? `<p>קורסים ונושאים: ${esc(t.topics.join(', '))}</p>` : ''}<p>איפה: ${esc(where(t))}</p>${prices(t) ? `<p>מחיר: ${esc(prices(t))}</p>` : ''}${t.experience_years ? `<p>${esc(t.experience_years)} שנות ניסיון</p>` : ''}${t.about ? `<h2>קצת עליי</h2><p>${esc(t.about)}</p>` : ''}</article>`,
  }));
}
for (const g of groups) {
  const t = byId[g.tutor_id];
  const description = clip(`${g.title}. ${g.subject}${g.level ? ` ${g.level}` : ''}, מתחילה ב-${g.start_date}, ${g.mode === 'online' ? 'אונליין' : g.city || 'פרונטלי'}, ${g.price_per_person} ₪ לתלמיד${t ? `, עם ${t.name}` : ''}. ${g.description || ''}`);
  urls.push(page({
    path: `group/${g.id}`, noindex: sampleGroup(g), title: g.title, description,
    body: `${nav}<article><h1>${esc(g.title)}</h1><p>${esc(description)}</p>${t ? `<p>המורה: ${link(`tutor/${t.id}`, t.name)}</p>` : ''}</article>`,
  }));
}

const today = new Date().toISOString().slice(0, 10);
const imgTag = (p) => p ? `<image:image><image:loc>${esc(p.loc)}</image:loc><image:title>${esc(p.title)}</image:title></image:image>` : '';
writeFileSync(join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.filter(Boolean).map((u) => `  <url><loc>${esc(u.url)}</loc><lastmod>${today}</lastmod>${imgTag(u.photo)}</url>`).join('\n')}\n</urlset>\n`);
writeFileSync(join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /panel\nDisallow: /chat/\n\nSitemap: ${SITE}sitemap.xml\n`);
console.log(`prerendered ${urls.length} pages (${tutors.length} tutors, ${groups.length} groups); in sitemap: ${urls.filter(Boolean).length}`);

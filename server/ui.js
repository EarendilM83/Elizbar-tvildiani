import { icons } from 'lucide';
import { config } from './config.js';
import { escapeHtml } from './email.js';
import { isAdmin, safeNext } from './auth.js';
import { preply } from './preply.js';

export const esc = (value) => escapeHtml(value ?? '');
export const translator = (lang) => (en, ka) => (lang === 'ka' ? ka : en);
export const cover = (item) => `/media/${item.art}.webp`;
export const money = (cents) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
export function dateLabel(item, lang) {
  return (
    new Date(item.startsAt).toLocaleString(lang === 'ka' ? 'ka-GE' : 'en-US', {
      timeZone: 'Asia/Tbilisi',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }) + ' GMT+4'
  );
}
export function icon(name, size = 20) {
  const key = name
    .split('-')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');
  const parts = icons[key] || icons.Circle;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${parts
    .map(
      ([tag, attrs]) =>
        `<${tag} ${Object.entries(attrs)
          .map(([k, v]) => `${k}="${v}"`)
          .join(' ')}/>`
    )
    .join('')}</svg>`;
}

const brand = `<a class="brand" href="/" lang="en"><img src="/symbol.svg" alt="" width="38" height="38">Elizbar</a>`;
const doorway = `<a class="brand" href="/v2" lang="en"><span class="doorway" aria-hidden="true"></span>Elizbar Tvildiani</a>`;
function menu(req, home) {
  const t = translator(req.lang);
  return [
    [home, t('Home', 'მთავარი')],
    ['/webinars', t('Webinars', 'ვებინარები')],
    ['/modules', t('Modules', 'მოდულები')],
    ['/about', t('About me', 'ჩემ შესახებ')],
    [home + '#reviews', t('Reviews', 'შეფასებები')],
  ]
    .map(
      ([path, text]) =>
        `<a href="${path}"${req.path === path || req.path.startsWith(path + '/') ? ' aria-current="page"' : ''}>${text}</a>`
    )
    .join('');
}
function header(req, home) {
  const t = translator(req.lang);
  const target = req.query.next ? '?next=' + encodeURIComponent(safeNext(req.query.next)) : '';
  const langUrl = (lang) => {
    const search = new URLSearchParams(req.originalUrl.split('?')[1]);
    search.set('lang', lang);
    return esc(req.path + '?' + search);
  };
  const languageLinks = `<a lang="en" href="${langUrl('en')}"${req.lang === 'en' ? ' aria-current="true"' : ''}>English</a>
    <a lang="ka" href="${langUrl('ka')}"${req.lang === 'ka' ? ' aria-current="true"' : ''}>ქართული</a>`;
  const actions = req.user
    ? `<details class="site-pop">
    <summary class="user-toggle"><b>${esc((req.user.name || req.user.email).trim().slice(0, 1).toUpperCase())}</b><span>${t('My account', 'ჩემი ანგარიში')}</span> ${icon('chevron-down', 16)}</summary>
    <div><a href="/account">${t('My webinars', 'ჩემი ვებინარები')}</a><a href="/account/history">${t('Purchase history', 'შესყიდვები')}</a>
    <a href="/account/profile">${t('Profile', 'პროფილი')}</a>${isAdmin(req.user) ? '<a href="/admin">' + t('Manage orders', 'შეკვეთები') + '</a>' : ''}
    <button type="button" data-signout>${t('Sign out', 'გასვლა')}</button></div></details>`
    : `<a class="nav-login" href="/signin${target}">${t('Sign in', 'შესვლა')}</a><a class="btn btn-primary nav-signup" href="/signup${target}">${t('Sign up', 'რეგისტრაცია')}</a>`;
  return `<header class="site-head"><div class="container mast">${home === '/v2' ? doorway : brand}
    <button class="mobile-toggle" type="button" aria-controls="main-nav" aria-expanded="false" aria-label="${t('Menu', 'მენიუ')}">${icon('menu', 24)}${icon('x', 24)}</button>
    <div class="site-menu" id="main-nav">
    <nav class="site-nav" aria-label="${t('Navigation', 'მენიუ')}">${menu(req, home)}</nav>
    <div class="site-actions"><details class="site-pop language">
    <summary aria-label="${t('Language', 'ენა')}">${icon('globe', 17)} ${req.lang.toUpperCase()} ${icon('chevron-down', 14)}</summary>
    <div>${languageLinks}</div></details>
    <div class="language mobile-language"><span>${icon('globe', 18)} ${t('Language', 'ენა')}</span><div>${languageLinks}</div></div>
    ${actions}</div></div></div></header>`;
}
function footer(req, home) {
  const t = translator(req.lang);
  const links = [
    ['Preply', preply],
    ['YouTube', 'https://www.youtube.com/@lifeatplay'],
    ['LinkedIn', 'https://www.linkedin.com/in/elizbar-tvildiani/'],
    ['TikTok', process.env.TIKTOK_URL?.trim() || 'https://www.tiktok.com/'],
    ['Instagram', process.env.INSTAGRAM_URL?.trim() || 'https://www.instagram.com/'],
  ];
  return `<footer class="site-foot"><div class="container"><div class="foot-links">${home === '/v2' ? doorway : brand}<nav>${menu(req, home)}</nav></div>
    <div class="foot-sub">
    <span class="foot-copyright">© ${new Date().getFullYear()} Elizbar Tvildiani</span>
    <nav class="foot-legal" aria-label="${t('Legal', 'სამართლებრივი ინფორმაცია')}">
      <a href="/terms">${t('Terms &amp; Conditions', 'წესები და პირობები')}</a>
      <a href="/privacy">${t('Privacy Policy', 'კონფიდენციალურობის პოლიტიკა')}</a>
    </nav>
    <nav class="foot-social" aria-label="${t('Social media', 'სოციალური ქსელები')}">${links
      .filter(([, url]) => url?.startsWith('https://'))
      .map(
        ([name, url]) =>
          `<a href="${esc(url)}" target="_blank" rel="noopener">${name} ${icon('arrow-up-right', 14)}</a>`
      )
      .join('')}</nav>
    <a class="foot-top" href="#top" aria-label="${t('Back to top', 'დასაწყისში დაბრუნება')}">${icon('arrow-up', 20)}</a>
    </div></div></footer>`;
}

export function layout(
  req,
  { title, body, description, css, script, structured, image = '/media/mind.webp', index = false, home = '/' }
) {
  const t = translator(req.lang);
  const full = title + ' · Elizbar Tvildiani';
  const desc =
    description ||
    t(
      'Live psychology webinars and modules with Elizbar Tvildiani.',
      'ფსიქოლოგიის ონლაინ ვებინარები და მოდულები ელიზბარ ტვილდიანთან ერთად.'
    );
  const path = config.baseUrl + req.path;
  function localized(lang) {
    const search = new URLSearchParams();
    if (Number(req.query.page) > 1) search.set('page', String(Number(req.query.page)));
    if (req.query.group && typeof req.query.group === 'string') search.set('group', req.query.group);
    if (lang === 'ka') search.set('lang', 'ka');
    return esc(path + (search.size ? '?' + search : ''));
  }
  return `<!doctype html><html lang="${req.lang}" id="top"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${esc(full)}</title><meta name="description" content="${esc(desc)}"><link rel="icon" href="/symbol.svg" type="image/svg+xml">
    ${
      index
        ? `<link rel="canonical" href="${localized(req.lang)}"><link rel="alternate" hreflang="en" href="${localized('en')}"><link rel="alternate" hreflang="ka" href="${localized('ka')}">
    <meta property="og:type" content="website"><meta property="og:title" content="${esc(full)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${localized(req.lang)}"><meta property="og:image" content="${config.baseUrl}${image}"><meta name="twitter:card" content="summary_large_image">`
        : '<meta name="robots" content="noindex,nofollow">'
    }
    ${structured ? `<script type="application/ld+json">${JSON.stringify(structured).replaceAll('<', '\\u003c')}</script>` : ''}
    <link rel="stylesheet" href="/site.css">${[css].flat().filter(Boolean).map((name) => `<link rel="stylesheet" href="/${name}.css">`).join('')}
    <script src="/site.js" defer></script>${[script].flat().filter(Boolean).map((name) => `<script defer src="/${name}.js"></script>`).join('')}</head>
    <body><a href="#main" class="skip">${t('Skip to content', 'შინაარსზე გადასვლა')}</a>${header(req, home)}<main id="main">${body}</main>${footer(req, home)}</body></html>`;
}
